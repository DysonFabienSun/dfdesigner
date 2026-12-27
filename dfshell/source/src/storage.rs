use crate::{geometry::Saved, manifest::Manifest};
use std::{
    fmt::Write as _,
    fs::{self, File, OpenOptions},
    io::{self, Write},
    os::windows::{ffi::OsStrExt, fs::OpenOptionsExt},
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};
use windows::{
    Win32::Storage::FileSystem::{
        FILE_FLAG_DELETE_ON_CLOSE, MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH, MoveFileExW,
    },
    core::PCWSTR,
};

const LOG_LIMIT: u64 = 1024 * 1024;

#[derive(Clone)]
pub struct Storage {
    pub profile: PathBuf,
    pub log: PathBuf,
    pub window: PathBuf,
}

impl Storage {
    pub fn paths(manifest: &Manifest) -> Self {
        let mut key = String::with_capacity(manifest.id.len() * 2);
        for byte in manifest.id.bytes() {
            write!(key, "{byte:02x}").expect("writing to String");
        }
        let mut root = manifest.storage_root.clone();
        for part in key.as_bytes().chunks(64) {
            root.push(std::str::from_utf8(part).expect("ASCII hex"));
        }
        Self {
            profile: root.join("profile"),
            log: root.join("logs").join("host.log"),
            window: root.join("window.json"),
        }
    }

    pub fn prepare(&self) -> Result<Option<Saved>, String> {
        if cfg!(debug_assertions) && std::env::var_os("DFSHELL_TEST_DENY_STORAGE").is_some() {
            return Err(at(
                &self.profile,
                io::Error::from(io::ErrorKind::PermissionDenied),
            ));
        }
        fs::create_dir_all(&self.profile).map_err(|err| at(&self.profile, err))?;
        probe_profile(&self.profile)?;
        let logs = self.log.parent().expect("log parent");
        fs::create_dir_all(logs).map_err(|err| at(logs, err))?;
        self.log_event("starting")?;
        match fs::read(&self.window) {
            Ok(data) => {
                OpenOptions::new()
                    .write(true)
                    .open(&self.window)
                    .map_err(|err| at(&self.window, err))?;
                Ok(serde_json::from_slice(&data).ok())
            }
            Err(err) if err.kind() == io::ErrorKind::NotFound => Ok(None),
            Err(err) => Err(at(&self.window, err)),
        }
    }

    pub fn log_event(&self, event: &str) -> Result<(), String> {
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs();
        let line = format!("{now} {event}\n");
        if fs::metadata(&self.log)
            .is_ok_and(|m| m.len().saturating_add(line.len() as u64) > LOG_LIMIT)
        {
            move_replace(&self.log, &self.log.with_file_name("host.log.1"))
                .map_err(|err| at(&self.log, err))?;
        }
        let mut file = OpenOptions::new()
            .create(true)
            .append(true)
            .open(&self.log)
            .map_err(|err| at(&self.log, err))?;
        file.write_all(line.as_bytes())
            .map_err(|err| at(&self.log, err))
    }

    pub fn save(&self, geometry: &Saved) -> Result<(), String> {
        let temporary = self.window.with_extension("json.tmp");
        let write = |file: &mut File| {
            serde_json::to_writer_pretty(&mut *file, geometry)?;
            file.write_all(b"\n")?;
            file.sync_all()
        };
        let mut file = File::create(&temporary).map_err(|err| at(&temporary, err))?;
        write(&mut file).map_err(|err| at(&temporary, err))?;
        drop(file);
        move_replace(&temporary, &self.window).map_err(|err| at(&self.window, err))
    }
}

fn probe_path(profile: &Path, attempt: u32) -> PathBuf {
    profile.join(format!(
        ".dfshell-write-test-{}-{attempt}",
        std::process::id()
    ))
}

fn probe_profile(profile: &Path) -> Result<(), String> {
    for attempt in 0..128 {
        let path = probe_path(profile, attempt);
        match OpenOptions::new()
            .write(true)
            .create_new(true)
            .share_mode(0)
            .custom_flags(FILE_FLAG_DELETE_ON_CLOSE.0)
            .open(&path)
        {
            // The kernel removes only the newly created file when the handle closes.
            Ok(probe) => {
                drop(probe);
                return Ok(());
            }
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(at(&path, error)),
        }
    }
    Err(at(profile, "could not reserve a profile write test file"))
}

fn at(path: &Path, error: impl std::fmt::Display) -> String {
    format!("{}: {error}", path.display())
}

fn move_replace(from: &Path, to: &Path) -> io::Result<()> {
    let parent = fs::canonicalize(from.parent().expect("storage parent"))?;
    let from = parent.join(from.file_name().expect("storage file"));
    let to = parent.join(to.file_name().expect("storage file"));
    let from: Vec<_> = from.as_os_str().encode_wide().chain(Some(0)).collect();
    let to: Vec<_> = to.as_os_str().encode_wide().chain(Some(0)).collect();
    unsafe {
        MoveFileExW(
            PCWSTR(from.as_ptr()),
            PCWSTR(to.as_ptr()),
            MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH,
        )
        .map_err(io::Error::other)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::process::Command;

    fn storage_fixture() -> Storage {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let root = PathBuf::from(format!(
            ".scratch/2026-12-14-001-r1/storage-{}-{stamp}",
            std::process::id()
        ));
        let storage = Storage {
            profile: root.join("profile"),
            log: root.join("logs/host.log"),
            window: root.join("window.json"),
        };
        fs::create_dir_all(&storage.profile).unwrap();
        storage
    }

    #[test]
    fn storage_preserves_abandoned_probes_and_skips_name_collisions() {
        let storage = storage_fixture();
        let legacy = storage.profile.join(".dfshell-write-test");
        let collision = probe_path(&storage.profile, 0);
        fs::write(&legacy, b"legacy contents").unwrap();
        fs::write(&collision, b"existing contents").unwrap();

        assert!(storage.prepare().unwrap().is_none());
        assert_eq!(fs::read(legacy).unwrap(), b"legacy contents");
        assert_eq!(fs::read(collision).unwrap(), b"existing contents");
        assert_eq!(fs::read_dir(&storage.profile).unwrap().count(), 2);
        assert!(storage.log.is_file());
    }

    #[test]
    fn storage_reports_profile_path_when_windows_denies_file_creation() {
        let storage = storage_fixture();
        let acl = |operation, rule| {
            Command::new("icacls.exe")
                .arg(&storage.profile)
                .args([operation, rule])
                .output()
                .unwrap()
        };
        let deny = acl("/deny", "*S-1-1-0:(WD)");
        assert!(deny.status.success(), "could not set fixture ACL: {deny:?}");
        let denied = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(storage.profile.join("permission-control"));
        let prepared = storage.prepare();
        let restore = acl("/remove:d", "*S-1-1-0");
        assert!(
            restore.status.success(),
            "could not restore fixture ACL: {restore:?}"
        );

        assert_eq!(denied.unwrap_err().kind(), io::ErrorKind::PermissionDenied);
        assert!(
            prepared
                .unwrap_err()
                .contains(&probe_path(&storage.profile, 0).display().to_string())
        );
        assert_eq!(fs::read_dir(&storage.profile).unwrap().count(), 0);
        assert!(!storage.log.exists());
    }
}
