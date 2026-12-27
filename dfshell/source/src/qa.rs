use webview2_com::{
    CallDevToolsProtocolMethodCompletedHandler, Microsoft::Web::WebView2::Win32::ICoreWebView2,
};
use windows::core::HSTRING;

pub fn verify_external_click(view: &ICoreWebView2) -> windows::core::Result<()> {
    let expression = r#"new Promise(resolve => {
        const link = document.querySelector('#external');
        link.click();
        window.open(link.href);
        const r = link.getBoundingClientRect();
        setTimeout(() => resolve({x:r.x+r.width/2,y:r.y+r.height/2}), 250);
    })"#;
    let input = view.clone();
    protocol(
        view,
        "Runtime.evaluate",
        serde_json::json!({
            "expression": expression, "returnByValue": true, "awaitPromise": true
        }),
        move |response| {
            let result: serde_json::Value = serde_json::from_str(&response).map_err(|_| {
                windows::core::Error::from_hresult(windows::core::HRESULT(0x80004005u32 as i32))
            })?;
            let coordinates = &result["result"]["value"];
            let x = coordinates["x"].clone();
            let y = coordinates["y"].clone();
            let pressed = serde_json::json!({
                "type":"mousePressed", "x":x, "y":y, "button":"left", "clickCount":1
            });
            let released = serde_json::json!({
                "type":"mouseReleased", "x":x, "y":y, "button":"left", "clickCount":1
            });
            let view = input.clone();
            protocol(&input, "Input.dispatchMouseEvent", pressed, move |_| {
                protocol(&view, "Input.dispatchMouseEvent", released, |_| Ok(()))
            })
        },
    )
}

fn protocol(
    view: &ICoreWebView2,
    method: &str,
    params: serde_json::Value,
    completed: impl FnOnce(String) -> windows::core::Result<()> + 'static,
) -> windows::core::Result<()> {
    unsafe {
        view.CallDevToolsProtocolMethod(
            &HSTRING::from(method),
            &HSTRING::from(params.to_string()),
            &CallDevToolsProtocolMethodCompletedHandler::create(Box::new(
                move |result, response| {
                    result?;
                    completed(response)
                },
            )),
        )
    }
}
pub fn exercise_recovery(view: &ICoreWebView2) -> windows::core::Result<()> {
    if std::env::var_os("DFSHELL_TEST_FORGED_CAPTION").is_some() {
        protocol(
            view,
            "Runtime.evaluate",
            serde_json::json!({
                "expression": "for (const action of ['close', 'maximize', 'minimize']) chrome.webview.postMessage(action)"
            }),
            |_| Ok(()),
        )?;
    }
    if std::env::var_os("DFSHELL_TEST_CRASH_RENDERER").is_some() {
        protocol(view, "Page.crash", serde_json::json!({}), |_| Ok(()))?;
    }
    Ok(())
}
