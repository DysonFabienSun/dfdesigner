use crate::{
    backend, chrome, geometry, identity,
    manifest::{Color, Manifest, Window},
    navigation, runtime_version,
    storage::Storage,
};
use std::{
    cell::{Cell, RefCell},
    os::windows::ffi::OsStrExt,
    path::Path,
    rc::Rc,
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
        mpsc,
    },
    thread,
};
use webview2_com::{
    CreateCoreWebView2ControllerCompletedHandler, CreateCoreWebView2EnvironmentCompletedHandler,
    Microsoft::Web::WebView2::Win32::*, NavigationCompletedEventHandler, ProcessFailedEventHandler,
};
use windows::{
    Win32::{
        Foundation::{COLORREF, HWND, LPARAM, LRESULT, POINT, RECT, WPARAM},
        Graphics::Gdi::{
            COLOR_WINDOW, COLOR_WINDOWTEXT, CreateSolidBrush, DeleteObject, FillRect,
            GetMonitorInfoW, GetSysColor, GetSysColorBrush, HBRUSH, HDC, MONITOR_DEFAULTTONEAREST,
            MONITORINFO, MonitorFromWindow, RDW_ALLCHILDREN, RDW_ERASE, RDW_INVALIDATE,
            RedrawWindow, SYS_COLOR_INDEX, ScreenToClient, SetBkColor, SetTextColor,
        },
        System::{
            Com::{COINIT_APARTMENTTHREADED, CoInitializeEx, CoUninitialize},
            LibraryLoader::GetModuleHandleW,
        },
        UI::{
            HiDpi::{
                DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2, GetDpiForWindow,
                GetSystemMetricsForDpi, SetProcessDpiAwarenessContext,
            },
            Input::KeyboardAndMouse::{TME_LEAVE, TME_NONCLIENT, TRACKMOUSEEVENT, TrackMouseEvent},
            WindowsAndMessaging::*,
        },
    },
    core::{HSTRING, Interface, PCWSTR, w},
};

const PREPARED: usize = 1;
const COMPLETE: u32 = WM_APP + 1;
const RETRY: u32 = WM_APP + 2;

#[derive(Debug)]
pub struct Failure {
    pub code: u8,
    pub message: String,
    pub show_dialog: bool,
}

impl Failure {
    fn runtime(message: impl Into<String>) -> Self {
        Self {
            code: 3,
            message: message.into(),
            show_dialog: true,
        }
    }

    fn backend(message: impl Into<String>) -> Self {
        Self {
            code: 4,
            message: message.into(),
            show_dialog: true,
        }
    }

    fn window(message: impl Into<String>) -> Self {
        Self {
            code: 5,
            message: message.into(),
            show_dialog: true,
        }
    }
}

pub fn show_error(message: &str) {
    unsafe {
        MessageBoxW(
            None,
            &HSTRING::from(message),
            w!("DFShell"),
            MB_OK | MB_ICONERROR,
        );
    }
}

struct Apartment;

impl Drop for Apartment {
    fn drop(&mut self) {
        unsafe { CoUninitialize() };
    }
}

enum WorkerEvent {
    StorageReady(
        Option<geometry::Saved>,
        Result<Option<chrome::CaptionDocument>, String>,
    ),
    BackendReady,
    Navigate,
    Failed(Failure),
}

struct ClientColors {
    background: Option<Color>,
    foreground: Option<Color>,
    brush: HBRUSH,
    contrast: Cell<bool>,
}

impl ClientColors {
    fn new(window: &Window) -> windows::core::Result<Self> {
        let brush = if let Some(color) = window.background_color {
            let brush = unsafe { CreateSolidBrush(COLORREF(color.0)) };
            if brush.is_invalid() {
                return Err(windows::core::Error::from_thread());
            }
            brush
        } else {
            HBRUSH::default()
        };
        Ok(Self {
            background: window.background_color,
            foreground: window.foreground_color,
            brush,
            contrast: Cell::new(chrome::contrast()),
        })
    }

    fn brush(&self) -> HBRUSH {
        if self.background.is_some() && !self.contrast.get() {
            self.brush
        } else {
            unsafe { GetSysColorBrush(COLOR_WINDOW) }
        }
    }

    fn color(&self, value: Option<Color>, system: SYS_COLOR_INDEX) -> u32 {
        value
            .filter(|_| !self.contrast.get())
            .map_or_else(|| unsafe { GetSysColor(system) }, |color| color.0)
    }

