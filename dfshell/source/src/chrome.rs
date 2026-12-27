use crate::{
    manifest::{Manifest, Theme, TitleBar, Window},
    navigation::text,
};
use base64::Engine;
use serde::Deserialize;
use std::{
    cell::{Cell, RefCell},
    fs,
    mem::size_of,
    rc::Rc,
};
use webview2_com::{
    AcceleratorKeyPressedEventHandler, CreateCoreWebView2ControllerCompletedHandler,
    ExecuteScriptCompletedHandler, Microsoft::Web::WebView2::Win32::*,
    MoveFocusRequestedEventHandler, NavigationCompletedEventHandler,
    NavigationStartingEventHandler, NewWindowRequestedEventHandler, ProcessFailedEventHandler,
    WebMessageReceivedEventHandler,
};
use windows::{
    Win32::{
        Foundation::{HWND, LPARAM, WPARAM},
        Graphics::Dwm::{
            DWMWA_CAPTION_COLOR, DWMWA_TEXT_COLOR, DWMWA_USE_IMMERSIVE_DARK_MODE,
            DwmSetWindowAttribute,
        },
        System::Registry::{HKEY_CURRENT_USER, RRF_RT_REG_DWORD, RegGetValueW},
        UI::{
            Accessibility::{HCF_HIGHCONTRASTON, HIGHCONTRASTW},
            WindowsAndMessaging::*,
        },
    },
    core::{BOOL, HSTRING, Interface, w},
};

pub const CAPTION_READY: u32 = WM_APP + 3;
pub const CAPTION_FALLBACK: u32 = WM_APP + 4;
pub const FOCUS_VIEW: u32 = WM_APP + 5;
pub const CAPTION_HEIGHT: i32 = 32;

#[derive(Deserialize, Default)]
pub struct HitRegions {
    drag: Vec<Bounds>,
    exclusions: Vec<Bounds>,
    maximize: Option<Bounds>,
}

#[derive(Deserialize)]
struct Bounds {
    left: f64,
    top: f64,
    right: f64,
    bottom: f64,
}

impl Bounds {
    fn contains(&self, x: f64, y: f64) -> bool {
        self.left <= x && x < self.right && self.top <= y && y < self.bottom
    }
}

impl HitRegions {
    pub fn target(&self, x: f64, y: f64) -> i32 {
        if self
            .maximize
            .as_ref()
            .is_some_and(|rect| rect.contains(x, y))
        {
            HTMAXBUTTON as i32
        } else if !self.exclusions.iter().any(|rect| rect.contains(x, y))
            && self.drag.iter().any(|rect| rect.contains(x, y))
        {
            HTCAPTION as i32
        } else {
            HTCLIENT as i32
        }
    }
}

pub type RegionState = Rc<RefCell<HitRegions>>;
const SOURCE: &str = "about:blank";

pub struct CaptionDocument {
    html: String,
    init: String,
}

impl CaptionDocument {
    pub fn load(manifest: &Manifest) -> Result<Option<Self>, String> {
        if manifest.window.title_bar != TitleBar::Html {
            return Ok(None);
        }
        let raw = match &manifest.window.title_bar_file {
            None => include_str!("caption.html").to_owned(),
            Some(path) => {
                fs::read_to_string(path).map_err(|e| format!("{}: {e}", path.display()))?
            }
        };
        let icon = manifest
            .icon
            .as_ref()
            .and_then(|path| fs::read(path).ok())
            .or_else(crate::chrome_icon::stock_icon)
            .map(|bytes| {
                format!(
                    "data:image/x-icon;base64,{}",
                    base64::engine::general_purpose::STANDARD.encode(bytes)
                )
            });
        let config = serde_json::json!({
            "title": manifest.title,
            "icon": icon,
            "theme": match manifest.window.theme {
                Theme::System => "system",
                Theme::Light => "light",
                Theme::Dark => "dark",
            },
        });
        let init = format!("({BOOTSTRAP})({config})");
        let policy = "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:\">";
        // Keep the doctype first, including for developer-supplied caption documents.
        let first = raw.trim_start();
        let html = if first
            .get(..9)
            .is_some_and(|text| text.eq_ignore_ascii_case("<!doctype"))
        {
            if let Some(end) = first.find('>') {
                format!("{}{policy}{}", &first[..=end], &first[end + 1..])
            } else {
                return Err("Invalid caption doctype.".into());
            }
        } else {
            format!("<!doctype html>{policy}{raw}")
        };
        if html.encode_utf16().count() > 950_000 {
            return Err("Caption HTML is too large for WebView2 NavigateToString.".into());
        }
        Ok(Some(Self { html, init }))
    }
}

