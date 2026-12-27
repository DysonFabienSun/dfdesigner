# Manifest v1

Use a UTF-8 JSON object. Property names use camel case and are case-sensitive. DFShell rejects duplicate and unknown fields. The [JSON Schema](../schema/manifest-v1.json) can supply editor hints. Use `dfshell.exe --check <manifest.json>` to validate the manifest, resolve its paths and check that a bare executable name is available on PATH. Validation leaves storage and processes untouched.

```json
{
  "version": 1,
  "id": "Example.Notes",
  "title": "Example Notes",
  "url": "http://127.0.0.1:17671/",
  "backend": {
    "program": "python.exe",
    "args": ["server.py", "17671"],
    "readyPath": "/ready"
  },
  "window": { "titleBar": "native", "theme": "system" }
}
```

## App fields

| Field | Use |
| --- | --- |
| `version` | Required. The integer `1`. |
| `id` | Required. At least two dot-separated ASCII alphanumeric segments, up to 128 characters. Case-sensitive. Use a stable ID for the same app and a different ID for an independent app. |
| `title` | Required. Nonblank window title. Creating a shortcut also requires a valid Windows filename. |
| `url` | Required. Use `http://127.0.0.1:<port>/path` with an explicit port from 1 through 65535. Credentials are rejected. |
| `icon` | Optional path to an `.ico` file. The Windows application icon is the default. |
| `storageDir` | Optional storage root. The default is `.dfshell` beside the manifest. |
| `backend` | Required object. |
| `window` | Optional object. |

Relative filesystem paths resolve from the manifest's directory. Absolute and Unicode paths are supported. `window.titleBarFile` is specifically relative to the manifest. DFShell encodes the ID as lowercase hex and splits it into path components of at most 64 characters. Under that directory, it keeps the `profile/`, `logs/host.log` and `window.json`. Logs rotate at 1 MiB with one previous file. Arguments, URL queries and page content stay out of the host log. Storage errors name the affected path.

## Backend

| Field | Use |
| --- | --- |
| `mode` | `managed` by default, or `attach`. |
| `program` | Required in managed mode. An executable path or a bare name to find on PATH. A bare name without a suffix resolves as `.exe`. DFShell invokes it directly. |
| `args` | Optional array of argument strings for managed mode. |
| `cwd` | Optional working directory for managed mode. Defaults to the manifest directory. |
| `readyPath` | Defaults to the path component of `url`. An absolute path on the same origin, optionally with a query and without a fragment. DFShell polls GET until a 2xx response. |
| `timeoutMs` | Defaults to 15000. Integer from 1000 through 120000. |

Attach mode forbids `program`, `args` and `cwd`. Its server keeps running after DFShell closes. Managed mode requires an available port and verifies the listener is in the owned Windows Job Object. On close, DFShell releases the web view, closes the backend's stdin and allows up to two seconds for shutdown before closing the job. Start independent work outside the managed backend job.

The app window keeps same-origin pages and user-requested same-origin popups inside. Direct external HTTP(S) link clicks open the default browser. Automated external redirects and unsolicited popups are canceled.

## Window

| Field | Use |
| --- | --- |
| `width`, `height` | Initial dimensions in DIPs. Defaults to 1100 × 740, with a 360 × 240 minimum and the display work area as the upper bound. |
| `theme` | `system` (default), `light` or `dark`. |
| `titleBar` | `native` (default) or `html`. |
| `captionColor`, `textColor` | Native-only `#RRGGBB` values. Windows system colors take precedence in contrast themes. |
| `backgroundColor` | Optional `#RRGGBB` for the native client, loading label and the page's default WebView2 background. Omitted uses the system window color for the native client and the WebView2 default for the page. |
| `foregroundColor` | Optional `#RRGGBB` for the loading label text. Omitted uses the system window text color. |
| `titleBarFile` | HTML-only path to a developer-owned local caption document. Omitting this field selects the built-in caption. |

Windows contrast themes use system colors for the loading client and label. Pages can specify their own background and text styles.

The HTML caption runs in a separate WebView2 surface from the page. Include buttons with `data-dfshell-action="minimize"`, `"maximize"` and `"close"` and accessible names. The optional elements `id="app-title"` and `id="app-icon"` receive the manifest title and icon. Mark drag regions with `data-dfshell-drag` and interactive exclusions with `data-dfshell-no-drag`. Use inline styles, inline markup and data images in the caption document. External resources are restricted. DFShell falls back to the native caption if it cannot initialize the document.

F6 moves focus between the page and the HTML caption. Alt+Space opens the system menu and Alt+F4 closes the window. DFShell saves normal bounds, the display and the maximized state.

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Validation, activation, shortcut creation or normal close succeeded. |
| 2 | Invalid command or manifest. |
| 3 | Runtime, storage or shortcut write failure. |
| 4 | Backend failure. |
| 5 | Window or navigation failure. |