    fn web_background(&self) -> Option<COREWEBVIEW2_COLOR> {
        self.background
            .map(|_| web_color(self.color(self.background, COLOR_WINDOW)))
    }

    fn apply_web(&self, controller: &ICoreWebView2Controller) -> windows::core::Result<()> {
        if let Some(color) = self.web_background() {
            let controller = controller.cast::<ICoreWebView2Controller2>()?;
            unsafe { controller.SetDefaultBackgroundColor(color)? };
        }
        Ok(())
    }
}

impl Drop for ClientColors {
    fn drop(&mut self) {
        if !self.brush.is_invalid() {
            unsafe {
                let _ = DeleteObject(self.brush.into());
            }
        }
    }
}

fn web_color(bgr: u32) -> COREWEBVIEW2_COLOR {
    COREWEBVIEW2_COLOR {
        A: 255,
        R: bgr as u8,
        G: (bgr >> 8) as u8,
        B: (bgr >> 16) as u8,
    }
}

#[cfg(test)]
#[test]
fn web_background_uses_opaque_rgb_channels() {
    let color = web_color(0x130e0b);
    assert_eq!(
        (color.A, color.R, color.G, color.B),
        (255, 0x0b, 0x0e, 0x13)
    );
}

struct WindowState {
    primary: identity::Primary,
    storage: Storage,
    storage_ready: Cell<bool>,
    geometry: RefCell<Option<geometry::Saved>>,
    manifest: Manifest,
    colors: ClientColors,
    hwnd: Cell<HWND>,
    status: Cell<HWND>,
    closed: Cell<bool>,
    page_shown: Cell<bool>,
    retry_pending: Cell<bool>,
    retried_for_test: Cell<bool>,
    cancelled: Arc<AtomicBool>,
    navigation_requested: Arc<AtomicBool>,
    controller: RefCell<Option<ICoreWebView2Controller>>,
    caption: RefCell<Option<ICoreWebView2Controller>>,
    caption_document: RefCell<Option<chrome::CaptionDocument>>,
    caption_active: Cell<bool>,
    caption_failed: Cell<bool>,
    caption_regions: chrome::RegionState,
    caption_hover: Cell<bool>,
    failure: RefCell<Option<Failure>>,
    prepared: RefCell<mpsc::Receiver<WorkerEvent>>,
}

impl WindowState {
    fn fail(&self, failure: Failure) {
        if !self.closed.get() && self.failure.borrow().is_none() {
            self.failure.replace(Some(failure));
            unsafe {
                let _ = PostMessageW(Some(self.hwnd.get()), COMPLETE, WPARAM(0), LPARAM(0));
            }
        }
    }

    fn controller(&self) -> Option<ICoreWebView2Controller> {
        self.controller.borrow().clone()
    }

    fn resize(&self) {
        let mut rect = RECT::default();
        unsafe {
            if GetClientRect(self.hwnd.get(), &mut rect).is_err() {
                return;
            }
            if self.caption_active.get() {
                let dpi = GetDpiForWindow(self.hwnd.get()).max(96) as i32;
                let height = (chrome::CAPTION_HEIGHT * dpi / 96).min(rect.bottom);
                let caption = self.caption.borrow().clone();
                if let Some(caption) = caption {
                    let _ = caption.SetBounds(RECT {
                        bottom: height,
                        ..rect
                    });
                }
                rect.top = height;
            }
            if let Some(controller) = self.controller() {
                let _ = controller.SetBounds(rect);
            }
        }
    }

    fn refresh_caption_state(&self) {
        if self.caption_active.get() {
            let caption = self.caption.borrow().clone();
            if let Some(caption) = caption {
                chrome::update_state(
                    &caption,
                    unsafe { IsZoomed(self.hwnd.get()).as_bool() },
                    self.caption_hover.get(),
                );
            }
        }
    }

    fn caption_hit(&self, lparam: LPARAM) -> Option<LRESULT> {
        if !self.caption_active.get() {
            return None;
        }
        let hwnd = self.hwnd.get();
        let mut client = POINT {
            x: lparam.0 as i16 as i32,
            y: (lparam.0 >> 16) as i16 as i32,
        };
        unsafe {
            let mut bounds = RECT::default();
            if !ScreenToClient(hwnd, &mut client).as_bool()
                || GetClientRect(hwnd, &mut bounds).is_err()
                || client.x < 0
                || client.x >= bounds.right
                || client.y < 0
            {
                return None;
            }
            let dpi = f64::from(GetDpiForWindow(hwnd).max(96));
            let x = f64::from(client.x) * 96.0 / dpi;
            let y = f64::from(client.y) * 96.0 / dpi;
            if y >= f64::from(chrome::CAPTION_HEIGHT) {
                return None;
            }
            let hit = self.caption_regions.borrow().target(x, y);
            Some(LRESULT(hit as isize))
        }
    }