const BOOTSTRAP: &str = r#"
(config) => {
    const buttons = Array.from(document.querySelectorAll('button[data-dfshell-action]'));
    const required = ['minimize', 'maximize', 'close'];
    if (required.some(action => !buttons.some(button => button.dataset.dfshellAction === action))) return false;
    const title = document.getElementById('app-title');
    if (title) title.textContent = config.title;
    const icon = document.getElementById('app-icon');
    if (icon && config.icon) icon.src = config.icon;
    document.documentElement.dataset.theme = config.theme;
    const send = chrome.webview.postMessage.bind(chrome.webview);
    for (const button of buttons) {
        const action = button.dataset.dfshellAction;
        if (!required.includes(action)) continue;
        button.addEventListener('click', event => { if (event.isTrusted) send(action); });
    }
    const maximize = buttons.find(button => button.dataset.dfshellAction === 'maximize');
    const drag = Array.from(document.querySelectorAll('[data-dfshell-drag]')).slice(0,32);
    const exclusions = Array.from(document.querySelectorAll('button,a,input,select,textarea,[tabindex],[data-dfshell-no-drag]')).slice(0,64);
    for (const element of drag) element.style.setProperty('-webkit-app-region', 'drag');
    for (const element of exclusions) element.style.setProperty('-webkit-app-region', 'no-drag');
    addEventListener('dblclick', event => {
        if (!event.isTrusted || event.button !== 0) return;
        const path = event.composedPath();
        if (drag.some(element => path.includes(element)) && !exclusions.some(element => path.includes(element))) {
            send('maximize');
        }
    });
    const measure = element => {
        const {left,top,right,bottom} = element.getBoundingClientRect();
        return {left,top,right,bottom};
    };
    const report = () => send('regions ' + JSON.stringify({
        drag: drag.map(measure), exclusions: exclusions.map(measure), maximize: measure(maximize)
    }));
    const observer = new ResizeObserver(report);
    for (const element of [document.documentElement,...drag,...exclusions]) observer.observe(element);
    addEventListener('resize', report);
    globalThis.dfshellSetWindowState = (maximized, hovered) => {
        maximize.setAttribute('aria-label', maximized ? 'Restore' : 'Maximize');
        maximize.toggleAttribute('data-hover', hovered);
        maximize.toggleAttribute('data-maximized', maximized);
        const glyph = document.getElementById('maximize-glyph');
        if (glyph) glyph.setAttribute('d', maximized ? 'M1.5 4.5h6v6h-6z M4.5 4.5v-3h6v6h-3' : 'M1.5 1.5h9v9h-9z');
    };
    report();
    return true;
}
"#;

pub fn contrast() -> bool {
    let mut contrast = HIGHCONTRASTW {
        cbSize: size_of::<HIGHCONTRASTW>() as u32,
        ..Default::default()
    };
    unsafe {
        SystemParametersInfoW(
            SPI_GETHIGHCONTRAST,
            contrast.cbSize,
            Some(std::ptr::from_mut(&mut contrast).cast()),
            SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0),
        )
        .is_ok()
            && contrast.dwFlags.contains(HCF_HIGHCONTRASTON)
    }
}

fn system_dark() -> bool {
    let mut light: u32 = 1;
    let mut size = size_of::<u32>() as u32;
    unsafe {
        let _ = RegGetValueW(
            HKEY_CURRENT_USER,
            w!("Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize"),
            w!("AppsUseLightTheme"),
            RRF_RT_REG_DWORD,
            None,
            Some(std::ptr::from_mut(&mut light).cast()),
            Some(&mut size),
        );
    }
    light == 0
}

