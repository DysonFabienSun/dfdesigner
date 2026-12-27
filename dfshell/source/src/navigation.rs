use std::fmt::Write;
use url::{Origin, Url};
use webview2_com::Microsoft::Web::WebView2::Win32::*;
use webview2_com::*;
use windows::{
    Win32::{
        Foundation::HWND,
        Security::Cryptography::{BCRYPT_USE_SYSTEM_PREFERRED_RNG, BCryptGenRandom},
        UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL},
    },
    core::{HSTRING, PWSTR, w},
};

pub(super) fn text(
    read: impl FnOnce(*mut PWSTR) -> windows::core::Result<()>,
) -> windows::core::Result<String> {
    let mut value = PWSTR::null();
    read(&mut value)?;
    Ok(CoTaskMemPWSTR::from(value).to_string())
}

struct Policy {
    origin: Origin,
    click_token: String,
}

impl Policy {
    fn allows(&self, target: &str) -> bool {
        Url::parse(target).is_ok_and(|url| {
            url.origin() == self.origin
                && url.scheme() == "http"
                && url.username().is_empty()
                && url.password().is_none()
        })
    }

    fn external_click(&self, source: &str, current: &str, message: &str, open: impl FnOnce(&Url)) {
        if source != current || !self.allows(source) {
            return;
        }
        let Some(target) = message
            .strip_prefix(&self.click_token)
            .and_then(|s| s.strip_prefix(' '))
        else {
            return;
        };
        if let Ok(url) = Url::parse(target)
            && matches!(url.scheme(), "http" | "https")
            && !self.allows(target)
            && url.username().is_empty()
            && url.password().is_none()
        {
            open(&url);
        }
    }
}

const CLICK_SCRIPT: &str = r#"
(() => {
    if (window !== window.top || location.origin !== $ORIGIN) return;
    const send = chrome.webview.postMessage.bind(chrome.webview);
    addEventListener('click', event => {
        if (!event.isTrusted || event.defaultPrevented) return;
        const link = event.composedPath().find(node => node instanceof HTMLAnchorElement);
        if (!link || !link.hasAttribute('href')) return;
        const url = new URL(link.href);
        if (url.origin !== location.origin && ['https:', 'http:'].includes(url.protocol)) {
            event.preventDefault();
            send($TOKEN + ' ' + url.href);
        }
    }, true);
})();
"#;

pub fn configure(
    view: &ICoreWebView2,
    hwnd: HWND,
    target: &Url,
    complete: impl FnOnce(windows::core::Result<()>) + 'static,
) -> windows::core::Result<()> {
    let mut random = [0; 32];
    unsafe { BCryptGenRandom(None, &mut random, BCRYPT_USE_SYSTEM_PREFERRED_RNG).ok()? };
    let mut click_token = String::with_capacity(64);
    for byte in random {
        write!(click_token, "{byte:02x}").expect("writing to String");
    }
    let policy = std::rc::Rc::new(Policy {
        origin: target.origin(),
        click_token,
    });
    let mut token = 0;
    unsafe {
        let settings = view.Settings()?;
        settings.SetAreHostObjectsAllowed(false)?;
        settings.SetAreDevToolsEnabled(false)?;
        settings.SetAreDefaultScriptDialogsEnabled(false)?;
        let navigation = policy.clone();
        view.add_NavigationStarting(
            &NavigationStartingEventHandler::create(Box::new(move |_, args| {
                if let Some(args) = args
                    && !navigation.allows(&text(|s| args.Uri(s))?)
                {
                    args.SetCancel(true)?;
                }
                Ok(())
            })),
            &mut token,
        )?;
        let popup = policy.clone();
        view.add_NewWindowRequested(
            &NewWindowRequestedEventHandler::create(Box::new(move |sender, args| {
                if let (Some(sender), Some(args)) = (sender, args) {
                    args.SetHandled(true)?;
                    let uri = text(|s| args.Uri(s))?;
                    let mut initiated = windows::core::BOOL::default();
                    args.IsUserInitiated(&mut initiated)?;
                    if initiated.as_bool() && popup.allows(&uri) {
                        sender.Navigate(&HSTRING::from(uri))?;
                    }
                }
                Ok(())
            })),
            &mut token,
        )?;
        let click = policy.clone();
        view.add_WebMessageReceived(
            &WebMessageReceivedEventHandler::create(Box::new(move |sender, args| {
                if let (Some(sender), Some(args)) = (sender, args)
                    && let Ok(message) = text(|s| args.TryGetWebMessageAsString(s))
                {
                    let source = text(|s| args.Source(s))?;
                    let current = text(|s| sender.Source(s))?;
                    click.external_click(&source, &current, &message, |url| {
                        open_external(hwnd, url);
                    });
                }
                Ok(())
            })),
            &mut token,
        )?;
        let script = CLICK_SCRIPT
            .replace(
                "$ORIGIN",
                &serde_json::to_string(&policy.origin.ascii_serialization())
                    .expect("serialize string"),
            )
            .replace(
                "$TOKEN",
                &serde_json::to_string(&policy.click_token).expect("serialize string"),
            );
        view.AddScriptToExecuteOnDocumentCreated(
            &HSTRING::from(script),
            &AddScriptToExecuteOnDocumentCreatedCompletedHandler::create(Box::new(
                move |result, _| {
                    complete(result);
                    Ok(())
                },
            )),
        )
    }
}

fn open_external(hwnd: HWND, url: &Url) {
    if cfg!(debug_assertions)
        && let Some(path) = std::env::var_os("DFSHELL_TEST_OPEN_LOG")
    {
        let url = url.to_string();
        std::thread::spawn(move || {
            use std::io::Write;
            if let Ok(mut file) = std::fs::OpenOptions::new()
                .create(true)
                .append(true)
                .open(path)
            {
                let _ = writeln!(file, "{url}");
            }
        });
        return;
    }
    unsafe {
        let result = ShellExecuteW(
            Some(hwnd),
            w!("open"),
            &HSTRING::from(url.as_str()),
            None,
            None,
            SW_SHOWNORMAL,
        );
        if result.0 as isize <= 32 {
            eprintln!("Could not open the external link in the default browser.");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn navigation_only_allows_the_app_origin() {
        let policy = Policy {
            origin: Url::parse("http://127.0.0.1:80/app").unwrap().origin(),
            click_token: "secret".into(),
        };
        assert!(policy.allows("http://127.0.0.1/next"));
        for url in [
            "http://127.0.0.1:8080/",
            "https://127.0.0.1/",
            "file:///C:/test",
            "http://name@127.0.0.1/",
            "blob:http://127.0.0.1/test",
        ] {
            assert!(!policy.allows(url));
        }
    }

    #[test]
    fn navigation_external_opener_requires_trusted_document_and_click_token() {
        let source = "http://127.0.0.1:8080/app";
        let policy = Policy {
            origin: Url::parse(source).unwrap().origin(),
            click_token: "secret".into(),
        };
        let mut recorded = Vec::new();
        for (from, message) in [
            (source, "secret https://example.test/"),
            (source, "forged https://example.test/"),
            (source, "secret http://127.0.0.1:8080/next"),
            (source, "secret file:///C:/test"),
            (
                "http://127.0.0.1:8080/frame",
                "secret https://example.test/",
            ),
            ("https://example.test/", "secret https://example.test/"),
        ] {
            policy.external_click(from, source, message, |url| recorded.push(url.to_string()));
        }
        assert_eq!(recorded, ["https://example.test/"]);
    }
}