    fn set_caption(&self, active: bool) {
        let hwnd = self.hwnd.get();
        self.caption_active.set(active);
        unsafe {
            let caption = self.caption.borrow().clone();
            if let Some(caption) = caption {
                let _ = caption.SetIsVisible(active);
            }
            if !active {
                self.caption_failed.set(true);
                if let Some(caption) = self.caption.take() {
                    let _ = caption.Close();
                }
            }
            let style = GetWindowLongPtrW(hwnd, GWL_STYLE);
            let caption_bits = WS_CAPTION.0 as isize;
            let next = if active {
                style & !caption_bits
            } else {
                style | caption_bits
            };
            SetWindowLongPtrW(hwnd, GWL_STYLE, next);
            let _ = SetWindowPos(
                hwnd,
                None,
                0,
                0,
                0,
                0,
                SWP_FRAMECHANGED | SWP_NOZORDER | SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
        }
        self.resize();
        self.refresh_caption_state();
    }
}

pub fn run(manifest: Manifest) -> Result<(), Failure> {
    let primary = match identity::acquire(&manifest.id)
        .map_err(|e| Failure::window(format!("Activate application: {e}")))?
    {
        identity::Instance::Activated => return Ok(()),
        identity::Instance::Primary(primary) => primary,
    };
    let _ = unsafe { SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2) };
    let result = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok() };
    result.map_err(|e| Failure::window(format!("Initialize window thread: {e}")))?;
    let _apartment = Apartment;
    let (send, recv) = mpsc::channel();
    let storage = Storage::paths(&manifest);
    let colors = ClientColors::new(&manifest.window)
        .map_err(|error| Failure::window(format!("Create client background brush: {error}")))?;
    let state = Rc::new(WindowState {
        primary,
        storage: storage.clone(),
        storage_ready: Cell::new(false),
        geometry: RefCell::new(None),
        manifest,
        colors,
        hwnd: Cell::new(HWND::default()),
        status: Cell::new(HWND::default()),
        closed: Cell::new(false),
        page_shown: Cell::new(false),
        retry_pending: Cell::new(false),
        retried_for_test: Cell::new(false),
        cancelled: Arc::new(AtomicBool::new(false)),
        navigation_requested: Arc::new(AtomicBool::new(false)),
        controller: RefCell::new(None),
        caption: RefCell::new(None),
        caption_document: RefCell::new(None),
        caption_active: Cell::new(false),
        caption_failed: Cell::new(false),
        caption_regions: Rc::new(RefCell::new(chrome::HitRegions::default())),
        caption_hover: Cell::new(false),
        failure: RefCell::new(None),
        prepared: RefCell::new(recv),
    });
    let hwnd = create_window(&state).map_err(|e| Failure::window(format!("Create window: {e}")))?;
    let (icons, relaunch_limited) =
        identity::set_window_identity(hwnd, &state.manifest).map_err(|e| {
            unsafe {
                let _ = DestroyWindow(hwnd);
            }
            Failure::window(format!("Set window identity: {e}"))
        })?;
    chrome::apply_native(hwnd, &state.manifest.window);
    geometry::apply(hwnd, &state.manifest.window, None);
    let cancelled = Arc::clone(&state.cancelled);
    let navigation_requested = Arc::clone(&state.navigation_requested);
    let manifest = state.manifest.clone();
    let port = state.manifest.port;
    let worker = thread::spawn(move || {
        let result = runtime_version().map_err(|e| Failure::runtime(format!(
            "WebView2 runtime is unavailable ({e}). Install Microsoft Edge WebView2 Evergreen Runtime: https://developer.microsoft.com/microsoft-edge/webview2/"
        ))).and_then(|_| storage.prepare().map_err(|e| Failure::runtime(format!("Prepare storage: {e}"))));
        match result {
            Ok(saved) => {
                if relaunch_limited {
                    let _ = storage.log_event("Windows rejected the taskbar relaunch command length. Use shorter executable and manifest paths for taskbar relaunch.");
                }
                let _ = send.send(WorkerEvent::StorageReady(
                    saved,
                    chrome::CaptionDocument::load(&manifest),
                ));
                backend::run_with_navigation_check(
                    &manifest.backend,
                    port,
                    &cancelled,
                    Some(&navigation_requested),
                    |event| {
                        let result = match event {
                            backend::Event::Ready => {
                                let _ = storage.log_event("backend ready");
                                WorkerEvent::BackendReady
                            }
                            backend::Event::NavigationVerified => WorkerEvent::Navigate,
                            backend::Event::Failed(message) => {
                                WorkerEvent::Failed(Failure::backend(message))
                            }
                        };
                        let _ = send.send(result);
                    },
                );
            }
            Err(error) => {
                let _ = send.send(WorkerEvent::Failed(error));
            }
        }
    });

    let message_loop = unsafe {
        if SetTimer(Some(hwnd), PREPARED, 30, None) == 0 {
            Err(windows::core::Error::from_thread())
        } else {
            let _ = ShowWindow(hwnd, SW_SHOWNORMAL);
            pump()
        }
    };
    if !state.closed.get() {
        unsafe {
            let _ = DestroyWindow(hwnd);
        }
    }
    let _ = worker.join();
    message_loop.map_err(|e| Failure::window(format!("Window message loop: {e}")))?;
    drop(icons);
    let mut failure = state.failure.take();
    if state.storage_ready.get() {
        let storage = state.storage.clone();
        let geometry = state.geometry.take();
        let caption_failed = state.caption_failed.get();
        let stage = failure.as_ref().map_or("closed", |error| match error.code {
            3 => "runtime or storage failure",
            4 => "backend failure",
            _ => "window or navigation failure",
        });
        let log_path = storage.log.clone();
        let saved = thread::spawn(move || {
            if caption_failed {
                storage.log_event("HTML caption unavailable; native title bar used")?;
            }
            storage.log_event(stage)?;
            if let Some(geometry) = geometry {
                storage.save(&geometry)?;
            }
            Ok::<_, String>(())
        })
        .join()
        .unwrap_or_else(|_| Err("Storage worker stopped.".into()));
        if let Err(error) = saved
            && failure.is_none()
        {
            failure = Some(Failure::runtime(format!("Save window state: {error}")));
        }
        if let Some(failure) = failure.as_mut() {
            failure.message.push_str(&format!(
                "
Log: {}",
                log_path.display()
            ));
        }
    }
    failure.map_or(Ok(()), Err)
}

