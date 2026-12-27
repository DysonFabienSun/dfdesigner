use crate::{backend::command_line, manifest::Manifest};
use std::{
    ffi::{OsStr, OsString},
    fs, io,
    os::windows::ffi::{OsStrExt, OsStringExt},
    path::{Path, PathBuf},
};
use webview2_com::CoTaskMemPWSTR;
use windows::{
    Win32::{
        Foundation::{ERROR_ALREADY_EXISTS, ERROR_FILE_EXISTS},
        Storage::{
            EnhancedStorage::PKEY_AppUserModel_ID,
            FileSystem::{MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH, MoveFileExW},
        },
        System::Com::{
            CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, CoCreateInstance, CoInitializeEx,
            CoUninitialize, IPersistFile, STGM_READ,
            StructuredStorage::{PROPVARIANT, PropVariantToStringAlloc},
        },
        UI::Shell::{
            FOLDERID_Desktop, FOLDERID_Programs, IShellLinkW, KF_FLAG_DEFAULT,
            PropertiesSystem::IPropertyStore, SHGetKnownFolderPath, ShellLink,
        },
    },
    core::{HSTRING, Interface, PCWSTR},
};

pub enum Destination {
    Desktop,
    StartMenu(Vec<String>),
}

impl Destination {
    pub fn parse(options: &[OsString]) -> Result<Self, String> {
        match options {
            [choice] if choice == "--desktop" => Ok(Self::Desktop),
            [choice] if choice == "--start-menu" => Ok(Self::StartMenu(Vec::new())),
            [choice, flag, group] if choice == "--start-menu" && flag == "--folder" => {
                let group = group
                    .to_str()
                    .ok_or("The Start menu group must be valid Unicode.")?;
                let parts = group.split(['/', '\\']);
                parts
                    .map(|part| valid_name(part).map(|()| part.to_owned()))
                    .collect::<Result<_, _>>()
                    .map(Self::StartMenu)
                    .map_err(|err| format!("Invalid Start menu group: {err}"))
            }
            _ => Err(
                "Choose exactly one destination: --desktop or --start-menu [--folder <group>]."
                    .into(),
            ),
        }
    }
}

fn valid_name(name: &str) -> Result<(), String> {
    let stem = name
        .split('.')
        .next()
        .unwrap_or_default()
        .trim_end()
        .to_ascii_uppercase();
    let reserved = matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || stem
            .strip_prefix("COM")
            .or_else(|| stem.strip_prefix("LPT"))
            .is_some_and(|n| {
                matches!(
                    n,
                    "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³"
                )
            });
    if name.is_empty()
        || name.ends_with([' ', '.'])
        || reserved
        || name
            .chars()
            .any(|c| c.is_ascii_control() || "<>:\"/\\|?*".contains(c))
    {
        return Err(format!("{name:?} is not a safe Windows filename"));
    }
    Ok(())
}

struct Apartment;
impl Drop for Apartment {
    fn drop(&mut self) {
        unsafe { CoUninitialize() };
    }
}

pub fn create(manifest: &Manifest, destination: &Destination) -> Result<PathBuf, (u8, String)> {
    valid_name(&manifest.title).map_err(|error| (2, format!("Shortcut title: {error}")))?;
    let folder = destination_folder(destination).map_err(|error| (3, error))?;
    let path = folder.join(format!("{}.lnk", manifest.title));
    save(manifest, &path).map_err(|error| (3, format!("Shortcut {}: {error}", path.display())))?;
    Ok(path)
}

