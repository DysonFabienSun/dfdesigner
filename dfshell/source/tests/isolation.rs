use dfshell::{
    geometry::{Monitor, Saved, restored},
    manifest::Window,
};
use std::{
    fs,
    io::{BufRead, BufReader, Write},
    net::TcpListener,
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    },
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use windows::{
    Win32::{
        Foundation::{LPARAM, RECT, WPARAM},
        Storage::EnhancedStorage::PKEY_AppUserModel_ID,
        System::Com::{
            COINIT_APARTMENTTHREADED, CoInitializeEx, CoUninitialize,
            StructuredStorage::PropVariantToStringAlloc,
        },
        UI::{
            Shell::PropertiesSystem::{IPropertyStore, SHGetPropertyStoreForWindow},
            WindowsAndMessaging::{FindWindowW, PostMessageW, WM_CLOSE},
        },
    },
    core::HSTRING,
};

#[test]
fn restored_bounds_are_scaled_clamped_and_recentered_when_a_monitor_disappears() {
    let display = Monitor {
        name: "remaining".into(),
        screen: RECT {
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1080,
        },
        work: RECT {
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1040,
        },
        dpi: 144,
        primary: true,
    };
    let mut saved = Saved {
        x: 1700,
        y: -50,
        width: 800,
        height: 480,
        monitor: display.name.clone(),
        maximized: false,
    };
    let (bounds, _) = restored(
        &Window::default(),
        Some(&saved),
        std::slice::from_ref(&display),
    )
    .unwrap();
    assert_eq!(
        (bounds.left, bounds.top, bounds.right, bounds.bottom),
        (720, 0, 1920, 720)
    );
    saved.monitor = "removed".into();
    let (bounds, _) = restored(&Window::default(), Some(&saved), &[display]).unwrap();
    assert_eq!(
        (bounds.left, bounds.top, bounds.right, bounds.bottom),
        (360, 160, 1560, 880)
    );
}

struct App {
    child: Child,
    title: String,
}

impl App {
    fn launch(path: &Path, title: &str) -> Self {
        Self {
            child: Command::new(env!("CARGO_BIN_EXE_dfshell"))
                .arg(path)
                .stdout(Stdio::null())
                .stderr(Stdio::inherit())
                .spawn()
                .unwrap(),
            title: title.to_owned(),
        }
    }

    fn close(&mut self) -> bool {
        if let Ok(hwnd) = unsafe { FindWindowW(None, &HSTRING::from(&self.title)) } {
            let _ = unsafe { PostMessageW(Some(hwnd), WM_CLOSE, WPARAM(0), LPARAM(0)) };
        }
        wait(&mut self.child, Duration::from_secs(10))
    }
}

impl Drop for App {
    fn drop(&mut self) {
        if self.child.try_wait().ok().flatten().is_none() {
            self.close();
        }
    }
}

fn wait(child: &mut Child, timeout: Duration) -> bool {
    let end = Instant::now() + timeout;
    while Instant::now() < end {
        if let Some(status) = child.try_wait().unwrap() {
            return status.success();
        }
        thread::sleep(Duration::from_millis(30));
    }
    false
}

struct Server {
    done: Arc<AtomicBool>,
    worker: Option<thread::JoinHandle<()>>,
}

impl Drop for Server {
    fn drop(&mut self) {
        self.done.store(true, Ordering::Release);
        self.worker.take().unwrap().join().unwrap();
    }
}

