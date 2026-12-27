use dfshell::{
    backend::{self, Event},
    manifest::{Backend, Launch},
};
use std::{
    io::{BufRead, BufReader, Write},
    net::TcpListener,
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
        mpsc,
    },
    thread,
    time::{Duration, Instant},
};

fn port() -> u16 {
    TcpListener::bind("127.0.0.1:0")
        .unwrap()
        .local_addr()
        .unwrap()
        .port()
}

fn config(launch: Option<Launch>) -> Backend {
    Backend {
        launch,
        ready_path: "/ready".into(),
        timeout_ms: 1000,
    }
}

fn python(body: &str) -> Launch {
    let program = std::env::split_paths(&std::env::var_os("PATH").expect("PATH"))
        .map(|dir| dir.join("python.exe"))
        .find(|path| path.is_file())
        .expect("Python is required for the lifecycle fixtures");
    Launch {
        program,
        args: ["-c", body].map(str::to_owned).to_vec(),
        cwd: std::env::current_dir().unwrap(),
    }
}
fn failure(config: Backend, port: u16) -> String {
    let (send, recv) = mpsc::channel();
    backend::run(&config, port, &AtomicBool::new(false), |event| {
        send.send(event).unwrap()
    });
    match recv.try_recv().expect("backend event") {
        Event::Failed(message) => message,
        Event::Ready | Event::NavigationVerified => panic!("unexpected backend readiness"),
    }
}

#[test]
fn occupied_port_is_rejected_and_unrelated_listener_survives() {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let address = listener.local_addr().unwrap();
    assert!(
        failure(config(Some(python("raise SystemExit(21)"))), address.port())
            .contains("unavailable")
    );
    let client = std::net::TcpStream::connect(address).unwrap();
    assert!(listener.accept().is_ok());
    drop(client);
}

#[test]
fn early_exit_reports_status() {
    let error = failure(config(Some(python("raise SystemExit(21)"))), port());
    assert!(error.contains("status 21"), "{error}");
}

#[test]
fn readiness_timeout_is_bounded() {
    let start = Instant::now();
    assert!(failure(config(None), port()).contains("1000 ms"));
    assert!(start.elapsed() >= Duration::from_millis(900));
    assert!(start.elapsed() < Duration::from_secs(3));
}

#[test]
fn close_while_waiting_cancels_without_failure() {
    let cancelled = Arc::new(AtomicBool::new(false));
    let worker_cancelled = cancelled.clone();
    let port = port();
    let worker = thread::spawn(move || {
        backend::run(
            &config(Some(python("import sys; sys.stdin.buffer.read()"))),
            port,
            &worker_cancelled,
            |event| panic!("unexpected event: {event:?}"),
        );
    });
    thread::sleep(Duration::from_millis(300));
    cancelled.store(true, Ordering::Release);
    worker.join().unwrap();
}

#[test]
fn attach_readiness_and_close_keep_the_server_alive() {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let address = listener.local_addr().unwrap();
    let server = thread::spawn(move || {
        for _ in 0..2 {
            let (mut peer, _) = listener.accept().unwrap();
            let mut request = String::new();
            BufReader::new(&mut peer).read_line(&mut request).unwrap();
            assert!(request.starts_with("GET /ready HTTP/1.1"));
            peer.write_all(b"HTTP/1.1 204 No Content\r\nContent-Length: 0\r\n\r\n")
                .unwrap();
        }
    });
    let cancelled = AtomicBool::new(false);
    backend::run(&config(None), address.port(), &cancelled, |event| {
        assert!(matches!(event, Event::Ready));
        cancelled.store(true, Ordering::Release);
    });
    let mut peer = std::net::TcpStream::connect(address).unwrap();
    peer.write_all(b"GET /ready HTTP/1.1\r\n\r\n").unwrap();
    server.join().unwrap();
}