fn destination_folder(destination: &Destination) -> Result<PathBuf, String> {
    let (id, environment, label) = match destination {
        Destination::Desktop => (&FOLDERID_Desktop, "DFSHELL_TEST_DESKTOP", "Desktop"),
        Destination::StartMenu(_) => (
            &FOLDERID_Programs,
            "DFSHELL_TEST_PROGRAMS",
            "Start menu Programs",
        ),
    };
    let root = if cfg!(debug_assertions)
        && let Some(path) = std::env::var_os(environment)
    {
        PathBuf::from(path)
    } else {
        let path = unsafe { SHGetKnownFolderPath(id, KF_FLAG_DEFAULT, None) }
            .map_err(|error| format!("Find current user's {label}: {error}"))?;
        let folder = unsafe { OsString::from_wide(path.as_wide()) };
        drop(CoTaskMemPWSTR::from(path));
        PathBuf::from(folder)
    };
    let io_error = |path: &Path, error: io::Error| format!("{}: {error}", path.display());
    let canonical_root = fs::canonicalize(&root).map_err(|e| io_error(&root, e))?;
    let mut folder = canonical_root.clone();
    if let Destination::StartMenu(parts) = destination {
        for part in parts {
            let next = folder.join(part);
            match fs::create_dir(&next) {
                Ok(()) => {}
                Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {}
                Err(error) => return Err(io_error(&next, error)),
            }
            folder = fs::canonicalize(&next).map_err(|e| io_error(&next, e))?;
            if !folder.starts_with(&canonical_root) || !folder.is_dir() {
                return Err(format!(
                    "{} is outside the Start menu destination or is not a folder.",
                    next.display()
                ));
            }
        }
    }
    // Shell COM APIs use ordinary DOS paths for .lnk files.
    Ok(root.join(
        folder
            .strip_prefix(canonical_root)
            .expect("verified destination"),
    ))
}

fn save(manifest: &Manifest, path: &Path) -> Result<(), String> {
    unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok() }.map_err(|e| e.to_string())?;
    let _apartment = Apartment;
    let executable =
        std::env::current_exe().map_err(|e| format!("Resolve pinned executable: {e}"))?;
    let directory = manifest.path.parent().expect("manifest parent");
    let description = format!("DFShell application {}", manifest.id);
    let refresh = match fs::symlink_metadata(path) {
        Ok(meta) if meta.is_file() && !meta.file_type().is_symlink() => {
            if !owns_shortcut(path, &manifest.id, &description).unwrap_or(false) {
                return Err("An unrelated file already uses this name. Choose a different destination or title.".into());
            }
            true
        }
        Ok(_) => return Err("An unrelated entry already uses this name.".into()),
        Err(err) if err.kind() == io::ErrorKind::NotFound => false,
        Err(err) => return Err(err.to_string()),
    };
    let mut temp = TemporaryLink::new(path.parent().expect("shortcut parent"))?;
    let result = unsafe {
        let link: IShellLinkW =
            CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER).map_err(|e| e.to_string())?;
        link.SetPath(&wide(executable.as_os_str()))
            .map_err(|e| format!("Set pinned shortcut target: {e}"))?;
        let arguments = command_line([manifest.path.as_os_str()]);
        link.SetArguments(PCWSTR(arguments.as_ptr()))
            .map_err(|e| format!("Set manifest argument: {e}"))?;
        link.SetWorkingDirectory(&wide(directory.as_os_str()))
            .map_err(|e| format!("Set shortcut working directory: {e}"))?;
        link.SetDescription(&HSTRING::from(&description))
            .map_err(|e| e.to_string())?;
        if let Some(icon) = &manifest.icon {
            link.SetIconLocation(&wide(icon.as_os_str()), 0)
                .map_err(|e| format!("Set icon {}: {e}", icon.display()))?;
        }
        let store: IPropertyStore = link.cast().map_err(|e| e.to_string())?;
        store
            .SetValue(
                &PKEY_AppUserModel_ID,
                &PROPVARIANT::from(manifest.id.as_str()),
            )
            .map_err(|e| e.to_string())?;
        store.Commit().map_err(|e| e.to_string())?;
        let persist: IPersistFile = link.cast().map_err(|e| e.to_string())?;
        persist
            .Save(&wide(temp.path().as_os_str()), false)
            .map_err(|e| format!("Write temporary link: {e}"))?;
        if refresh
            && !owns_shortcut(
                path,
                &manifest.id,
                &format!("DFShell application {}", manifest.id),
            )
            .unwrap_or(false)
        {
            return Err("The existing shortcut changed during the update.".into());
        }
        let flags = if refresh {
            MOVEFILE_WRITE_THROUGH | MOVEFILE_REPLACE_EXISTING
        } else {
            MOVEFILE_WRITE_THROUGH
        };
        MoveFileExW(
            &wide(temp.path().as_os_str()),
            &wide(path.as_os_str()),
            flags,
        )
    };
    if result.is_ok() {
        temp.0.take();
    }
    result.map_err(|error| {
        if matches!(error.code(), code if code == ERROR_FILE_EXISTS.to_hresult() || code == ERROR_ALREADY_EXISTS.to_hresult()) {
            "Another file appeared at the shortcut destination.".into()
        } else {
            format!("Install shortcut: {error}")
        }
    })
}

