# Window verification

Build a debug executable on Windows 11 and run the smoke tests from PowerShell 7.

```powershell
cargo build --locked
pwsh -File tests/smoke.ps1 -Milestone 2
```

Use the staged Python or Node fixture and a fresh synthetic manifest for each run. Set `window.titleBar` to `native` and `html` in turn. Compare the two windows on the same display, using `window.theme` values `light` and `dark`. Capture the normal and maximized state at 100% and 150% scaling. When both scales are available, move the same window between displays and record the DPI returned for its HWND.

| Check | Pass condition |
| --- | --- |
| Alignment | The title, icon and three caption controls fit. The page starts below the caption, and maximize fills the monitor work area. |
| Resize | Edges and corners show the correct resize cursor and resize the normal window. |
| Drag and exclusions | The title area moves the window and double-clicking toggles maximize. Buttons and elements with `data-dfshell-no-drag` stay interactive. |
| System menu and Snap | Right-click the draggable area and use Alt+Space to open the system menu. Hover Maximize and look for the Windows 11 Snap flyout. |
| Keyboard | Tab and Shift+Tab reach controls. F6 moves between the page and HTML caption. Enter or Space activates the focused control. Alt+F4 closes the app. |
| Activation | After Alt+Tab, a taskbar click or a restore, the page has keyboard focus without a click. `cargo test --locked --test focus` covers this. |
| Assistive technology | Narrator reads “Minimize”, “Maximize” or “Restore”, and “Close” as buttons. Focus visibly follows keyboard input and returns to the page. |
| Contrast | In a Windows contrast theme, labels, focus outlines and controls remain distinguishable. The native caption uses system colors. |
| Recovery | A missing, unreadable or invalid custom HTML caption selects the native caption. The app page remains usable. |

Close each fixture through its window or its owning test process. Record unavailable interactive checks with the reason. UI Automation names can supplement the Narrator check. A Win32 `HTMAXBUTTON` result can supplement the Snap hover check.
