mod process;

use crate::manifest::Backend;
use process::Child;
use std::{
    io::{self, Read, Write},
    net::{Ipv4Addr, SocketAddr, TcpListener, TcpStream},
    sync::atomic::{AtomicBool, Ordering},
    thread,
    time::{Duration, Instant},
};

const INTERVAL: Duration = Duration::from_millis(200);
const IO_SLICE: Duration = Duration::from_millis(50);

#[derive(Debug)]
pub enum Event {
    Ready,
    NavigationVerified,
    Failed(String),
}

/// Run on a worker thread. Closing the host sets cancellation after releasing the view.
pub fn run(config: &Backend, port: u16, cancelled: &AtomicBool, emit: impl Fn(Event)) {
    run_with_navigation_check(config, port, cancelled, None, emit);
}

pub(crate) fn run_with_navigation_check(
    config: &Backend,
    port: u16,
    cancelled: &AtomicBool,
    navigation_requested: Option<&AtomicBool>,
    emit: impl Fn(Event),
) {
    if let Err(error) = supervise(config, port, cancelled, navigation_requested, &emit)
        && !cancelled.load(Ordering::Acquire)
    {
        emit(Event::Failed(error));
    }
}

fn supervise(
    config: &Backend,
    port: u16,
    cancelled: &AtomicBool,
    navigation_requested: Option<&AtomicBool>,
    emit: &impl Fn(Event),
) -> Result<(), String> {
    let address = SocketAddr::from((Ipv4Addr::LOCALHOST, port));
    let managed = config
        .launch
        .as_ref()
        .map(|launch| {
            if cancelled.load(Ordering::Acquire) {
                return Ok(None);
            }
            if process::listener_exists(port).map_err(|e| format!("Inspect port {port}: {e}"))? {
                return Err(format!(
                    "Managed backend port {port} is unavailable: already listening"
                ));
            }
            let reservation = TcpListener::bind(address)
                .map_err(|e| format!("Managed backend port {port} is unavailable: {e}"))?;
            drop(reservation);
            Child::launch(launch)
                .map(Some)
                .map_err(|e| format!("Start managed backend {}: {e}", launch.program.display()))
        })
        .transpose()?
        .flatten();

    let timeout = Duration::from_millis(config.timeout_ms);
    let deadline = Instant::now() + timeout;
    let keep_waiting = || {
        if cancelled.load(Ordering::Acquire) {
            return Ok(false);
        }
        if let Some(child) = &managed {
            child.check_exit()?;
        }
        Ok(true)
    };
    loop {
        if cancelled.load(Ordering::Acquire) {
            return Ok(());
        }
        let now = Instant::now();
        if now >= deadline {
            return Err(format!(
                "Backend on port {port} did not return HTTP 2xx within {} ms.",
                config.timeout_ms
            ));
        }
        if ready(address, &config.ready_path, deadline, &keep_waiting)? {
            if let Some(child) = &managed {
                child.check_exit()?;
                if !child.owns_listener(port)? {
                    return Err(format!(
                        "The listener on port {port} is outside the managed backend job."
                    ));
                }
            }
            if cancelled.load(Ordering::Acquire) {
                return Ok(());
            }
            emit(Event::Ready);
            break;
        }
        if cancelled.load(Ordering::Acquire) {
            return Ok(());
        }
        thread::sleep(
            (now + INTERVAL)
                .min(deadline)
                .saturating_duration_since(Instant::now()),
        );
    }

    if let Some(child) = &managed {
        while !cancelled.load(Ordering::Acquire) {
            child.check_exit()?;
            if navigation_requested.is_some_and(|requested| requested.swap(false, Ordering::AcqRel))
            {
                if !child.owns_listener(port)? {
                    return Err(format!(
                        "Managed backend no longer owns the listener on port {port}."
                    ));
                }
                if !cancelled.load(Ordering::Acquire) {
                    emit(Event::NavigationVerified);
                }
            }
            thread::sleep(INTERVAL);
        }
    }
    Ok(())
}

fn ready(
    address: SocketAddr,
    target: &str,
    deadline: Instant,
    keep_waiting: &impl Fn() -> Result<bool, String>,
) -> Result<bool, String> {
    let connect_timeout = io_time_left(deadline);
    if !keep_waiting()? || connect_timeout.is_zero() {
        return Ok(false);
    }
    let Ok(mut stream) = TcpStream::connect_timeout(&address, connect_timeout) else {
        return Ok(false);
    };
    let request = format!("GET {target} HTTP/1.1\r\nHost: {address}\r\nConnection: close\r\n\r\n");
    let mut outstanding = request.as_bytes();
    while !outstanding.is_empty() {
        match wait_for_io(deadline, keep_waiting, |timeout| {
            stream.set_write_timeout(Some(timeout))?;
            stream.write(outstanding)
        })? {
            Some(sent) if sent > 0 => outstanding = &outstanding[sent..],
            _ => return Ok(false),
        }
    }
    let mut line = Vec::with_capacity(128);
    let mut chunk = [0; 128];
    while line.len() < 8192 {
        match wait_for_io(deadline, keep_waiting, |timeout| {
            stream.set_read_timeout(Some(timeout))?;
            stream.read(&mut chunk)
        })? {
            Some(count) if count > 0 => line.extend_from_slice(&chunk[..count]),
            _ => return Ok(false),
        }
        if let Some(end) = line.windows(2).position(|bytes| bytes == b"\r\n") {
            let mut fields = line[..end].split(|byte| *byte == b' ');
            let version = fields.next().unwrap_or_default();
            let status = fields.next().unwrap_or_default();
            return Ok(Instant::now() < deadline
                && matches!(version, b"HTTP/1.0" | b"HTTP/1.1")
                && status.len() == 3
                && status[0] == b'2'
                && status.iter().all(u8::is_ascii_digit));
        }
    }
    Ok(false)
}

fn io_time_left(deadline: Instant) -> Duration {
    deadline
        .saturating_duration_since(Instant::now())
        .min(IO_SLICE)
}

fn wait_for_io<T>(
    deadline: Instant,
    keep_waiting: &impl Fn() -> Result<bool, String>,
    mut operation: impl FnMut(Duration) -> io::Result<T>,
) -> Result<Option<T>, String> {
    loop {
        if !keep_waiting()? {
            return Ok(None);
        }
        let timeout = io_time_left(deadline);
        if timeout.is_zero() {
            return Ok(None);
        }
        // A slice expiring lets us check shutdown without abandoning the in-flight request.
        match operation(timeout) {
            Ok(value) => return Ok(Some(value)),
            Err(error)
                if matches!(
                    error.kind(),
                    io::ErrorKind::TimedOut
                        | io::ErrorKind::WouldBlock
                        | io::ErrorKind::Interrupted
                ) => {}
            Err(_) => return Ok(None),
        }
    }
}
pub(crate) use process::command_line;
