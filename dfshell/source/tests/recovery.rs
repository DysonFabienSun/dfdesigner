use dfshell::{
    backend::{self, Event},
    manifest::{Backend, Launch},
};
use std::{
    fs,
    io::{BufRead, BufReader, Write},
    net::{TcpListener, TcpStream},
    path::{Path, PathBuf},
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
        mpsc,
    },
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use windows::Win32::{
    Foundation::{CloseHandle, HANDLE, WAIT_OBJECT_0},
    System::Threading::{OpenProcess, PROCESS_SYNCHRONIZE, WaitForSingleObject},
};

fn python(script: &str, args: &[&Path], ready_path: &str) -> Backend {
    let program = std::env::split_paths(&std::env::var_os("PATH").unwrap())
        .map(|dir| dir.join("python.exe"))
        .find(|path| path.is_file())
        .expect("Python fixture runtime");
    let mut arguments = vec!["-c".to_owned(), script.to_owned()];
    arguments.extend(args.iter().map(|path| path.to_str().unwrap().to_owned()));
    Backend {
        launch: Some(Launch {
            program,
            args: arguments,
            cwd: std::env::current_dir().unwrap(),
        }),
        ready_path: ready_path.to_owned(),
        timeout_ms: 1500,
    }
}

fn fixture_dir(name: &str) -> PathBuf {
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_millis();
    let dir = PathBuf::from(format!(".scratch/2026-12-14-001-host-qa/{name}-{stamp}"));
    fs::create_dir_all(&dir).unwrap();
    std::path::absolute(dir).unwrap()
}

fn wait_file(path: &Path) -> String {
    let end = Instant::now() + Duration::from_secs(5);
    while Instant::now() < end {
        if let Ok(text) = fs::read_to_string(path)
            && !text.is_empty()
        {
            return text;
        }
        thread::sleep(Duration::from_millis(30));
    }
    panic!("Fixture did not write {}", path.display())
}

fn ephemeral_port() -> u16 {
    TcpListener::bind("127.0.0.1:0")
        .unwrap()
        .local_addr()
        .unwrap()
        .port()
}

fn read_ready_request(conn: &mut TcpStream) {
    conn.set_read_timeout(Some(Duration::from_secs(1))).unwrap();
    let mut reader = BufReader::new(conn);
    let mut line = String::new();
    reader.read_line(&mut line).unwrap();
    assert!(
        line.starts_with("GET /ready "),
        "unexpected request: {line}"
    );
    loop {
        line.clear();
        assert_ne!(
            reader.read_line(&mut line).unwrap(),
            0,
            "request ended during headers"
        );
        if line == "\r\n" {
            break;
        }
    }
}

struct Process(HANDLE);
impl Process {
    fn observe(pid: u32) -> Self {
        Self(unsafe { OpenProcess(PROCESS_SYNCHRONIZE, false, pid).unwrap() })
    }
    fn assert_exited(&self) {
        assert_eq!(unsafe { WaitForSingleObject(self.0, 5000) }, WAIT_OBJECT_0);
    }
}
impl Drop for Process {
    fn drop(&mut self) {
        unsafe {
            let _ = CloseHandle(self.0);
        }
    }
}

#[test]
fn rejects_listener_that_appears_after_managed_spawn() {
    let root = fixture_dir("listener-race");
    let marker = root.join("pid");
    let config = python(
        "import os,pathlib,sys; pathlib.Path(sys.argv[1]).write_text(str(os.getpid())); sys.stdin.buffer.read()",
        &[&marker],
        "/ready",
    );
    let port = ephemeral_port();
    let worker = thread::spawn(move || {
        let events = std::cell::RefCell::new(Vec::new());
        backend::run(&config, port, &AtomicBool::new(false), |event| {
            events.borrow_mut().push(event)
        });
        events.into_inner()
    });
    let owned = Process::observe(wait_file(&marker).parse().unwrap());
    let listener = TcpListener::bind(("127.0.0.1", port)).unwrap();
    listener.set_nonblocking(true).unwrap();
    let end = Instant::now() + Duration::from_secs(3);
    loop {
        match listener.accept() {
            Ok((mut conn, _)) => {
                read_ready_request(&mut conn);
                conn.write_all(b"HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n")
                    .unwrap();
                break;
            }
            Err(err) if err.kind() == std::io::ErrorKind::WouldBlock && Instant::now() < end => {
                thread::sleep(Duration::from_millis(20))
            }
            Err(err) => panic!("Fixture accept: {err}"),
        }
    }
    let events = worker.join().unwrap();
    assert!(matches!(events.as_slice(), [Event::Failed(error)] if error.contains("outside")));
    owned.assert_exited();
    assert!(
        TcpStream::connect(("127.0.0.1", port)).is_ok(),
        "unrelated listener should still be open"
    );
}

