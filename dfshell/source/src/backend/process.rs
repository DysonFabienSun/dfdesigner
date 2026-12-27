use crate::manifest::Launch;
use std::{
    ffi::OsStr,
    mem::{size_of, size_of_val},
    os::windows::ffi::OsStrExt,
    thread,
    time::{Duration, Instant},
};
use windows::{
    Win32::{
        Foundation::{
            CloseHandle, ERROR_INSUFFICIENT_BUFFER, HANDLE, HANDLE_FLAG_INHERIT,
            SetHandleInformation, WAIT_OBJECT_0, WAIT_TIMEOUT,
        },
        NetworkManagement::IpHelper::{
            GetExtendedTcpTable, MIB_TCPROW_OWNER_PID, TCP_TABLE_OWNER_PID_LISTENER,
        },
        Networking::WinSock::AF_INET,
        Security::SECURITY_ATTRIBUTES,
        Storage::FileSystem::{
            CreateFileW, FILE_ATTRIBUTE_NORMAL, FILE_SHARE_READ, FILE_SHARE_WRITE, OPEN_EXISTING,
        },
        System::{JobObjects::*, Pipes::CreatePipe, Threading::*},
    },
    core::{BOOL, Error, PCWSTR, PWSTR, w},
};

struct Handle(HANDLE);

impl Drop for Handle {
    fn drop(&mut self) {
        unsafe {
            let _ = CloseHandle(self.0);
        }
    }
}

struct Inheritance {
    list: LPPROC_THREAD_ATTRIBUTE_LIST,
    _storage: Vec<usize>,
}

impl Inheritance {
    fn new(handles: &[HANDLE]) -> windows::core::Result<Self> {
        let mut size = 0;
        unsafe {
            let _ = InitializeProcThreadAttributeList(None, 1, None, &mut size);
            let mut storage = vec![0usize; size.div_ceil(size_of::<usize>())];
            let list = LPPROC_THREAD_ATTRIBUTE_LIST(storage.as_mut_ptr().cast());
            InitializeProcThreadAttributeList(Some(list), 1, None, &mut size)?;
            let result = Self {
                list,
                _storage: storage,
            };
            UpdateProcThreadAttribute(
                list,
                0,
                PROC_THREAD_ATTRIBUTE_HANDLE_LIST as usize,
                Some(handles.as_ptr().cast()),
                size_of_val(handles),
                None,
                None,
            )?;
            Ok(result)
        }
    }
}

impl Drop for Inheritance {
    fn drop(&mut self) {
        unsafe { DeleteProcThreadAttributeList(self.list) }
    }
}

pub struct Child {
    process: Handle,
    job: Handle,
    stdin_write: Option<Handle>,
}

impl Child {
    pub fn launch(launch: &Launch) -> windows::core::Result<Self> {
        let program = wide(&launch.program);
        let cwd = wide(&launch.cwd);
        let mut command = command_line(
            std::iter::once(launch.program.as_os_str()).chain(launch.args.iter().map(OsStr::new)),
        );
        unsafe {
            let job = Handle(CreateJobObjectW(None, PCWSTR::null())?);
            let mut limits = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
            limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            SetInformationJobObject(
                job.0,
                JobObjectExtendedLimitInformation,
                std::ptr::from_ref(&limits).cast(),
                size_of_val(&limits) as u32,
            )?;

            let inheritable = SECURITY_ATTRIBUTES {
                nLength: size_of::<SECURITY_ATTRIBUTES>() as u32,
                bInheritHandle: true.into(),
                ..Default::default()
            };
            let mut read = HANDLE::default();
            let mut write = HANDLE::default();
            CreatePipe(&mut read, &mut write, Some(&inheritable), 0)?;
            let read = Handle(read);
            let write = Handle(write);
            SetHandleInformation(write.0, HANDLE_FLAG_INHERIT.0, Default::default())?;
            let output = Handle(CreateFileW(
                w!("NUL"),
                0x40000000,
                FILE_SHARE_READ | FILE_SHARE_WRITE,
                Some(&inheritable),
                OPEN_EXISTING,
                FILE_ATTRIBUTE_NORMAL,
                None,
            )?);
            let handles = [read.0, output.0];
            let attributes = Inheritance::new(&handles)?;
            let startup = STARTUPINFOEXW {
                StartupInfo: STARTUPINFOW {
                    cb: size_of::<STARTUPINFOEXW>() as u32,
                    dwFlags: STARTF_USESTDHANDLES,
                    hStdInput: read.0,
                    hStdOutput: output.0,
                    hStdError: output.0,
                    ..Default::default()
                },
                lpAttributeList: attributes.list,
            };
            let mut info = PROCESS_INFORMATION::default();
            CreateProcessW(
                PCWSTR(program.as_ptr()),
                Some(PWSTR(command.as_mut_ptr())),
                None,
                None,
                true,
                CREATE_SUSPENDED | CREATE_NO_WINDOW | EXTENDED_STARTUPINFO_PRESENT,
                None,
                PCWSTR(cwd.as_ptr()),
                &startup.StartupInfo,
                &mut info,
            )?;
            let process = Handle(info.hProcess);
            let thread = Handle(info.hThread);
            let start = AssignProcessToJobObject(job.0, process.0).and_then(|()| {
                if ResumeThread(thread.0) == u32::MAX {
                    Err(Error::from_thread())
                } else {
                    Ok(())
                }
            });
            if let Err(error) = start {
                // The process is our own suspended child even if assignment failed.
                let _ = TerminateProcess(process.0, 4);
                WaitForSingleObject(process.0, 2000);
                return Err(error);
            }
            Ok(Self {
                process,
                job,
                stdin_write: Some(write),
            })
        }
    }