unsafe fn pump() -> windows::core::Result<()> {
    let mut message = MSG::default();
    loop {
        unsafe {
            match GetMessageW(&mut message, None, 0, 0).0 {
                -1 => return Err(windows::core::Error::from_thread()),
                0 => return Ok(()),
                _ => {
                    let _ = TranslateMessage(&message);
                    DispatchMessageW(&message);
                }
            }
        }
    }
}

fn create_window(state: &Rc<WindowState>) -> windows::core::Result<HWND> {
    unsafe {
        let instance = GetModuleHandleW(None)?.into();
        let class = w!("DFShell.Window");
        let window_class = WNDCLASSW {
            lpfnWndProc: Some(window_proc),
            hInstance: instance,
            hCursor: LoadCursorW(None, IDC_ARROW)?,
            hIcon: LoadIconW(None, IDI_APPLICATION)?,
            // The class owns no brush. The window erases using its current client palette.
            lpszClassName: class,
            ..Default::default()
        };
        if RegisterClassW(&window_class) == 0 {
            return Err(windows::core::Error::from_thread());
        }
        let hwnd = CreateWindowExW(
            WINDOW_EX_STYLE::default(),
            class,
            &HSTRING::from(&state.manifest.title),
            WS_OVERLAPPEDWINDOW | WS_CLIPCHILDREN,
            CW_USEDEFAULT,
            CW_USEDEFAULT,
            state.manifest.window.width.min(i32::MAX as u32) as i32,
            state.manifest.window.height.min(i32::MAX as u32) as i32,
            None,
            None,
            Some(instance),
            Some(std::ptr::from_ref(state).cast()),
        )?;
        let status = CreateWindowExW(
            WINDOW_EX_STYLE::default(),
            w!("STATIC"),
            w!("Starting… Close this window to cancel."),
            WS_CHILD | WS_VISIBLE,
            20,
            20,
            500,
            36,
            Some(hwnd),
            None,
            Some(instance),
            None,
        );
        match status {
            Ok(status) => state.status.set(status),
            Err(error) => {
                let _ = DestroyWindow(hwnd);
                return Err(error);
            }
        }
        Ok(hwnd)
    }
}