#[test]
fn cancelled_job_stops_parent_and_noncooperative_descendant() {
    let root = fixture_dir("job-descendants");
    let marker = root.join("pids");
    let config = python(
        "import os,pathlib,subprocess,sys,time; child=subprocess.Popen([sys.executable,'-c','import time; time.sleep(90)']); pathlib.Path(sys.argv[1]).write_text(f'{os.getpid()} {child.pid}'); sys.stdin.buffer.read()",
        &[&marker],
        "/ready",
    );
    let port = ephemeral_port();
    let cancelled = Arc::new(AtomicBool::new(false));
    let worker_cancelled = cancelled.clone();
    let worker = thread::spawn(move || {
        backend::run(&config, port, &worker_cancelled, |event| {
            panic!("Unexpected startup event: {event:?}")
        })
    });
    let owned: Vec<_> = wait_file(&marker)
        .split_whitespace()
        .map(|value| Process::observe(value.parse().unwrap()))
        .collect();
    assert_eq!(owned.len(), 2);
    cancelled.store(true, Ordering::Release);
    worker.join().unwrap();
    for process in owned {
        process.assert_exited();
    }
}

#[test]
fn readiness_does_not_follow_redirects_and_can_be_retried() {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    let server = thread::spawn(move || {
        for response in [
            "HTTP/1.1 302 Found\r\nLocation: /would-be-ready\r\nContent-Length: 0\r\n\r\n",
            "HTTP/1.1 204 No Content\r\nContent-Length: 0\r\n\r\n",
        ] {
            let (mut conn, _) = listener.accept().unwrap();
            read_ready_request(&mut conn);
            conn.write_all(response.as_bytes()).unwrap();
        }
    });
    let config = Backend {
        launch: None,
        ready_path: "/ready".into(),
        timeout_ms: 1500,
    };
    let time = Instant::now();
    backend::run(&config, port, &AtomicBool::new(false), |event| {
        assert!(matches!(event, Event::Ready), "{event:?}")
    });
    assert!(time.elapsed() >= Duration::from_millis(180));
    server.join().unwrap();
}

#[test]
fn readiness_accepts_a_delayed_2xx_on_the_first_connection() {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    let server = thread::spawn(move || {
        let (mut conn, _) = listener.accept().unwrap();
        read_ready_request(&mut conn);
        thread::sleep(Duration::from_millis(350));
        conn.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n")
            .unwrap();
    });
    let config = Backend {
        launch: None,
        ready_path: "/ready".into(),
        timeout_ms: 2500,
    };
    let events = std::cell::RefCell::new(Vec::new());
    backend::run(&config, port, &AtomicBool::new(false), |event| {
        events.borrow_mut().push(event);
    });
    server.join().unwrap();
    assert!(matches!(events.into_inner().as_slice(), [Event::Ready]));
}

#[test]
fn cancelling_while_readiness_is_stalled_does_not_wait_for_the_deadline() {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    let (accepted, awaiting_response) = mpsc::channel();
    let (release, keep_open) = mpsc::channel();
    let server = thread::spawn(move || {
        let (mut conn, _) = listener.accept().unwrap();
        read_ready_request(&mut conn);
        conn.write_all(b"HTTP/1.1 2").unwrap();
        accepted.send(()).unwrap();
        let _ = keep_open.recv_timeout(Duration::from_secs(6));
    });
    let config = Backend {
        launch: None,
        ready_path: "/ready".into(),
        timeout_ms: 5000,
    };
    let cancelled = Arc::new(AtomicBool::new(false));
    let worker_cancelled = cancelled.clone();
    let (finished, completion) = mpsc::channel();
    let worker = thread::spawn(move || {
        let events = std::cell::RefCell::new(Vec::new());
        backend::run(&config, port, &worker_cancelled, |event| {
            events.borrow_mut().push(event);
        });
        finished.send(events.into_inner()).unwrap();
    });
    awaiting_response
        .recv_timeout(Duration::from_secs(2))
        .unwrap();
    thread::sleep(Duration::from_millis(350));
    cancelled.store(true, Ordering::Release);
    let result = completion.recv_timeout(Duration::from_millis(750));
    release.send(()).unwrap();
    worker.join().unwrap();
    server.join().unwrap();
    assert!(result.expect("cancellation stalled").is_empty());
}

#[test]
fn managed_exit_interrupts_a_stalled_readiness_response() {
    let marker = fixture_dir("stalled-exit").join("request");
    let port = ephemeral_port();
    // A descendant holds the accepted socket open even after the managed parent exits.
    let script = format!(
        r#"
import pathlib, subprocess, sys, time
source = """
import pathlib, socket, sys, time
with socket.socket() as listener:
    listener.bind(('127.0.0.1', {port}))
    listener.listen()
    with listener.accept()[0] as peer:
        peer.recv(1024)
        peer.sendall(b'HTTP/1.1 2')
        pathlib.Path(sys.argv[1]).touch()
        time.sleep(15)
"""
subprocess.Popen([sys.executable, '-c', source, sys.argv[1]])
marker = pathlib.Path(sys.argv[1])
while not marker.exists():
    time.sleep(0.02)
raise SystemExit(29)
"#
    );
    let mut config = python(&script, &[&marker], "/ready");
    config.timeout_ms = 10_000;
    let (finished, completion) = mpsc::channel();
    let worker = thread::spawn(move || {
        backend::run(&config, port, &AtomicBool::new(false), |event| {
            finished.send(event).unwrap();
        });
    });
    let event = completion.recv_timeout(Duration::from_secs(6));
    worker.join().unwrap();
    assert!(
        marker.is_file(),
        "fixture did not get the readiness request"
    );
    assert!(matches!(event, Ok(Event::Failed(error)) if error.contains("status 29")));
}