pub fn apply_native(hwnd: HWND, window: &Window) {
    let contrast = contrast();
    let dark = !contrast
        && match window.theme {
            Theme::System => system_dark(),
            Theme::Light => false,
            Theme::Dark => true,
        };
    let dark = u32::from(dark);
    let caption = window
        .caption_color
        .filter(|_| !contrast)
        .map_or(u32::MAX, |color| color.0);
    let text = window
        .text_color
        .filter(|_| !contrast)
        .map_or(u32::MAX, |color| color.0);
    for (attribute, value) in [
        (DWMWA_USE_IMMERSIVE_DARK_MODE, dark),
        (DWMWA_CAPTION_COLOR, caption),
        (DWMWA_TEXT_COLOR, text),
    ] {
        unsafe {
            let _ = DwmSetWindowAttribute(
                hwnd,
                attribute,
                std::ptr::from_ref(&value).cast(),
                size_of::<u32>() as u32,
            );
        }
    }
}

pub fn apply_web(view: &ICoreWebView2, theme: Theme) {
    if let Ok(extended) = view.cast::<ICoreWebView2_13>() {
        let scheme = match if contrast() { Theme::System } else { theme } {
            Theme::System => COREWEBVIEW2_PREFERRED_COLOR_SCHEME_AUTO,
            Theme::Light => COREWEBVIEW2_PREFERRED_COLOR_SCHEME_LIGHT,
            Theme::Dark => COREWEBVIEW2_PREFERRED_COLOR_SCHEME_DARK,
        };
        unsafe {
            if let Ok(profile) = extended.Profile() {
                let _ = profile.SetPreferredColorScheme(scheme);
            }
        }
    }
}

fn post(hwnd: HWND, message: u32, parameter: usize) {
    unsafe {
        let _ = PostMessageW(Some(hwnd), message, WPARAM(parameter), LPARAM(0));
    }
}

fn action(source: &str, current: &str, message: &str) -> Option<u32> {
    if source != SOURCE || current != SOURCE {
        return None;
    }
    match message {
        "minimize" => Some(SC_MINIMIZE),
        "maximize" => Some(SC_MAXIMIZE),
        "close" => Some(SC_CLOSE),
        _ => None,
    }
}

pub fn create(
    environment: &ICoreWebView2Environment,
    hwnd: HWND,
    document: CaptionDocument,
    regions: RegionState,
    register: impl FnOnce(ICoreWebView2Controller) -> bool + 'static,
) -> windows::core::Result<()> {
    unsafe {
        environment.CreateCoreWebView2Controller(
            hwnd,
            &CreateCoreWebView2ControllerCompletedHandler::create(Box::new(
                move |result, controller| {
                    let Some(controller) = controller else {
                        post(hwnd, CAPTION_FALLBACK, 0);
                        return Ok(());
                    };
                    if !register(controller.clone()) {
                        let _ = controller.Close();
                        return Ok(());
                    }
                    if result
                        .and_then(|()| configure(&controller, hwnd, document, regions))
                        .is_err()
                    {
                        post(hwnd, CAPTION_FALLBACK, 0);
                    }
                    Ok(())
                },
            )),
        )
    }
}