unsafe extern "system" fn window_proc(hwnd: HWND, message: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    unsafe {
        if message == WM_NCCREATE {
            let create = &*(lp.0 as *const CREATESTRUCTW);
            let state = &*create.lpCreateParams.cast::<Rc<WindowState>>();
            state.hwnd.set(hwnd);
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, std::ptr::from_ref(state) as isize);
        }
        let ptr = GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *const Rc<WindowState>;
        if let Some(state) = ptr.as_ref() {
            match message {
                WM_ERASEBKGND => {
                    let mut rect = RECT::default();
                    if GetClientRect(hwnd, &mut rect).is_ok() {
                        FillRect(HDC(wp.0 as *mut _), &rect, state.colors.brush());
                        return LRESULT(1);
                    }
                }
                WM_CTLCOLORSTATIC if lp.0 == state.status.get().0 as isize => {
                    let dc = HDC(wp.0 as *mut _);
                    SetBkColor(
                        dc,
                        COLORREF(state.colors.color(state.colors.background, COLOR_WINDOW)),
                    );
                    SetTextColor(
                        dc,
                        COLORREF(
                            state
                                .colors
                                .color(state.colors.foreground, COLOR_WINDOWTEXT),
                        ),
                    );
                    return LRESULT(state.colors.brush().0 as isize);
                }
                WM_SIZE => {
                    state.resize();
                    state.refresh_caption_state();
                }
                WM_NCHITTEST => {
                    if let Some(hit) = state.caption_hit(lp) {
                        return hit;
                    }
                }
                WM_NCMOUSEMOVE if state.caption_active.get() => {
                    let hover = wp.0 == HTMAXBUTTON as usize;
                    if hover != state.caption_hover.replace(hover) {
                        state.refresh_caption_state();
                        if hover {
                            let _ = TrackMouseEvent(&mut TRACKMOUSEEVENT {
                                cbSize: std::mem::size_of::<TRACKMOUSEEVENT>() as u32,
                                dwFlags: TME_LEAVE | TME_NONCLIENT,
                                hwndTrack: hwnd,
                                dwHoverTime: 0,
                            });
                        }
                    }
                }
                WM_NCMOUSELEAVE | WM_MOUSEMOVE if state.caption_hover.replace(false) => {
                    state.refresh_caption_state();
                }
                WM_DPICHANGED => {
                    let suggested = &*(lp.0 as *const RECT);
                    let _ = SetWindowPos(
                        hwnd,
                        None,
                        suggested.left,
                        suggested.top,
                        suggested.right - suggested.left,
                        suggested.bottom - suggested.top,
                        SWP_NOACTIVATE | SWP_NOZORDER,
                    );
                    state.resize();
                    return LRESULT(0);
                }
                // A window behind another app must not claim focus.
                chrome::FOCUS_VIEW if GetForegroundWindow() == hwnd => {
                    let controller = if wp.0 == 1 && state.caption_active.get() {
                        state.caption.borrow().clone()
                    } else {
                        state.controller()
                    };
                    if let Some(controller) = controller {
                        let _ = controller.MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON(lp.0 as i32));
                    }
                    return LRESULT(0);
                }
                // Give the page focus whenever the window comes to the front, since Windows leaves it
                // on this outer window. A window opened behind another app gets only WM_NCACTIVATE
                // when it is brought forward. Otherwise WM_SETFOCUS follows and takes focus back, so
                // both ask for the page.
                WM_NCACTIVATE | WM_SETFOCUS if message == WM_SETFOCUS || wp.0 != 0 => {
                    let _ = PostMessageW(
                        Some(hwnd),
                        chrome::FOCUS_VIEW,
                        WPARAM(0),
                        LPARAM(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC.0 as isize),
                    );
                }
                WM_MOVE => {
                    if let Some(controller) = state.controller() {
                        let _ = controller.NotifyParentWindowPositionChanged();
                    }
                }
                WM_TIMER if wp.0 == PREPARED => {
                    state.primary.activate_if_requested(hwnd);
                    loop {
                        let prepared = state.prepared.borrow().try_recv();
                        match prepared {
                            Ok(WorkerEvent::StorageReady(saved, caption)) => {
                                state.storage_ready.set(true);
                                match caption {
                                    Ok(document) => {
                                        state.caption_document.replace(document);
                                    }
                                    Err(error) => {
                                        eprintln!("Use native title bar: {error}");
                                        state.caption_failed.set(true);
                                    }
                                }
                                if saved.is_some() {
                                    geometry::apply(hwnd, &state.manifest.window, saved.as_ref());
                                }
                            }
                            Ok(WorkerEvent::BackendReady) => {
                                if let Err(error) = start_webview(state, &state.storage.profile) {
                                    state.fail(Failure::window(format!(
                                        "Create WebView2 environment: {error}"
                                    )));
                                }
                            }
                            Ok(WorkerEvent::Navigate) => navigate_app(state),
                            Ok(WorkerEvent::Failed(error)) => state.fail(error),
                            Err(_) => break,
                        }
                    }
                    return LRESULT(0);
                }
                chrome::CAPTION_READY => {
                    if !state.closed.get() && state.caption.borrow().is_some() {
                        state.set_caption(true);
                    }
                    return LRESULT(0);
                }
                chrome::CAPTION_FALLBACK => {
                    if !state.closed.get() {
                        state.set_caption(false);
                    }
                    return LRESULT(0);
                }
                WM_SETTINGCHANGE | WM_THEMECHANGED | WM_SYSCOLORCHANGE => {
                    state.colors.contrast.set(chrome::contrast());
                    chrome::apply_native(hwnd, &state.manifest.window);
                    let _ = RedrawWindow(
                        Some(hwnd),
                        None,
                        None,
                        RDW_INVALIDATE | RDW_ERASE | RDW_ALLCHILDREN,
                    );
                    if let Some(controller) = state.controller() {
                        let _ = state.colors.apply_web(&controller);
                        if let Ok(view) = controller.CoreWebView2() {
                            chrome::apply_web(&view, state.manifest.window.theme);
                        }
                    }
                }
                WM_GETMINMAXINFO => {
                    let info = &mut *(lp.0 as *mut MINMAXINFO);
                    let dpi = GetDpiForWindow(hwnd).max(96);
                    info.ptMinTrackSize.x = (360 * dpi / 96) as i32;
                    info.ptMinTrackSize.y = (240 * dpi / 96) as i32;
                    if state.caption_active.get() {
                        let monitor = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
                        let mut monitor_info = MONITORINFO {
                            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                            ..Default::default()
                        };
                        if GetMonitorInfoW(monitor, &mut monitor_info).as_bool() {
                            let work = monitor_info.rcWork;
                            let screen = monitor_info.rcMonitor;
                            let padding = GetSystemMetricsForDpi(SM_CXPADDEDBORDER, dpi);
                            let frame_x = GetSystemMetricsForDpi(SM_CXFRAME, dpi) + padding;
                            let frame_y = GetSystemMetricsForDpi(SM_CYFRAME, dpi) + padding;
                            info.ptMaxPosition = POINT {
                                x: work.left - screen.left - frame_x,
                                y: work.top - screen.top - frame_y,
                            };
                            info.ptMaxSize = POINT {
                                x: work.right - work.left + 2 * frame_x,
                                y: work.bottom - work.top + 2 * frame_y,
                            };
                        }
                    }
                    return LRESULT(0);
                }
                RETRY => {
                    let action = if cfg!(debug_assertions)
                        && std::env::var_os("DFSHELL_TEST_RETRY").is_some()
                    {
                        if state.retried_for_test.replace(true) {
                            IDCANCEL
                        } else {
                            IDRETRY
                        }
                    } else {
                        let message = format!(
                            "The attached server could not load the app page. Retry after checking that the server is running.\nLog: {}",
                            state.storage.log.display()
                        );
                        MessageBoxW(
                            Some(hwnd),
                            &HSTRING::from(message),
                            w!("DFShell"),
                            MB_RETRYCANCEL | MB_ICONERROR,
                        )
                    };
                    state.retry_pending.set(false);
                    if action == IDRETRY && !state.closed.get() {
                        if let Some(controller) = state.controller() {
                            let result = controller.CoreWebView2().and_then(|view| {
                                view.Navigate(&HSTRING::from(state.manifest.url.as_str()))
                            });
                            if let Err(error) = result {
                                state.fail(Failure::window(format!(
                                    "Retry app navigation: {error}"
                                )));
                            }
                        }
                    } else if !state.closed.get() {
                        let mut error = Failure::window("Could not load the attached app page.");
                        error.show_dialog = false;
                        state.failure.replace(Some(error));
                        let _ = DestroyWindow(hwnd);
                    }
                    return LRESULT(0);
                }
                COMPLETE => {
                    let _ = DestroyWindow(hwnd);
                    return LRESULT(0);
                }
                WM_CLOSE => {
                    let _ = DestroyWindow(hwnd);
                    return LRESULT(0);
                }
                WM_DESTROY => {
                    state.geometry.replace(geometry::capture(hwnd));
                    state.closed.set(true);
                    if let Some(caption) = state.caption.take() {
                        let _ = caption.Close();
                    }
                    if let Some(controller) = state.controller.take() {
                        let _ = controller.Close();
                    }
                    state.cancelled.store(true, Ordering::Release);
                    PostQuitMessage(0);
                }
                WM_NCDESTROY => {
                    identity::clear_window_identity(hwnd);
                    SetWindowLongPtrW(hwnd, GWLP_USERDATA, 0);
                }
                _ => {}
            }
        }
        DefWindowProcW(hwnd, message, wp, lp)
    }
}

