# DFShell Python example

Install Microsoft Edge WebView2 Evergreen Runtime and put python.exe on PATH. Use a pinned DFShell executable. Run these commands from this example directory.

```powershell
& 'C:\Tools\DFShell\0.1.0\dfshell.exe' --check ./app.json
& 'C:\Tools\DFShell\0.1.0\dfshell.exe' ./app.json
```

DFShell starts the server on port 17671 and stops it when you close the window. If the port is occupied, update the URL and the port argument to use a free loopback port.

For attach mode, start `python server.py 17671` in a separate terminal and replace the manifest's backend object with `{"mode":"attach","readyPath":"/ready"}`. The server stays running after the window closes.
