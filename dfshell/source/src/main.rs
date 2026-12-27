#![windows_subsystem = "windows"]

use dfshell::{
    manifest::Manifest,
    shortcut::{self, Destination},
};
use std::{path::Path, process::ExitCode};
use windows::Win32::System::Console::{ATTACH_PARENT_PROCESS, AttachConsole};

const HELP: &str = "Usage: dfshell.exe <manifest.json>\n       dfshell.exe --check <manifest.json>\n       dfshell.exe --create-shortcut <manifest.json> --desktop\n       dfshell.exe --create-shortcut <manifest.json> --start-menu [--folder <group>]\n       dfshell.exe --version\n       dfshell.exe --help";

fn main() -> ExitCode {
    unsafe {
        let _ = AttachConsole(ATTACH_PARENT_PROCESS);
    }
    let args: Vec<_> = std::env::args_os().skip(1).collect();
    let result = match args.as_slice() {
        [flag] if flag == "--version" => {
            println!("dfshell {}", env!("CARGO_PKG_VERSION"));
            Ok(())
        }
        [flag] if flag == "--help" => {
            println!("{HELP}");
            Ok(())
        }
        [flag, path] if flag == "--check" => check(Path::new(path)),
        [flag, path, options @ ..] if flag == "--create-shortcut" => {
            create_shortcut(Path::new(path), options)
        }
        [path] if !path.to_string_lossy().starts_with('-') => launch(Path::new(path)),
        _ => Err((2, HELP.to_owned())),
    };
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err((code, error)) => {
            eprintln!("{error}");
            ExitCode::from(code)
        }
    }
}

fn check(path: &Path) -> Result<(), (u8, String)> {
    let manifest = Manifest::load(path).map_err(|error| (2, error))?;
    println!("Manifest valid for {}", manifest.id);
    Ok(())
}

fn launch(path: &Path) -> Result<(), (u8, String)> {
    let dialog_enabled =
        !(cfg!(debug_assertions) && std::env::var_os("DFSHELL_TEST_HEADLESS_ERRORS").is_some());
    let manifest = Manifest::load(path).map_err(|error| {
        if dialog_enabled {
            dfshell::host::show_error(&error);
        }
        (2, error)
    })?;
    dfshell::host::run(manifest).map_err(|error| {
        if dialog_enabled && error.show_dialog {
            dfshell::host::show_error(&error.message);
        }
        (error.code, error.message)
    })
}

fn create_shortcut(path: &Path, options: &[std::ffi::OsString]) -> Result<(), (u8, String)> {
    let destination = Destination::parse(options).map_err(|error| (2, error))?;
    let manifest = Manifest::load(path).map_err(|error| (2, error))?;
    let shortcut = shortcut::create(&manifest, &destination)?;
    println!("{}", shortcut.display());
    Ok(())
}