fn start_webview(state: &Rc<WindowState>, profile: &Path) -> windows::core::Result<()> {
    let weak = Rc::downgrade(state);
    let profile: Vec<u16> = profile.as_os_str().encode_wide().chain(Some(0)).collect();
    unsafe {
        CreateCoreWebView2EnvironmentWithOptions(
            PCWSTR::null(),
            PCWSTR(profile.as_ptr()),
            None,
            &CreateCoreWebView2EnvironmentCompletedHandler::create(Box::new(
                move |result, environment| {
                    let Some(state) = weak.upgrade().filter(|state| !state.closed.get()) else {
                        return Ok(());
                    };
                    let result = result
                        .and_then(|_| environment.ok_or_else(windows::core::Error::empty))
                        .and_then(|environment| {
                            if let Some(document) = state.caption_document.take() {
                                let weak = Rc::downgrade(&state);
                                let caption = chrome::create(
                                    &environment,
                                    state.hwnd.get(),
                                    document,
                                    Rc::clone(&state.caption_regions),
                                    move |controller| {
                                        if let Some(state) =
                                            weak.upgrade().filter(|state| !state.closed.get())
                                        {
                                            let active = Rc::downgrade(&state);
                                            let _ = chrome::wire_keyboard(
                                                &controller,
                                                state.hwnd.get(),
                                                true,
                                                move || {
                                                    active.upgrade().is_some_and(|state| {
                                                        state.caption_active.get()
                                                    })
                                                },
                                            );
                                            state.caption.replace(Some(controller));
                                            true
                                        } else {
                                            false
                                        }
                                    },
                                );
                                if caption.is_err() {
                                    state.set_caption(false);
                                }
                            }
                            create_controller(&state, &environment)
                        });
                    if let Err(error) = result {
                        state.fail(Failure::window(format!("Initialize WebView2: {error}")));
                    }
                    Ok(())
                },
            )),
        )
    }
}