fn owns_shortcut(path: &Path, id: &str, description: &str) -> windows::core::Result<bool> {
    unsafe {
        let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
        link.cast::<IPersistFile>()?
            .Load(&wide(path.as_os_str()), STGM_READ)?;
        let mut actual = [0u16; 256];
        link.GetDescription(&mut actual)?;
        let len = actual
            .iter()
            .position(|&unit| unit == 0)
            .unwrap_or(actual.len());
        if !actual[..len].iter().copied().eq(description.encode_utf16()) {
            return Ok(false);
        }
        let property = link
            .cast::<IPropertyStore>()?
            .GetValue(&PKEY_AppUserModel_ID)?;
        let saved_id = CoTaskMemPWSTR::from(PropVariantToStringAlloc(&property)?);
        Ok(saved_id.to_string() == id)
    }
}

fn wide(value: &OsStr) -> HSTRING {
    // Windows paths are UTF-16 and can include unpaired code units.
    HSTRING::from_wide(&value.encode_wide().collect::<Vec<_>>())
}

struct TemporaryLink(Option<PathBuf>);

impl TemporaryLink {
    fn path(&self) -> &Path {
        self.0.as_deref().expect("reserved temporary shortcut")
    }
    fn new(folder: &Path) -> Result<Self, String> {
        for attempt in 0..128 {
            let path = folder.join(format!(".dfshell-{}-{attempt}.lnk", std::process::id()));
            match fs::OpenOptions::new()
                .write(true)
                .create_new(true)
                .open(&path)
            {
                Ok(_) => return Ok(Self(Some(path))),
                Err(err) if err.kind() == io::ErrorKind::AlreadyExists => continue,
                Err(err) => return Err(format!("Create temporary shortcut: {err}")),
            }
        }
        Err("Could not reserve a temporary shortcut filename.".into())
    }
}

impl Drop for TemporaryLink {
    fn drop(&mut self) {
        if let Some(path) = &self.0 {
            let _ = fs::remove_file(path);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shortcut_filenames_reject_windows_reserved_and_path_names() {
        for name in [
            "",
            ".",
            "..",
            "a/../b",
            "a\\b",
            "C:tool",
            "LPT².txt",
            "CON",
            "x.",
            "x ",
            "a?b",
        ] {
            assert!(valid_name(name).is_err(), "{name}");
        }
        assert!(valid_name("合成 App 版本 1").is_ok());
    }

    #[test]
    fn shortcut_destination_requires_exactly_one_choice() {
        let args = |values: &[&str]| values.iter().map(OsString::from).collect::<Vec<_>>();
        for options in [
            &[][..],
            &["--desktop", "--start-menu"],
            &["--desktop", "--folder", "Group"],
            &["--start-menu", "--folder", "../Group"],
        ] {
            assert!(Destination::parse(&args(options)).is_err());
        }
        let actual = Destination::parse(&args(&["--start-menu", "--folder", "Safe/合成"])).unwrap();
        assert!(matches!(actual, Destination::StartMenu(parts) if parts == ["Safe", "合成"]));
    }
}
