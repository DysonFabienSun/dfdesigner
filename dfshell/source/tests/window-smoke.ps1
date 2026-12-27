function Test-M2Window([string] $Stage) {
    Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class SmokeWindow {
    [DllImport("user32.dll")] public static extern int GetWindowLongW(IntPtr window, int index);
    [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr window);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr window);
}
"@
    $exe = Join-Path $Stage 'dfshell.exe'
    $example = Join-Path $Stage 'examples/python'
    $output = (New-Item -ItemType Directory -Path (Join-Path $root 'recovery')).FullName
    $port = Free-Port
    $id = "SM.R$([guid]::NewGuid().ToString('N').Substring(0,8))"
    $backend = @{ program='python.exe'; cwd=$example; args=@('server.py', "$port", '--managed', '--evidence', $output); readyPath='/ready' }
    $path = Write-Manifest $output $id $port 'invalid-caption' $backend
    $manifest = Get-Content $path -Raw | ConvertFrom-Json -AsHashtable
    $manifest.window = @{ titleBar='html'; titleBarFile='bad.html' }
    '<!doctype html><title>Incomplete title bar fixture</title>' | Set-Content (Join-Path $output 'bad.html')
    $manifest | ConvertTo-Json -Depth 5 | Set-Content $path
    $app = Start-Owned $exe @($path) $root
    Wait-Marker $output 'invalid-caption' '1'
    Close-App $app
    $key = ([Convert]::ToHexString([Text.Encoding]::ASCII.GetBytes($id))).ToLowerInvariant()
    $log = Join-Path $manifest.storageDir "$key/logs/host.log"
    Assert ((Get-Content $log -Raw) -match 'native title bar used') 'Invalid caption did not fall back'
    Write-Output 'Invalid custom caption fell back to native and the page rendered.'

    $port = Free-Port
    $backend.args[1] = "$port"
    $manifest = Write-Manifest $output ($id + 'F') $port 'forged' $backend
    $forged = Get-Content $manifest -Raw | ConvertFrom-Json -AsHashtable
    $forged.window = @{ titleBar='html' }
    $forged | ConvertTo-Json -Depth 5 | Set-Content $manifest
    $app = Start-Owned $exe @($manifest) $root @{ DFSHELL_TEST_FORGED_CAPTION='1' }
    Wait-Marker $output 'forged' '1'
    Wait-Until {
        $app.Refresh()
        $app.MainWindowHandle -ne 0 -and (([SmokeWindow]::GetWindowLongW($app.MainWindowHandle,-16) -band 0xc00000) -eq 0)
    } 'HTML title bar did not activate'
    Start-Sleep -Milliseconds 250
    Assert (!$app.HasExited -and ![SmokeWindow]::IsZoomed($app.MainWindowHandle) -and ![SmokeWindow]::IsIconic($app.MainWindowHandle)) 'Forged content message changed the host window'
    Close-App $app
    Write-Output 'App content could not invoke the HTML caption actions.'

    $port = Free-Port
    $backend.args[1] = "$port"
    $id += 'R'
    $manifest = Write-Manifest $output $id $port 'crash' $backend
    $process = Start-Owned $exe @($manifest) $root @{ DFSHELL_TEST_CRASH_RENDERER='1' } -Redirect
    Expect-Exit $process 5 'Renderer failure'
    Assert ($process.StandardError.ReadToEnd() -match 'renderer or browser exited') 'Renderer failure omitted guidance'
    $backendPid = [int](Get-Content (Join-Path $output 'pid.txt'))
    Assert (!(Get-Process -Id $backendPid -ErrorAction SilentlyContinue)) 'Renderer failure left a managed backend'
    $manifest = Write-Manifest $output $id $port 'after-crash' $backend
    $app = Start-Owned $exe @($manifest) $root
    Wait-Until { Test-Path (Join-Path $output 'after-crash.txt') } 'App did not reload after renderer failure'
    Close-App $app
    Write-Output 'A real WebView2 renderer crash returned 5, stopped the managed job, and the next launch rendered.'

    $port = Free-Port
    $fixture = Join-Path $PSScriptRoot 'retry-fixture.py'
    $server = Start-Owned (Get-Command python.exe).Source @($fixture, "$port", $output) $root
    $path = Write-Manifest $output ($id + 'A') $port 'retry' @{ mode='attach'; readyPath='/ready' }
    $retry = Get-Content $path -Raw | ConvertFrom-Json -AsHashtable
    $retry.url = "http://127.0.0.1:$port/"
    $retry | ConvertTo-Json -Depth 5 | Set-Content $path
    $app = Start-Owned $exe @($path) $root @{ DFSHELL_TEST_RETRY='1' }
    Wait-Until { Test-Path (Join-Path $output 'retried.txt') } 'Attach navigation did not retry'
    Assert (Test-Path (Join-Path $output 'first-503.txt')) 'Retry test did not exercise the first navigation failure'
    Close-App $app
    Assert (!$server.HasExited) 'Attached server exited after retry and close'
    $server.StandardInput.Close()
    Expect-Exit $server 0 'Retry fixture shutdown'
    Write-Output 'Attach retried an initial HTTP 503, rendered and retained the original server PID.'

    $port = Free-Port
    $backend.args[1] = "$port"
    $manifest = Write-Manifest $output ($id + 'C') $port 'concurrent' $backend
    $first = Start-Owned $exe @($manifest) $root
    $second = Start-Owned $exe @($manifest) $root
    Wait-Marker $output 'concurrent' '1'
    Wait-Until { $first.HasExited -or $second.HasExited } 'Racing invocation did not activate existing host'
    $primary, $activation = if ($first.HasExited) { $second, $first } else { $first, $second }
    Expect-Exit $activation 0 'Racing activation'
    Assert (!$primary.HasExited) 'Racing launch lost both hosts'
    Close-App $primary
    Write-Output 'Concurrent startup resolved to one host with a successful activation.'
}
