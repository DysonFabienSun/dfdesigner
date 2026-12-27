# DFShell behavior

## Launch and identity

A trusted local application manifest describes a single Windows desktop app. DFShell validates the manifest version and settings and reports actionable errors. The host uses Rust, Win32 through windows-rs and direct WebView2 bindings. Check runtime availability and explain how to resolve a missing runtime.

Use the app's title, icon and taskbar identity. Reopening the same app activates its window. Different apps can run concurrently. Restore window geometry on a visible display. Keep startup, network waits and shutdown responsive.

## Backend lifecycle

Managed mode is the default. Start the configured local backend, wait for readiness, then open the app. Report startup failure, timeout and unexpected exit. Closing or cancelling the host stops only the backend it owns. Independent background work has its own lifetime.

Attach mode connects to an existing local server. The server retains control of its lifetime through host shutdown and errors.

## Storage

Resolve relative paths from the manifest directory. Accept absolute storage paths. By default keep the isolated WebView2 profile, diagnostic logs and window settings beside the manifest, separated by app. Report the failing path when storage is unwritable. Never silently fall back to AppData. Preserve user configuration.

## Window and navigation

Show app content in WebView2. Open user-selected external web links in the system browser. Keep external origins outside the app window and restrict native controls to trusted app content.

The default title bar uses native Windows controls and supports appearance customization. Apps can opt into an HTML title bar with drag regions and window controls. Support keyboard and assistive technology access, resizing, Snap Layouts where available and high-DPI displays.

## Distribution and verification

Version DFShell independently. Apps can invoke a specific shared version installed alongside others or bundle a pinned executable. Installing another version preserves existing pins.

Verify the functional host and both layouts with synthetic Python and Node.js apps. Then verify custom chrome, accessibility and visual integration. Provide a manifest reference, integration checks and automated Windows release packaging with checksums.
