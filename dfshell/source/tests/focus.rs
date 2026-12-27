use std::{
    fs,
    io::{BufRead, BufReader, Write},
    net::TcpListener,
    path::PathBuf,
    process::{Child, Command, Stdio},
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use windows::{
    Win32::{
        Foundation::{HWND, LPARAM, WPARAM},
        UI::{
            Input::KeyboardAndMouse::{INPUT, INPUT_MOUSE, SendInput},
            WindowsAndMessaging::{
                FindWindowW, GetForegroundWindow, PostMessageW, SW_MINIMIZE, SW_RESTORE,
                SetForegroundWindow, ShowWindow, WM_CLOSE,
            },
        },
    },
    core::HSTRING,
};

// Keeps reporting the page's own, unmodified focus state, so one lost request cannot leave it stale.
const PAGE: &str = "<!doctype html><script>(async()=>{for(;;){await fetch('/focus'+location.pathname+'/'+document.hasFocus()).catch(()=>{});await new Promise(r=>setTimeout(r,50))}})()</script>";

struct App {
    child: Child,
    title: String,
}

impl App {
    fn window(&self) -> Option<HWND> {
        unsafe { FindWindowW(None, &HSTRING::from(&self.title)) }.ok()
    }
}

impl Drop for App {
    fn drop(&mut self) {
        if let Some(hwnd) = self.window() {
            let _ = unsafe { PostMessageW(Some(hwnd), WM_CLOSE, WPARAM(0), LPARAM(0)) };
        }
        if !until(5, || self.child.try_wait().ok().flatten().is_some()) {
            let _ = self.child.kill();
        }
    }
}

fn until(seconds: u64, mut done: impl FnMut() -> bool) -> bool {
    let end = Instant::now() + Duration::from_secs(seconds);
    while Instant::now() < end {
        if done() {
            return true;
        }
        thread::sleep(Duration::from_millis(30));
    }
    false
}

fn bring_forward(hwnd: HWND) {
    let done = until(3, || unsafe {
        // An empty mouse event lets this process set the foreground window.
        SendInput(
            &[INPUT {
                r#type: INPUT_MOUSE,
                ..Default::default()
            }],
            std::mem::size_of::<INPUT>() as i32,
        );
        let _ = SetForegroundWindow(hwnd);
        GetForegroundWindow() == hwnd
    });
    assert!(done, "could not bring the test window forward");
}

struct Pages {
    focus: Arc<Mutex<[Option<bool>; 2]>>,
    stop: Arc<AtomicBool>,
    worker: Option<thread::JoinHandle<()>>,
    port: u16,
}

impl Pages {
    fn serve() -> Self {
        let http = TcpListener::bind("127.0.0.1:0").unwrap();
        http.set_nonblocking(true).unwrap();
        let port = http.local_addr().unwrap().port();
        let focus = Arc::new(Mutex::new([None; 2]));
        let stop = Arc::new(AtomicBool::new(false));
        let (seen, done) = (focus.clone(), stop.clone());
        let worker = thread::spawn(move || {
            while !done.load(Ordering::Acquire) {
                let Ok((mut conn, _)) = http.accept() else {
                    thread::sleep(Duration::from_millis(10));
                    continue;
                };
                let _ = conn.set_read_timeout(Some(Duration::from_millis(500)));
                let mut line = String::new();
                if BufReader::new(&mut conn).read_line(&mut line).is_err() {
                    continue;
                }
                let path = line.split_whitespace().nth(1).unwrap_or("/");
                if let Some(report) = path.strip_prefix("/focus/") {
                    seen.lock().unwrap()[usize::from(report.starts_with('b'))] =
                        Some(report.ends_with("true"));
                }
                let body = if matches!(path, "/a" | "/b") {
                    PAGE
                } else {
                    "ok"
                };
                let _ = write!(
                    conn,
                    "HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                    body.len()
                );
            }
        });
        Self {
            focus,
            stop,
            worker: Some(worker),
            port,
        }
    }

    fn expect(&self, front: HWND, expected: [bool; 2], step: &str) {
        let expected = expected.map(Some);
        let mut interrupted = false;
        until(3, || {
            interrupted |= unsafe { GetForegroundWindow() } != front;
            interrupted || *self.focus.lock().unwrap() == expected
        });
        assert!(
            !interrupted,
            "INTERRUPTED at {step}: another window came to the front. Run again without switching windows."
        );
        assert_eq!(*self.focus.lock().unwrap(), expected, "{step}");
    }
}

impl Drop for Pages {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Release);
        self.worker.take().unwrap().join().unwrap();
    }
}

#[test]
fn page_has_focus_whenever_its_window_is_active() {
    if std::env::var_os("DFSHELL_RUN_DESKTOP_TESTS").is_none() {
        eprintln!(
            "Desktop focus check skipped. Set DFSHELL_RUN_DESKTOP_TESTS=1 in an interactive Windows session."
        );
        return;
    }
    let tag = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_millis();
    let root = PathBuf::from(".scratch/focus-qa").join(tag.to_string());
    fs::create_dir_all(&root).unwrap();
    let pages = Pages::serve();
    let apps = [("a", "native"), ("b", "html")].map(|(name, title_bar)| {
        let title = format!("DFShell Focus {tag} {name}");
        let manifest = root.join(format!("{name}.json"));
        fs::write(
            &manifest,
            serde_json::to_vec(&serde_json::json!({
                "version": 1, "id": format!("Test.Focus{tag}.{name}"), "title": title,
                "url": format!("http://127.0.0.1:{}/{name}", pages.port),
                "backend": {"mode": "attach", "readyPath": "/ready"},
                "window": {"titleBar": title_bar},
            }))
            .unwrap(),
        )
        .unwrap();
        App {
            child: Command::new(env!("CARGO_BIN_EXE_dfshell"))
                .arg(&manifest)
                .stdout(Stdio::null())
                .stderr(Stdio::inherit())
                .spawn()
                .unwrap(),
            title,
        }
    });
    assert!(
        until(20, || pages
            .focus
            .lock()
            .unwrap()
            .iter()
            .all(Option::is_some)),
        "pages did not load, see {}",
        root.display()
    );
    let [a, b] = [&apps[0], &apps[1]].map(|app| app.window().unwrap());

    for round in 1..=2 {
        bring_forward(a);
        pages.expect(a, [true, false], &format!("round {round}: a in front"));
        bring_forward(b);
        pages.expect(b, [false, true], &format!("round {round}: b in front"));
    }
    unsafe {
        let _ = ShowWindow(b, SW_MINIMIZE);
        bring_forward(a);
        pages.expect(a, [true, false], "b minimized, a in front");
        let _ = ShowWindow(b, SW_RESTORE);
    }
    bring_forward(b);
    pages.expect(b, [false, true], "b restored");
}
