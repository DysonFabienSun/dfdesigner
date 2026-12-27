use crate::manifest::Window;
use serde::{Deserialize, Serialize};
use std::mem::size_of;
use windows::{
    Win32::{
        Foundation::{HWND, LPARAM, RECT},
        Graphics::Gdi::{EnumDisplayMonitors, GetMonitorInfoW, HDC, HMONITOR, MONITORINFOEXW},
        UI::{
            HiDpi::{GetDpiForMonitor, MDT_EFFECTIVE_DPI},
            WindowsAndMessaging::*,
        },
    },
    core::BOOL,
};

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Saved {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub monitor: String,
    pub maximized: bool,
}

#[derive(Clone)]
pub struct Monitor {
    pub name: String,
    pub screen: RECT,
    pub work: RECT,
    pub dpi: u32,
    pub primary: bool,
}

pub fn monitors() -> Vec<Monitor> {
    unsafe extern "system" fn collect(
        handle: HMONITOR,
        _: HDC,
        _: *mut RECT,
        param: LPARAM,
    ) -> BOOL {
        unsafe {
            let monitors = &mut *(param.0 as *mut Vec<Monitor>);
            let mut info = MONITORINFOEXW::default();
            info.monitorInfo.cbSize = size_of::<MONITORINFOEXW>() as u32;
            if GetMonitorInfoW(handle, &mut info.monitorInfo).as_bool() {
                let mut dpi = 96;
                let mut vertical = 96;
                let _ = GetDpiForMonitor(handle, MDT_EFFECTIVE_DPI, &mut dpi, &mut vertical);
                let end = info
                    .szDevice
                    .iter()
                    .position(|&v| v == 0)
                    .unwrap_or(info.szDevice.len());
                monitors.push(Monitor {
                    name: String::from_utf16_lossy(&info.szDevice[..end]),
                    screen: info.monitorInfo.rcMonitor,
                    work: info.monitorInfo.rcWork,
                    dpi: dpi.max(96),
                    primary: info.monitorInfo.dwFlags & MONITORINFOF_PRIMARY != 0,
                });
            }
        }
        true.into()
    }
    let mut monitors = Vec::new();
    unsafe {
        let _ = EnumDisplayMonitors(
            None,
            None,
            Some(collect),
            LPARAM(std::ptr::from_mut(&mut monitors) as isize),
        );
    }
    monitors
}

fn scale(value: i64, to: u32, from: u32) -> i32 {
    let numerator = value * i64::from(to);
    let half = i64::from(from / 2) * numerator.signum();
    ((numerator + half) / i64::from(from)).clamp(i64::from(i32::MIN), i64::from(i32::MAX)) as i32
}

pub fn restored(
    window: &Window,
    saved: Option<&Saved>,
    monitors: &[Monitor],
) -> Option<(RECT, bool)> {
    let saved = saved.filter(|s| s.width >= 360 && s.height >= 240);
    let matching = saved.and_then(|saved| {
        monitors
            .iter()
            .find(|monitor| monitor.name == saved.monitor)
    });
    let monitor = matching
        .or_else(|| monitors.iter().find(|m| m.primary))
        .or_else(|| monitors.first())?;
    let work = monitor.work;
    let dimensions = saved.map_or((window.width, window.height), |s| (s.width, s.height));
    let width =
        scale(i64::from(dimensions.0.max(360)), monitor.dpi, 96).min(work.right - work.left);
    let height =
        scale(i64::from(dimensions.1.max(240)), monitor.dpi, 96).min(work.bottom - work.top);
    let max_x = work.right - width;
    let max_y = work.bottom - height;
    let x = saved
        .filter(|_| matching.is_some())
        .map_or((work.left + max_x) / 2, |s| {
            work.left
                .saturating_add(scale(i64::from(s.x), monitor.dpi, 96))
                .clamp(work.left, max_x)
        });
    let y = saved
        .filter(|_| matching.is_some())
        .map_or((work.top + max_y) / 2, |s| {
            work.top
                .saturating_add(scale(i64::from(s.y), monitor.dpi, 96))
                .clamp(work.top, max_y)
        });
    Some((
        RECT {
            left: x,
            top: y,
            right: x + width,
            bottom: y + height,
        },
        saved.is_some_and(|s| s.maximized),
    ))
}

pub fn apply(hwnd: HWND, window: &Window, saved: Option<&Saved>) {
    if let Some((bounds, maximized)) = restored(window, saved, &monitors()) {
        unsafe {
            let _ = SetWindowPos(
                hwnd,
                None,
                bounds.left,
                bounds.top,
                bounds.right - bounds.left,
                bounds.bottom - bounds.top,
                SWP_NOZORDER | SWP_NOACTIVATE,
            );
            if maximized {
                let _ = ShowWindow(hwnd, SW_MAXIMIZE);
            }
        }
    }
}

/// The placement rectangle uses workspace rather than screen coordinates for an overlapped window.
pub fn capture(hwnd: HWND) -> Option<Saved> {
    let mut placement = WINDOWPLACEMENT {
        length: size_of::<WINDOWPLACEMENT>() as u32,
        ..Default::default()
    };
    unsafe { GetWindowPlacement(hwnd, &mut placement).ok()? };
    let rect = placement.rcNormalPosition;
    let displays = monitors();
    let monitor = displays.iter().max_by_key(|m| {
        let width = (rect.right.min(m.screen.right) - rect.left.max(m.screen.left)).max(0);
        let height = (rect.bottom.min(m.screen.bottom) - rect.top.max(m.screen.top)).max(0);
        i64::from(width) * i64::from(height)
    })?;
    let dips = |value| scale(i64::from(value), 96, monitor.dpi);
    Some(Saved {
        x: dips(rect.left - monitor.screen.left),
        y: dips(rect.top - monitor.screen.top),
        width: dips(rect.right - rect.left).try_into().ok()?,
        height: dips(rect.bottom - rect.top).try_into().ok()?,
        monitor: monitor.name.clone(),
        maximized: placement.showCmd == SW_SHOWMAXIMIZED.0 as u32
            || placement.flags.contains(WPF_RESTORETOMAXIMIZED),
    })
}