    pub fn check_exit(&self) -> Result<(), String> {
        unsafe {
            match WaitForSingleObject(self.process.0, 0) {
                WAIT_TIMEOUT => Ok(()),
                WAIT_OBJECT_0 => {
                    let mut code = 0;
                    let _ = GetExitCodeProcess(self.process.0, &mut code);
                    Err(format!(
                        "Managed backend exited unexpectedly with status {code}."
                    ))
                }
                _ => Err(format!("Monitor managed backend: {}", Error::from_thread())),
            }
        }
    }

    pub fn owns_listener(&self, port: u16) -> Result<bool, String> {
        let rows = listeners().map_err(|e| format!("Inspect port {port} ownership: {e}"))?;
        let mut listening = false;
        for row in rows {
            if !on_port(&row, port) {
                continue;
            }
            let owned = unsafe {
                OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, row.dwOwningPid)
                    .map(Handle)
                    .and_then(|process| {
                        let mut belongs = BOOL::default();
                        IsProcessInJob(process.0, Some(self.job.0), &mut belongs)?;
                        Ok(belongs.as_bool())
                    })
                    .unwrap_or(false)
            };
            if !owned {
                return Ok(false);
            }
            listening = true;
        }
        Ok(listening)
    }
}

impl Drop for Child {
    fn drop(&mut self) {
        drop(self.stdin_write.take());
        let deadline = Instant::now() + Duration::from_secs(2);
        while Instant::now() < deadline {
            let mut info = JOBOBJECT_BASIC_ACCOUNTING_INFORMATION::default();
            let result = unsafe {
                QueryInformationJobObject(
                    Some(self.job.0),
                    JobObjectBasicAccountingInformation,
                    std::ptr::from_mut(&mut info).cast(),
                    size_of_val(&info) as u32,
                    None,
                )
            };
            if result.is_err() || info.ActiveProcesses == 0 {
                break;
            }
            thread::sleep(Duration::from_millis(20));
        }
        // The job's last handle closes here, terminating only its remaining members.
    }
}

pub(super) fn listener_exists(port: u16) -> std::io::Result<bool> {
    Ok(listeners()?.iter().any(|row| on_port(row, port)))
}

fn on_port(row: &MIB_TCPROW_OWNER_PID, port: u16) -> bool {
    u16::from_be(row.dwLocalPort as u16) == port
        && matches!(row.dwLocalAddr.to_ne_bytes(), [127, 0, 0, 1] | [0, 0, 0, 0])
}

fn listeners() -> std::io::Result<Vec<MIB_TCPROW_OWNER_PID>> {
    let mut size = 0;
    for _ in 0..4 {
        let mut table = vec![0u32; (size as usize).div_ceil(size_of::<u32>())];
        let out = (!table.is_empty()).then(|| table.as_mut_ptr().cast());
        let result = unsafe {
            GetExtendedTcpTable(
                out,
                &mut size,
                false,
                AF_INET.0 as u32,
                TCP_TABLE_OWNER_PID_LISTENER,
                0,
            )
        };
        if result == 0 {
            let count = table[0] as usize;
            let rows = unsafe {
                std::slice::from_raw_parts(
                    table.as_ptr().add(1).cast::<MIB_TCPROW_OWNER_PID>(),
                    count,
                )
            };
            return Ok(rows.to_vec());
        }
        if result != ERROR_INSUFFICIENT_BUFFER.0 {
            return Err(std::io::Error::from_raw_os_error(result as i32));
        }
    }
    Err(std::io::Error::other(
        "TCP listener table changed repeatedly",
    ))
}

fn wide(path: &std::path::Path) -> Vec<u16> {
    path.as_os_str().encode_wide().chain(Some(0)).collect()
}

/// Quote according to the Windows CRT argv decoding rules.
pub(crate) fn command_line<'a>(args: impl IntoIterator<Item = &'a OsStr>) -> Vec<u16> {
    let mut line = Vec::new();
    for arg in args {
        if !line.is_empty() {
            line.push(b' ' as u16);
        }
        line.push(b'"' as u16);
        let mut slashes = 0;
        for unit in arg.encode_wide() {
            if unit == b'\\' as u16 {
                slashes += 1;
                continue;
            }
            if unit == b'"' as u16 {
                slashes = slashes * 2 + 1;
            }
            line.extend(std::iter::repeat_n(b'\\' as u16, slashes));
            slashes = 0;
            line.push(unit);
        }
        line.extend(std::iter::repeat_n(b'\\' as u16, slashes * 2));
        line.push(b'"' as u16);
    }
    line.push(0);
    line
}