fn create_controller(
    state: &Rc<WindowState>,
    environment: &ICoreWebView2Environment,
) -> windows::core::Result<()> {
    let weak = Rc::downgrade(state);
    let completed = CreateCoreWebView2ControllerCompletedHandler::create(Box::new(
        move |result, controller| {
            let Some(state) = weak.upgrade().filter(|state| !state.closed.get()) else {
                if let Some(controller) = controller {
                    let _ = unsafe { controller.Close() };
                }
                return Ok(());
            };
            let result = result
                .and_then(|_| controller.ok_or_else(windows::core::Error::empty))
                .and_then(|controller| configure_controller(&state, controller));
            if let Err(error) = result {
                state.fail(Failure::window(format!(
                    "Initialize WebView2 controller: {error}"
                )));
            }
            Ok(())
        },
    ));
    unsafe {
        if let Some(color) = state.colors.web_background()
            && let Ok(environment) = environment.cast::<ICoreWebView2Environment10>()
            && let Ok(options) = environment.CreateCoreWebView2ControllerOptions()
            && let Ok(initial) = options.cast::<ICoreWebView2ControllerOptions3>()
        {
            initial.SetDefaultBackgroundColor(color)?;
            return environment.CreateCoreWebView2ControllerWithOptions(
                state.hwnd.get(),
                &options,
                &completed,
            );
        }
        environment.CreateCoreWebView2Controller(state.hwnd.get(), &completed)
    }
}

fn navigate_app(state: &WindowState) {
    if state.closed.get() || state.failure.borrow().is_some() {
        return;
    }
    let result = unsafe {
        state
            .controller()
            .ok_or_else(windows::core::Error::empty)
            .and_then(|controller| controller.CoreWebView2())
            .and_then(|view| view.Navigate(&HSTRING::from(state.manifest.url.as_str())))
    };
    if let Err(error) = result {
        state.fail(Failure::window(format!("Navigate to app page: {error}")));
    }
}

