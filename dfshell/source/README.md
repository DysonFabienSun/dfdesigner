# DFShell

DFShell gives a local web app its own Windows 11 window, taskbar identity and isolated WebView2 profile. Point a pinned DFShell executable at a JSON manifest. DFShell can start and supervise the app's backend or attach to a server that is already running.

## Quickstart

Install the [Microsoft Edge WebView2 Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) and make Python 3 and Node.js available on PATH. Extract the Windows x64 ZIP. From the extracted directory, run the example you want in PowerShell.

```powershell
Start-Process ./dfshell.exe -ArgumentList '--check','examples/python/app.json' -Wait -PassThru
Start-Process ./dfshell.exe -ArgumentList 'examples/python/app.json' -Wait

Start-Process ./dfshell.exe -ArgumentList '--check','examples/node/app.json' -Wait -PassThru
Start-Process ./dfshell.exe -ArgumentList 'examples/node/app.json' -Wait
```

A validation exit code of 0 means the manifest passed. The examples listen on ports 17671 and 17672 and start in managed mode. Each opens a page with a profile-local visit counter. Closing the window stops that example's server. The [Python](examples/python/README.md) and [Node.js](examples/node/README.md) instructions also cover attach mode.

Launch manifests you trust. A managed manifest can run a local program with your user permissions.

- [Manifest fields and exit codes](docs/manifest.md)
- [Pinning, shortcuts and installer integration](docs/pinning.md)
- [Window verification](docs/window-qa.md)
- [Product behavior](SPEC.md) and [contributing](CONTRIBUTING.md)

Available under either [MIT](LICENSE-MIT) or [Apache 2.0](LICENSE-APACHE), at your option.
