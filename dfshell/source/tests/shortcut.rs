use std::{
    fs,
    net::TcpListener,
    os::windows::{ffi::OsStrExt, fs::OpenOptionsExt},
    path::{Path, PathBuf},
    process::{Child, Command, Output, Stdio},
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use webview2_com::CoTaskMemPWSTR;
use windows::{
    Win32::{
        Foundation::{CloseHandle, HANDLE, HWND, LPARAM, WAIT_OBJECT_0, WPARAM},
        Storage::EnhancedStorage::PKEY_AppUserModel_ID,
        System::{
            Com::{
                CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, CoCreateInstance, CoInitializeEx,
                CoUninitialize, IPersistFile, STGM_READ,
                StructuredStorage::PropVariantToStringAlloc,
            },
            Threading::{GetProcessId, WaitForSingleObject},
        },
        UI::{
            Shell::{
                IShellLinkW,
                PropertiesSystem::{IPropertyStore, SHGetPropertyStoreForWindow},
                SEE_MASK_NOASYNC, SEE_MASK_NOCLOSEPROCESS, SHELLEXECUTEINFOW, SLGP_RAWPATH,
                ShellExecuteExW, ShellLink,
            },
            WindowsAndMessaging::{
                FindWindowW, GetWindowThreadProcessId, PostMessageW, SW_SHOWNORMAL, WM_CLOSE,
            },
        },
    },
    core::{HSTRING, Interface},
};

struct Handle(HANDLE);
impl Drop for Handle {
    fn drop(&mut self) {
        unsafe {
            let _ = CloseHandle(self.0);
        }
    }
}

struct Window(HSTRING);
impl Window {
    fn hwnd(&self) -> HWND {
        unsafe { FindWindowW(None, &self.0).unwrap_or_default() }
    }

    fn close(&self) {
        let hwnd = self.hwnd();
        if !hwnd.0.is_null() {
            unsafe {
                let _ = PostMessageW(Some(hwnd), WM_CLOSE, WPARAM(0), LPARAM(0));
            }
        }
    }
}

impl Drop for Window {
    fn drop(&mut self) {
        self.close();
    }
}

struct Fixture(Child);
impl Drop for Fixture {
    fn drop(&mut self) {
        drop(self.0.stdin.take());
        let end = Instant::now() + Duration::from_secs(3);
        while Instant::now() < end {
            if self.0.try_wait().ok().flatten().is_some() {
                return;
            }
            thread::sleep(Duration::from_millis(40));
        }
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

fn wait_for(test: impl Fn() -> bool, clue: &str) {
    let end = Instant::now() + Duration::from_secs(15);
    while Instant::now() < end {
        if test() {
            return;
        }
        thread::sleep(Duration::from_millis(50));
    }
    panic!("{clue}");
}

fn file_string(path: &Path) -> HSTRING {
    HSTRING::from_wide(&path.as_os_str().encode_wide().collect::<Vec<_>>())
}

fn invoke_cli(exe: &Path, manifest: &Path, roots: &[PathBuf; 2], options: &[&str]) -> Output {
    Command::new(exe)
        .arg("--create-shortcut")
        .arg(manifest)
        .args(options)
        .env("DFSHELL_TEST_DESKTOP", &roots[0])
        .env("DFSHELL_TEST_PROGRAMS", &roots[1])
        .output()
        .unwrap()
}

fn create_link(exe: &Path, manifest: &Path, roots: &[PathBuf; 2], options: &[&str], link: &Path) {
    let output = invoke_cli(exe, manifest, roots, options);
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert_eq!(
        Path::new(String::from_utf8_lossy(&output.stdout).trim()),
        link
    );
}

fn string_value(store: &IPropertyStore) -> String {
    unsafe {
        let value = store.GetValue(&PKEY_AppUserModel_ID).unwrap();
        CoTaskMemPWSTR::from(PropVariantToStringAlloc(&value).unwrap()).to_string()
    }
}

fn assert_link(link: &Path, executable: &Path, manifest: &Path, icon: &Path, id: &str) {
    unsafe {
        let shell: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER).unwrap();
        shell
            .cast::<IPersistFile>()
            .unwrap()
            .Load(&file_string(link), STGM_READ)
            .unwrap();
        let decode = |buf: &[u16]| {
            String::from_utf16(&buf[..buf.iter().position(|&unit| unit == 0).unwrap_or(buf.len())])
                .unwrap()
        };
        let mut data = [0u16; 1024];
        shell
            .GetPath(&mut data, std::ptr::null_mut(), SLGP_RAWPATH.0 as u32)
            .unwrap();
        assert_eq!(Path::new(&decode(&data)), executable);
        data.fill(0);
        shell.GetArguments(&mut data).unwrap();
        assert_eq!(decode(&data), format!("\"{}\"", manifest.display()));
        data.fill(0);
        shell.GetIconLocation(&mut data, &mut 0).unwrap();
        assert_eq!(Path::new(&decode(&data)), icon);
        assert_eq!(string_value(&shell.cast().unwrap()), id);
    }
}

fn shell_launch(path: &Path) -> Handle {
    unsafe {
        let path = file_string(path);
        let mut launch = SHELLEXECUTEINFOW {
            cbSize: size_of::<SHELLEXECUTEINFOW>() as u32,
            fMask: SEE_MASK_NOCLOSEPROCESS | SEE_MASK_NOASYNC,
            lpFile: windows::core::PCWSTR(path.as_ptr()),
            nShow: SW_SHOWNORMAL.0,
            ..Default::default()
        };
        ShellExecuteExW(&mut launch).expect("Shell launch");
        assert!(
            !launch.hProcess.is_invalid(),
            "Shell should return the launched process"
        );
        Handle(launch.hProcess)
    }
}

fn write_icon(path: &Path) {
    let mut bytes = vec![
        0, 0, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 32, 0, 48, 0, 0, 0, 22, 0, 0, 0,
    ];
    for value in [40u32, 1, 2, 0x00200001, 0, 0, 0, 0, 0, 0] {
        bytes.extend(value.to_le_bytes());
    }
    bytes.extend([0x50, 0x90, 0xff, 0xff, 0, 0, 0, 0]);
    fs::write(path, bytes).unwrap();
}

#[test]
fn shortcut_shell_roundtrip_handles_long_unicode_paths_and_safe_refresh() {
    if std::env::var_os("DFSHELL_RUN_DESKTOP_TESTS").is_none() {
        eprintln!(
            "Shortcut Shell matrix skipped. Set DFSHELL_RUN_DESKTOP_TESTS=1 on an interactive desktop."
        );
        return;
    }
    let tag = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_millis()
        % 100_000_000;
    let root = std::env::current_dir()
        .unwrap()
        .join(format!(".scratch\\2026-12-14-001-host-qa\\link-{tag}"));
    let roots = [root.join("Desktop test"), root.join("Programs test")];
    let builds = root.join("A synthetic pinned application directory with spaces 版本");
    let app_dir = root.join("Application data containing a separately quoted manifest 文件 夹");
    for folder in [
        &roots[0],
        &roots[1],
        &builds.join("0.1.0"),
        &builds.join("0.1.1"),
        &app_dir,
    ] {
        fs::create_dir_all(folder).unwrap();
    }
    let exe_a = builds.join("0.1.0\\dfshell.exe");
    let exe_b = builds.join("0.1.1\\dfshell.exe");
    for executable in [&exe_a, &exe_b] {
        fs::copy(env!("CARGO_BIN_EXE_dfshell"), executable).unwrap();
    }
    let path = app_dir.join("Synthetic app manifest 合成 with spaces.json");
    let units =
        exe_a.as_os_str().encode_wide().count() + path.as_os_str().encode_wide().count() + 6;
    assert!(units >= 347, "{units}");
    let icon = app_dir.join("合成 icon.ico");
    write_icon(&icon);
    let port = TcpListener::bind("127.0.0.1:0")
        .unwrap()
        .local_addr()
        .unwrap()
        .port();
    let title = format!("合成 Shortcut {tag}");
    let id = format!("QA.Link{tag}");
    fs::write(&path, serde_json::json!({
        "version":1, "id":id, "title":title, "icon":icon, "url":format!("http://127.0.0.1:{port}/?run=shortcut"),
        "backend":{"mode":"attach","readyPath":"/ready"}, "storageDir":root.join("p")
    }).to_string()).unwrap();
    let _backend = Fixture(
        Command::new("python.exe")
            .current_dir("examples/python")
            .args(["server.py", &port.to_string(), "--managed", "--evidence"])
            .arg(&root)
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .spawn()
            .unwrap(),
    );

    let window = Window(HSTRING::from(&title));
    let mut ordinary = Command::new(&exe_a)
        .arg(&path)
        .env("DFSHELL_TEST_DESKTOP", &roots[0])
        .env("DFSHELL_TEST_PROGRAMS", &roots[1])
        .spawn()
        .unwrap();
    wait_for(
        || root.join("shortcut.txt").is_file(),
        "Ordinary launch did not render",
    );
    for folder in &roots {
        assert_eq!(
            fs::read_dir(folder).unwrap().count(),
            0,
            "ordinary launch wrote shortcuts"
        );
    }
    window.close();
    assert!(ordinary.wait().unwrap().success());

    unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok().unwrap() };
    let desktop = roots[0].join(format!("{title}.lnk"));
    let menu = roots[1].join(format!("{title}.lnk"));
    let grouped = roots[1].join(format!("Tools/合成/{title}.lnk"));
    let unwanted = b"unrelated collision contents";
    fs::write(&menu, unwanted).unwrap();
    let collision = invoke_cli(&exe_a, &path, &roots, &["--start-menu"]);
    assert_eq!(collision.status.code(), Some(3));
    assert_eq!(fs::read(&menu).unwrap(), unwanted);
    fs::rename(&menu, roots[1].join("unrelated kept.lnk")).unwrap();
    create_link(&exe_a, &path, &roots, &["--desktop"], &desktop);
    create_link(&exe_a, &path, &roots, &["--start-menu"], &menu);
    create_link(
        &exe_a,
        &path,
        &roots,
        &["--start-menu", "--folder", "Tools/合成"],
        &grouped,
    );
    for link in [&desktop, &menu, &grouped] {
        assert_link(link, &exe_a, &path, &icon, &id);
    }
    assert_eq!(fs::read_dir(&roots[0]).unwrap().count(), 1);
    assert!(window.hwnd().0.is_null(), "creating links launched the app");

    let primary = shell_launch(&grouped);
    wait_for(
        || fs::read_to_string(root.join("shortcut.txt")).is_ok_and(|value| value == "2"),
        "Shell did not launch the expected app",
    );
    let hwnd = window.hwnd();
    unsafe {
        let mut window_pid = 0;
        GetWindowThreadProcessId(hwnd, Some(&mut window_pid));
        assert_eq!(window_pid, GetProcessId(primary.0));
        let store: IPropertyStore = SHGetPropertyStoreForWindow(hwnd).unwrap();
        assert_eq!(string_value(&store), id);
        let duplicate = shell_launch(&desktop);
        assert_eq!(WaitForSingleObject(duplicate.0, 5000), WAIT_OBJECT_0);
        let mut exit = 1;
        windows::Win32::System::Threading::GetExitCodeProcess(duplicate.0, &mut exit).unwrap();
        assert_eq!(exit, 0);
        assert_eq!(window.hwnd(), hwnd);
    }
    window.close();
    assert_eq!(
        unsafe { WaitForSingleObject(primary.0, 10000) },
        WAIT_OBJECT_0
    );

    let original = fs::read(&desktop).unwrap();
    let lock = fs::OpenOptions::new()
        .read(true)
        .share_mode(1)
        .open(&desktop)
        .unwrap();
    assert_eq!(
        invoke_cli(&exe_b, &path, &roots, &["--desktop"])
            .status
            .code(),
        Some(3)
    );
    assert_eq!(fs::read(&desktop).unwrap(), original);
    drop(lock);
    create_link(&exe_b, &path, &roots, &["--desktop"], &desktop);
    assert_link(&desktop, &exe_b, &path, &icon, &id);
    assert_link(&grouped, &exe_a, &path, &icon, &id);
    let updated = shell_launch(&desktop);
    wait_for(
        || fs::read_to_string(root.join("shortcut.txt")).is_ok_and(|value| value == "3"),
        "Updated Shell link did not reopen the app",
    );
    window.close();
    assert_eq!(
        unsafe { WaitForSingleObject(updated.0, 10000) },
        WAIT_OBJECT_0
    );
    unsafe { CoUninitialize() };
    println!(
        "Verified {units} UTF-16 units, Unicode, AppUserModelID, activation, refresh and collision preservation at {}",
        root.display()
    );
}
