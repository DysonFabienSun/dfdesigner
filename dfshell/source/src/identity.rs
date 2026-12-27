use crate::{backend::command_line, manifest::Manifest};
use std::{
    mem::{ManuallyDrop, size_of},
    os::windows::ffi::OsStrExt,
    time::{Duration, Instant},
};
use windows::{
    Win32::{
        Foundation::HWND,
        Foundation::{
            CloseHandle, HANDLE, HLOCAL, LocalFree, WAIT_ABANDONED, WAIT_OBJECT_0, WAIT_TIMEOUT,
        },
        Security::{
            Authorization::ConvertSidToStringSidW, GetTokenInformation, TOKEN_QUERY, TOKEN_USER,
            TokenUser,
        },
        Storage::EnhancedStorage::{
            PKEY_AppUserModel_ID, PKEY_AppUserModel_RelaunchCommand,
            PKEY_AppUserModel_RelaunchDisplayNameResource, PKEY_AppUserModel_RelaunchIconResource,
        },
        System::{
            Com::StructuredStorage::{
                PROPVARIANT, PROPVARIANT_0, PROPVARIANT_0_0, PROPVARIANT_0_0_0,
            },
            Threading::*,
            Variant::VT_LPWSTR,
        },
        UI::{
            Shell::PropertiesSystem::{IPropertyStore, SHGetPropertyStoreForWindow},
            WindowsAndMessaging::*,
        },
    },
    core::{Error, HSTRING, PCWSTR, PWSTR},
};

struct Handle(HANDLE);

impl Drop for Handle {
    fn drop(&mut self) {
        unsafe {
            let _ = CloseHandle(self.0);
        }
    }
}

struct MutexGuard(Handle);

impl Drop for MutexGuard {
    fn drop(&mut self) {
        unsafe {
            let _ = ReleaseMutex(self.0.0);
        }
    }
}

pub enum Instance {
    Primary(Primary),
    Activated,
}

pub struct Primary {
    _lock: MutexGuard,
    request: Handle,
    ack: Handle,
}

impl Primary {
    pub fn activate_if_requested(&self, hwnd: HWND) {
        unsafe {
            if WaitForSingleObject(self.request.0, 0) != WAIT_OBJECT_0 {
                return;
            }
            if IsIconic(hwnd).as_bool() {
                let _ = ShowWindow(hwnd, SW_RESTORE);
            }
            if !SetForegroundWindow(hwnd).as_bool() {
                let _ = FlashWindowEx(&FLASHWINFO {
                    cbSize: size_of::<FLASHWINFO>() as u32,
                    hwnd,
                    dwFlags: FLASHW_TRAY,
                    uCount: 3,
                    dwTimeout: 0,
                });
            }
            let _ = SetEvent(self.ack.0);
        }
    }
}

pub fn acquire(id: &str) -> Result<Instance, String> {
    let start = Instant::now();
    let scope = format!(
        r"Local\DFShell.{}.{}",
        user_sid().map_err(|e| e.to_string())?,
        id
    );
    let name = |suffix| HSTRING::from(format!("{scope}.{suffix}"));
    let error = |e: Error| e.to_string();
    unsafe {
        let lock = Handle(CreateMutexW(None, false, &name("owner")).map_err(error)?);
        let request = Handle(CreateEventW(None, false, false, &name("activate")).map_err(error)?);
        let ack = Handle(CreateEventW(None, false, false, &name("ack")).map_err(error)?);
        match WaitForSingleObject(lock.0, 0) {
            WAIT_OBJECT_0 | WAIT_ABANDONED => {
                return Ok(Instance::Primary(Primary {
                    _lock: MutexGuard(lock),
                    request,
                    ack,
                }));
            }
            WAIT_TIMEOUT => {}
            _ => return Err(Error::from_thread().to_string()),
        }
        let callers = Handle(CreateMutexW(None, false, &name("callers")).map_err(error)?);
        let remaining = || {
            Duration::from_secs(5)
                .saturating_sub(start.elapsed())
                .as_millis() as u32
        };
        let timeout = || {
            format!("The existing {id} window did not acknowledge activation within five seconds.")
        };
        let _caller = match WaitForSingleObject(callers.0, remaining()) {
            WAIT_OBJECT_0 | WAIT_ABANDONED => MutexGuard(callers),
            WAIT_TIMEOUT => return Err(timeout()),
            _ => return Err(Error::from_thread().to_string()),
        };
        // The original host could have exited while this caller waited its turn.
        if matches!(
            WaitForSingleObject(lock.0, 0),
            WAIT_OBJECT_0 | WAIT_ABANDONED
        ) {
            let _ = ResetEvent(request.0);
            let _ = ResetEvent(ack.0);
            return Ok(Instance::Primary(Primary {
                _lock: MutexGuard(lock),
                request,
                ack,
            }));
        }
        ResetEvent(ack.0).map_err(error)?;
        SetEvent(request.0).map_err(error)?;
        let ready = WaitForMultipleObjects(&[ack.0, lock.0], false, remaining());
        if ready == WAIT_OBJECT_0 {
            Ok(Instance::Activated)
        } else if ready.0 == WAIT_OBJECT_0.0 + 1 || ready.0 == WAIT_ABANDONED.0 + 1 {
            let _ = ResetEvent(request.0);
            let _ = ResetEvent(ack.0);
            Ok(Instance::Primary(Primary {
                _lock: MutexGuard(lock),
                request,
                ack,
            }))
        } else if ready == WAIT_TIMEOUT {
            Err(timeout())
        } else {
            Err(Error::from_thread().to_string())
        }
    }
}