fn http_fixture(root: PathBuf) -> (u16, Server) {
    let http = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = http.local_addr().unwrap().port();
    http.set_nonblocking(true).unwrap();
    let done = Arc::new(AtomicBool::new(false));
    let stop = done.clone();
    let worker = thread::spawn(move || {
        while !stop.load(Ordering::Acquire) {
            let Ok((mut conn, _)) = http.accept() else {
                thread::sleep(Duration::from_millis(10));
                continue;
            };
            conn.set_read_timeout(Some(Duration::from_millis(500)))
                .unwrap();
            let mut line = String::new();
            if BufReader::new(&mut conn).read_line(&mut line).is_err() {
                continue;
            }
            let path = line.split_whitespace().nth(1).unwrap_or("/");
            let body = match path {
                "/a" => "<script>fetch('/shown-a')</script>",
                "/b" => "<script>fetch('/shown-b')</script>",
                "/shown-a" | "/shown-b" => {
                    fs::write(root.join(&path[1..]), "rendered").unwrap();
                    "done"
                }
                _ => "ready",
            };
            let _ = write!(
                conn,
                "HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                body.len()
            );
        }
    });
    (
        port,
        Server {
            done,
            worker: Some(worker),
        },
    )
}

#[test]
fn simultaneous_apps_have_independent_windows_and_profiles() {
    if std::env::var_os("DFSHELL_RUN_DESKTOP_TESTS").is_none() {
        eprintln!(
            "Desktop isolation check skipped. Set DFSHELL_RUN_DESKTOP_TESTS=1 in an interactive Windows session."
        );
        return;
    }
    let tag = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_millis();
    let root = PathBuf::from(".scratch/2026-12-14-001-host-qa").join(format!("isolation-{tag}"));
    fs::create_dir_all(&root).unwrap();
    let (port, _server) = http_fixture(root.clone());
    let mut apps = Vec::new();
    unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok().unwrap() };
    for name in ["a", "b"] {
        let id = format!("Test.Isolation{tag}.{name}");
        let title = format!("DFShell Isolation {tag} {name}");
        let manifest = root.join(format!("{name}.json"));
        fs::write(
            &manifest,
            serde_json::to_vec(&serde_json::json!({
                "version": 1, "id": id, "title": title,
                "url": format!("http://127.0.0.1:{port}/{name}"),
                "backend": {"mode": "attach", "readyPath": "/ready"},
            }))
            .unwrap(),
        )
        .unwrap();
        apps.push((App::launch(&manifest, &title), manifest, id));
    }
    let deadline = Instant::now() + Duration::from_secs(20);
    for marker in ["shown-a", "shown-b"] {
        while !root.join(marker).is_file() && Instant::now() < deadline {
            for (app, _, _) in &mut apps {
                assert!(
                    app.child.try_wait().unwrap().is_none(),
                    "host exited {:?}",
                    app.child.try_wait().unwrap()
                );
            }
            thread::sleep(Duration::from_millis(50));
        }
        assert!(
            root.join(marker).is_file(),
            "page marker {marker} missing, see {}",
            root.display()
        );
    }
    for (app, path, id) in &mut apps {
        let mut duplicate = App::launch(path, &app.title);
        assert!(
            wait(&mut duplicate.child, Duration::from_secs(5)),
            "activation failed"
        );
        unsafe {
            let hwnd = FindWindowW(None, &HSTRING::from(&app.title)).unwrap();
            let store: IPropertyStore = SHGetPropertyStoreForWindow(hwnd).unwrap();
            let value = store.GetValue(&PKEY_AppUserModel_ID).unwrap();
            let assigned = PropVariantToStringAlloc(&value).unwrap();
            assert_eq!(&assigned.to_string().unwrap(), id);
            windows::Win32::System::Com::CoTaskMemFree(Some(assigned.0.cast()));
        }
        let key = id
            .bytes()
            .map(|byte| format!("{byte:02x}"))
            .collect::<String>();
        let storage = key
            .as_bytes()
            .chunks(64)
            .fold(root.join(".dfshell"), |path, part| {
                path.join(std::str::from_utf8(part).unwrap())
            });
        assert!(storage.join("profile").is_dir());
        assert!(app.close(), "window should close normally");
        assert!(storage.join("logs/host.log").is_file());
        assert!(storage.join("window.json").is_file());
    }
    unsafe { CoUninitialize() };
}