fn configure(
    controller: &ICoreWebView2Controller,
    hwnd: HWND,
    document: CaptionDocument,
    regions: RegionState,
) -> windows::core::Result<()> {
    let first = Cell::new(true);
    unsafe {
        controller.SetIsVisible(false)?;
        let view = controller.CoreWebView2()?;
        let settings = view.Settings()?;
        settings
            .cast::<ICoreWebView2Settings9>()?
            .SetIsNonClientRegionSupportEnabled(true)?;
        settings.SetAreHostObjectsAllowed(false)?;
        settings.SetAreDevToolsEnabled(false)?;
        settings.SetAreDefaultScriptDialogsEnabled(false)?;
        settings.SetAreDefaultContextMenusEnabled(false)?;
        settings.SetIsZoomControlEnabled(false)?;
        let mut token = 0;
        view.add_ProcessFailed(
            &ProcessFailedEventHandler::create(Box::new(move |_, args| {
                if let Some(args) = args {
                    let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND::default();
                    args.ProcessFailedKind(&mut kind)?;
                    if matches!(
                        kind,
                        COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED
                            | COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED
                    ) {
                        post(hwnd, CAPTION_FALLBACK, 0);
                    }
                }
                Ok(())
            })),
            &mut token,
        )?;
        view.add_NavigationStarting(
            &NavigationStartingEventHandler::create(Box::new(move |_, args| {
                if let Some(args) = args {
                    let uri = text(|s| args.Uri(s))?;
                    let allowed = first.replace(false)
                        && (uri == SOURCE || uri.starts_with("data:text/html"));
                    args.SetCancel(!allowed)?;
                }
                Ok(())
            })),
            &mut token,
        )?;
        view.add_NewWindowRequested(
            &NewWindowRequestedEventHandler::create(Box::new(|_, args| {
                if let Some(args) = args {
                    args.SetHandled(true)?;
                }
                Ok(())
            })),
            &mut token,
        )?;
        view.add_WebMessageReceived(
            &WebMessageReceivedEventHandler::create(Box::new(move |sender, args| {
                if let (Some(view), Some(args)) = (sender, args)
                    && let Ok(message) = text(|s| args.TryGetWebMessageAsString(s))
                {
                    let source = text(|s| args.Source(s))?;
                    let current = text(|s| view.Source(s))?;
                    if let Some(command) = action(&source, &current, &message) {
                        let command = if command == SC_MAXIMIZE && IsZoomed(hwnd).as_bool() {
                            SC_RESTORE
                        } else {
                            command
                        };
                        post(hwnd, WM_SYSCOMMAND, command as usize);
                    } else if source == SOURCE
                        && current == SOURCE
                        && let Some(json) = message
                            .strip_prefix("regions ")
                            .filter(|v| v.len() < 16_384)
                        && let Ok(update) = serde_json::from_str::<HitRegions>(json)
                    {
                        regions.replace(update);
                    }
                }
                Ok(())
            })),
            &mut token,
        )?;
        view.add_NavigationCompleted(
            &NavigationCompletedEventHandler::create(Box::new(move |sender, args| {
                if let (Some(view), Some(args)) = (sender, args) {
                    let mut success = BOOL::default();
                    args.IsSuccess(&mut success)?;
                    if success.as_bool() {
                        let completed = ExecuteScriptCompletedHandler::create(Box::new(
                            move |result, value| {
                                post(
                                    hwnd,
                                    if result.is_ok() && value == "true" {
                                        CAPTION_READY
                                    } else {
                                        CAPTION_FALLBACK
                                    },
                                    0,
                                );
                                Ok(())
                            },
                        ));
                        if view
                            .ExecuteScript(&HSTRING::from(&document.init), &completed)
                            .is_err()
                        {
                            post(hwnd, CAPTION_FALLBACK, 0);
                        }
                    } else {
                        post(hwnd, CAPTION_FALLBACK, 0);
                    }
                }
                Ok(())
            })),
            &mut token,
        )?;
        view.NavigateToString(&HSTRING::from(&document.html))
    }
}

pub fn update_state(controller: &ICoreWebView2Controller, maximized: bool, hovered: bool) {
    let script = HSTRING::from(format!(
        "globalThis.dfshellSetWindowState?.({maximized},{hovered})"
    ));
    unsafe {
        if let Ok(view) = controller.CoreWebView2() {
            let _ = view.ExecuteScript(
                &script,
                &ExecuteScriptCompletedHandler::create(Box::new(|_, _| Ok(()))),
            );
        }
    }
}