fn user_sid() -> windows::core::Result<String> {
    unsafe {
        let mut token = HANDLE::default();
        OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token)?;
        let token = Handle(token);
        let mut size = 0;
        let _ = GetTokenInformation(token.0, TokenUser, None, 0, &mut size);
        let mut buffer = vec![0usize; (size as usize).div_ceil(size_of::<usize>())];
        GetTokenInformation(
            token.0,
            TokenUser,
            Some(buffer.as_mut_ptr().cast()),
            size,
            &mut size,
        )?;
        let user = &*buffer.as_ptr().cast::<TOKEN_USER>();
        let mut sid = PWSTR::null();
        ConvertSidToStringSidW(user.User.Sid, &mut sid)?;
        let value = sid.to_string();
        let _ = LocalFree(Some(HLOCAL(sid.as_ptr().cast())));
        Ok(value?)
    }
}

pub struct Icons(Vec<HICON>);

impl Drop for Icons {
    fn drop(&mut self) {
        for icon in &self.0 {
            unsafe {
                let _ = DestroyIcon(*icon);
            }
        }
    }
}

pub fn set_window_identity(hwnd: HWND, manifest: &Manifest) -> Result<(Icons, bool), String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let mut command = command_line([exe.as_os_str(), manifest.path.as_os_str()]);
    let mut icons = Icons(Vec::new());
    let relaunch_limited;
    unsafe {
        let store: IPropertyStore = SHGetPropertyStoreForWindow(hwnd).map_err(|e| e.to_string())?;
        let set = |key, value: &mut [u16]| {
            let property = ManuallyDrop::new(PROPVARIANT {
                Anonymous: PROPVARIANT_0 {
                    Anonymous: ManuallyDrop::new(PROPVARIANT_0_0 {
                        vt: VT_LPWSTR,
                        Anonymous: PROPVARIANT_0_0_0 {
                            pwszVal: PWSTR(value.as_mut_ptr()),
                        },
                        ..Default::default()
                    }),
                },
            });
            store.SetValue(key, &*property)
        };
        let mut title: Vec<_> = manifest.title.encode_utf16().chain(Some(0)).collect();
        relaunch_limited = match set(&PKEY_AppUserModel_RelaunchCommand, &mut command) {
            Ok(()) => false,
            Err(error)
                if error.code()
                    == windows::Win32::Foundation::ERROR_INSUFFICIENT_BUFFER.to_hresult() =>
            {
                true
            }
            Err(error) => return Err(format!("Set taskbar relaunch command: {error}")),
        };
        if !relaunch_limited {
            set(&PKEY_AppUserModel_RelaunchDisplayNameResource, &mut title)
                .map_err(|error| format!("Relaunch display name: {error}"))?;
            if let Some(path) = &manifest.icon {
                let mut resource: Vec<_> = path
                    .as_os_str()
                    .encode_wide()
                    .chain(",0".encode_utf16())
                    .chain(Some(0))
                    .collect();
                set(&PKEY_AppUserModel_RelaunchIconResource, &mut resource)
                    .map_err(|error| format!("Relaunch icon: {error}"))?;
            }
        }
        let mut id: Vec<_> = manifest.id.encode_utf16().chain(Some(0)).collect();
        set(&PKEY_AppUserModel_ID, &mut id).map_err(|error| format!("AppUserModelID: {error}"))?;
        for (kind, x, y) in [
            (ICON_BIG, SM_CXICON, SM_CYICON),
            (ICON_SMALL, SM_CXSMICON, SM_CYSMICON),
        ] {
            let icon = if let Some(path) = &manifest.icon {
                let path_wide: Vec<_> = path.as_os_str().encode_wide().chain(Some(0)).collect();
                let icon = HICON(
                    LoadImageW(
                        None,
                        PCWSTR(path_wide.as_ptr()),
                        IMAGE_ICON,
                        GetSystemMetrics(x),
                        GetSystemMetrics(y),
                        LR_LOADFROMFILE,
                    )
                    .map_err(|e| format!("Load icon {}: {e}", path.display()))?
                    .0,
                );
                icons.0.push(icon);
                icon
            } else {
                LoadIconW(None, IDI_APPLICATION).map_err(|e| e.to_string())?
            };
            SendMessageW(
                hwnd,
                WM_SETICON,
                Some(windows::Win32::Foundation::WPARAM(kind as usize)),
                Some(windows::Win32::Foundation::LPARAM(icon.0 as isize)),
            );
        }
    }
    Ok((icons, relaunch_limited))
}
pub fn clear_window_identity(hwnd: HWND) {
    unsafe {
        if let Ok(store) = SHGetPropertyStoreForWindow::<IPropertyStore>(hwnd) {
            let empty = PROPVARIANT::default();
            for key in [
                PKEY_AppUserModel_ID,
                PKEY_AppUserModel_RelaunchCommand,
                PKEY_AppUserModel_RelaunchDisplayNameResource,
                PKEY_AppUserModel_RelaunchIconResource,
            ] {
                let _ = store.SetValue(&key, &empty);
            }
        }
    }
}
