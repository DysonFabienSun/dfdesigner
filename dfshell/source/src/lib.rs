use webview2_com::{
    CoTaskMemPWSTR, Microsoft::Web::WebView2::Win32::GetAvailableCoreWebView2BrowserVersionString,
};
use windows::core::{PCWSTR, PWSTR};

/// Query the installed runtime through the statically linked WebView2 loader.
pub fn runtime_version() -> windows::core::Result<String> {
    if cfg!(debug_assertions) && std::env::var_os("DFSHELL_TEST_MISSING_RUNTIME").is_some() {
        return Err(windows::core::Error::from_hresult(windows::core::HRESULT(
            0x80070002u32 as i32,
        )));
    }
    let mut version = PWSTR::null();
    unsafe { GetAvailableCoreWebView2BrowserVersionString(PCWSTR::null(), &mut version)? };
    Ok(CoTaskMemPWSTR::from(version).to_string())
}

#[cfg(test)]
mod tests {
    #[test]
    #[ignore = "requires installed WebView2 Evergreen"]
    fn installed_runtime() {
        let version = super::runtime_version().unwrap();
        assert!(!version.is_empty());
        println!("WebView2 {version}");
    }
}
pub mod backend;
mod chrome;
mod chrome_icon;
pub mod geometry;
pub mod host;
mod identity;
pub mod manifest;
mod navigation;
mod qa;
pub mod shortcut;
mod storage;