fn configure_controller(
    state: &Rc<WindowState>,
    controller: ICoreWebView2Controller,
) -> windows::core::Result<()> {
    unsafe { controller.SetIsVisible(false)? };
    state.colors.apply_web(&controller)?;
    state.controller.replace(Some(controller.clone()));
    state.resize();
    let keyboard_state = Rc::downgrade(state);
    chrome::wire_keyboard(&controller, state.hwnd.get(), false, move || {
        keyboard_state
            .upgrade()
            .is_some_and(|state| state.caption_active.get())
    })?;
    let weak = Rc::downgrade(state);
    let ready = Rc::downgrade(state);
    unsafe {
        let view = controller.CoreWebView2()?;
        chrome::apply_web(&view, state.manifest.window.theme);
        let mut token = 0;
        let did_click = Cell::new(false);
        let exercised_recovery = Cell::new(false);
        let process = Rc::downgrade(state);
        view.add_ProcessFailed(
            &ProcessFailedEventHandler::create(Box::new(move |_, args| {
                if let (Some(state), Some(args)) = (process.upgrade(), args) {
                    let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND::default();
                    args.ProcessFailedKind(&mut kind)?;
                    if matches!(
                        kind,
                        COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED
                            | COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED
                    ) {
                        state.fail(Failure::window(
                            "WebView2 renderer or browser exited. Reopen the app to restart it.",
                        ));
                    }
                }
                Ok(())
            })),
            &mut token,
        )?;
        view.add_NavigationCompleted(
            &NavigationCompletedEventHandler::create(Box::new(move |_, args| {
                if let (Some(state), Some(args)) =
                    (ready.upgrade().filter(|state| !state.closed.get()), args)
                {
                    let mut success = windows::core::BOOL::default();
                    args.IsSuccess(&mut success)?;
                    let mut error = COREWEBVIEW2_WEB_ERROR_STATUS::default();
                    args.WebErrorStatus(&mut error)?;
                    let http_failed = args
                        .cast::<ICoreWebView2NavigationCompletedEventArgs2>()
                        .is_ok_and(|extended| {
                            let mut status = 0;
                            extended.HttpStatusCode(&mut status).is_ok() && status >= 400
                        });
                    if success.as_bool() && !http_failed {
                        state.page_shown.set(true);
                        if let Some(controller) = state.controller() {
                            let _ = ShowWindow(state.status.get(), SW_HIDE);
                            controller.SetIsVisible(true)?;
                            if GetForegroundWindow() == state.hwnd.get() {
                                let _ = controller
                                    .MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
                            }
                            if cfg!(debug_assertions)
                                && std::env::var_os("DFSHELL_TEST_CLICK").is_some()
                                && !did_click.replace(true)
                            {
                                crate::qa::verify_external_click(&controller.CoreWebView2()?)?;
                            }
                        }
                        if cfg!(debug_assertions) && !exercised_recovery.replace(true) {
                            let view = state
                                .controller()
                                .ok_or_else(windows::core::Error::empty)?
                                .CoreWebView2()?;
                            crate::qa::exercise_recovery(&view)?;
                        }
                    } else if error != COREWEBVIEW2_WEB_ERROR_STATUS_OPERATION_CANCELED
                        || !state.page_shown.get()
                    {
                        if state.manifest.backend.launch.is_none() {
                            if !state.retry_pending.replace(true) {
                                PostMessageW(Some(state.hwnd.get()), RETRY, WPARAM(0), LPARAM(0))?;
                            }
                            return Ok(());
                        }
                        state.fail(Failure::window(format!(
                            "Cannot load app page (WebView2 status {}).",
                            error.0
                        )));
                    }
                }
                Ok(())
            })),
            &mut token,
        )?;
        navigation::configure(
            &view,
            state.hwnd.get(),
            &state.manifest.url,
            move |result| {
                if let Some(state) = weak.upgrade().filter(|state| !state.closed.get()) {
                    if let Err(error) = result {
                        state.fail(Failure::window(format!(
                            "Configure page navigation: {error}"
                        )));
                    } else if state.manifest.backend.launch.is_some() {
                        state.navigation_requested.store(true, Ordering::Release);
                    } else {
                        navigate_app(&state);
                    }
                }
            },
        )
    }
}