pub fn wire_keyboard(
    controller: &ICoreWebView2Controller,
    hwnd: HWND,
    caption: bool,
    active: impl Fn() -> bool + Clone + 'static,
) -> windows::core::Result<()> {
    let mut token = 0;
    let active_for_tab = active.clone();
    unsafe {
        controller.add_MoveFocusRequested(
            &MoveFocusRequestedEventHandler::create(Box::new(move |_, args| {
                if let Some(args) = args
                    && active_for_tab()
                {
                    let mut reason = COREWEBVIEW2_MOVE_FOCUS_REASON::default();
                    args.Reason(&mut reason)?;
                    if reason != COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC {
                        args.SetHandled(true)?;
                        PostMessageW(
                            Some(hwnd),
                            FOCUS_VIEW,
                            WPARAM(usize::from(!caption)),
                            LPARAM(reason.0 as isize),
                        )?;
                    }
                }
                Ok(())
            })),
            &mut token,
        )?;
        controller.add_AcceleratorKeyPressed(
            &AcceleratorKeyPressedEventHandler::create(Box::new(move |_, args| {
                if let Some(args) = args {
                    let mut kind = COREWEBVIEW2_KEY_EVENT_KIND::default();
                    let mut key = 0;
                    args.KeyEventKind(&mut kind)?;
                    args.VirtualKey(&mut key)?;
                    if kind == COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN && key == 0x75 && active() {
                        args.SetHandled(true)?;
                        PostMessageW(
                            Some(hwnd),
                            FOCUS_VIEW,
                            WPARAM(usize::from(!caption)),
                            LPARAM(COREWEBVIEW2_MOVE_FOCUS_REASON_NEXT.0 as isize),
                        )?;
                    } else if kind == COREWEBVIEW2_KEY_EVENT_KIND_SYSTEM_KEY_DOWN
                        && matches!(key, 0x73 | 0x20)
                    {
                        let command = if key == 0x73 { SC_CLOSE } else { SC_KEYMENU };
                        args.SetHandled(true)?;
                        PostMessageW(
                            Some(hwnd),
                            WM_SYSCOMMAND,
                            WPARAM(command as usize),
                            LPARAM(if key == 0x20 { 0x20 } else { 0 }),
                        )?;
                    }
                }
                Ok(())
            })),
            &mut token,
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chrome_action_accepts_only_allowlisted_actions_from_caption() {
        assert_eq!(action(SOURCE, SOURCE, "close"), Some(SC_CLOSE));
        assert_eq!(action(SOURCE, SOURCE, "maximize"), Some(SC_MAXIMIZE));
        assert_eq!(action(SOURCE, SOURCE, "minimize"), Some(SC_MINIMIZE));
        assert_eq!(action(SOURCE, SOURCE, "open"), None);
        assert_eq!(action("http://127.0.0.1:9000/", SOURCE, "close"), None);
        assert_eq!(action(SOURCE, "http://127.0.0.1:9000/", "close"), None);
    }

    #[test]
    fn chrome_hit_regions_preserve_interactive_exclusions() {
        let regions: HitRegions = serde_json::from_str(
            r#"{
            "drag":[{"left":0,"top":0,"right":180,"bottom":32}],
            "exclusions":[{"left":20,"top":0,"right":60,"bottom":32}],
            "maximize":{"left":140,"top":0,"right":180,"bottom":32}
        }"#,
        )
        .unwrap();
        assert_eq!(regions.target(10.0, 12.0), HTCAPTION as i32);
        assert_eq!(regions.target(30.0, 12.0), HTCLIENT as i32);
        assert_eq!(regions.target(160.0, 12.0), HTMAXBUTTON as i32);
        assert_eq!(regions.target(10.0, 40.0), HTCLIENT as i32);
    }

    #[test]
    fn chrome_color_uses_win32_byte_order_and_checks_syntax() {
        assert_eq!(
            serde_json::from_str::<crate::manifest::Color>(r##""#123456""##)
                .unwrap()
                .0,
            0x563412
        );
        assert!(serde_json::from_str::<crate::manifest::Color>(r##""#123""##).is_err());
        assert!(serde_json::from_str::<crate::manifest::Color>(r##""#zz0000""##).is_err());
    }
}
