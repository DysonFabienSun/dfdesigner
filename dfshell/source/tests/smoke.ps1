[CmdletBinding()]
param(
    [ValidateSet(1, 2)] [int] $Milestone = 1,
    [string] $Exe = 'target/debug/dfshell.exe',
    [switch] $SkipDesktop
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$repo = Split-Path $PSScriptRoot
. "$PSScriptRoot/window-smoke.ps1"

$root = (New-Item -ItemType Directory -Force -Path (Join-Path $repo ".scratch/2026-12-14-001-host-qa/smoke-$([guid]::NewGuid().ToString('N').Substring(0,8))")).FullName
$owned = [Collections.Generic.List[Diagnostics.Process]]::new()
$original = (Resolve-Path -LiteralPath $Exe).Path

function Assert([bool] $Condition, [string] $Message) {
    if (!$Condition) { throw $Message }
}

function Wait-Until([scriptblock] $Condition, [string] $Message, [int] $Seconds = 20) {
    $deadline = [Diagnostics.Stopwatch]::StartNew()
    while ($deadline.Elapsed.TotalSeconds -lt $Seconds) {
        if (& $Condition) { return }
        Start-Sleep -Milliseconds 50
    }
    throw $Message
}

function Free-Port {
    $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
    $listener.Start()
    try { return $listener.LocalEndpoint.Port } finally { $listener.Stop() }
}

function Start-Owned([string] $File, [string[]] $Arguments, [string] $Directory, [hashtable] $Environment = @{}, [switch] $Redirect) {
    $start = [Diagnostics.ProcessStartInfo]::new($File)
    $start.WorkingDirectory = $Directory
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.Environment["DFSHELL_TEST_HEADLESS_ERRORS"] = "1"
    $start.RedirectStandardInput = $true
    $start.RedirectStandardError = $Redirect
    foreach ($argument in $Arguments) { $start.ArgumentList.Add($argument) }
    foreach ($key in $Environment.Keys) { $start.Environment[$key] = $Environment[$key] }
    $process = [Diagnostics.Process]::Start($start)
    $owned.Add($process)
    return $process
}

function Expect-Exit($Process, [int] $Code, [string] $What) {
    Assert ($Process.WaitForExit(10000)) "$What did not exit"
    Assert ($Process.ExitCode -eq $Code) "$What exited $($Process.ExitCode), expected $Code"
}

function Close-App($Process) {
    $Process.Refresh()
    Assert ($Process.CloseMainWindow()) "Could not close DFShell PID $($Process.Id)"
    Expect-Exit $Process 0 'Closing DFShell'
}

function Write-Manifest([string] $Directory, [string] $Id, [int] $Port, [string] $Run, [hashtable] $Backend, [string] $File = "$Run.json") {
    $manifest = @{
        version = 1
        id = $Id
        title = "DFShell smoke $Id"
        url = "http://127.0.0.1:$Port/?run=$Run"
        backend = $Backend
        storageDir = (Join-Path $root 'data')
    }
    $path = Join-Path $Directory $File
    $manifest | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $path
    return $path
}

function Wait-Marker([string] $Directory, [string] $Run, [string] $Count) {
    $marker = Join-Path $Directory "$Run.txt"
    Wait-Until { (Test-Path -LiteralPath $marker) -and ((Get-Content -LiteralPath $marker -Raw) -eq $Count) } "Missing marker $marker with count $Count"
}

function Test-Staged([string] $Stage, [string] $Example) {
    $exe = Join-Path $Stage 'dfshell.exe'
    $appDir = Join-Path $Stage "examples/$Example"
    $evidence = (New-Item -ItemType Directory -Path (Join-Path $appDir 'evidence')).FullName
    $backendFile = if ($Example -eq 'python') { 'server.py' } else { 'server.cjs' }
    $program = (Get-Command "$Example.exe" -ErrorAction Stop).Source
    $runPrefix = [guid]::NewGuid().ToString('N').Substring(0,8)
    $id = "SM.M$runPrefix"
    $port = Free-Port
    $backend = @{
        program = $program
        args = @($backendFile, "$port", '--managed', '--evidence', $evidence)
        readyPath = '/ready'
    }
    $manifest = Write-Manifest $appDir $id $port 'managed' $backend
    $app = Start-Owned $exe @($manifest) $root
    Wait-Marker $evidence 'managed' '1'
    $backendPid = [int](Get-Content (Join-Path $evidence 'pid.txt'))
    $process = Get-Process -Id $backendPid
    $duplicate = Start-Owned $exe @($manifest) $root
    Expect-Exit $duplicate 0 'Duplicate activation'
    Assert ([int](Get-Content (Join-Path $evidence 'pid.txt')) -eq $backendPid) 'Duplicate launched a backend'
    Close-App $app
    Assert ($process.WaitForExit(4000)) 'Managed backend survived close'

    $port = Free-Port
    $server = Start-Owned $program @($backendFile, "$port", '--managed', '--evidence', $evidence) $appDir
    $attach = @{ mode = 'attach'; readyPath = '/ready' }
    $a = Write-Manifest $appDir "SM.A$runPrefix" $port 'attach-a' $attach
    $b = Write-Manifest $appDir "SM.B$runPrefix" $port 'attach-b' $attach
    $appA = Start-Owned $exe @($a) $root
    $appB = Start-Owned $exe @($b) $root
    Wait-Marker $evidence 'attach-a' '1'
    Wait-Marker $evidence 'attach-b' '1'
    Close-App $appA
    Close-App $appB
    Assert (!$server.HasExited) 'Attached server exited on window close'
    $relaunch = Write-Manifest $appDir "SM.A$runPrefix" $port 'attach-restart' $attach
    $appA = Start-Owned $exe @($relaunch) $root
    Wait-Marker $evidence 'attach-restart' '2'
    Close-App $appA
    Assert (!$server.HasExited) 'Attached server exited on restarted window close'

    $busy = Write-Manifest $appDir "SM.C$runPrefix" $port 'busy' $backend
    $failure = Start-Owned $exe @($busy) $root @{ DFSHELL_TEST_HEADLESS_ERRORS = '1' } -Redirect
    Expect-Exit $failure 4 'Busy managed port'
    Assert ($failure.StandardError.ReadToEnd() -match 'unavailable') 'Busy error omitted guidance'
    Assert (!$server.HasExited) 'Unrelated listener exited'
    $server.StandardInput.Close()
    Expect-Exit $server 0 'Fixture shutdown'

    Write-Output "$Example managed and attach in $Stage passed. Verified page, duplicate activation, backend cleanup, attach PID, cookie isolation and restart persistence."
}
function Test-ExternalClick([string] $Stage) {
    $exe = Join-Path $Stage 'dfshell.exe'
    $appDir = Join-Path $Stage 'examples/python'
    $port = Free-Port

    $record = Join-Path $root 'opened.txt'
    $manifest = Write-Manifest $appDir "SM.L$([guid]::NewGuid().ToString('N').Substring(0,8))" $port 'links' @{
        program = 'python.exe'
        args = @('server.py', "$port", '--managed')
        readyPath = '/ready'
    }
    $app = Start-Owned $exe @($manifest) $root @{
        DFSHELL_TEST_CLICK = '1'
        DFSHELL_TEST_OPEN_LOG = $record
    }
    try {
        Wait-Until { (Test-Path $record) -and (Get-Item $record).Length -gt 0 } 'Trusted click did not reach recorder'
        Start-Sleep -Milliseconds 250
        $opened = @(Get-Content $record)
        Assert ($opened.Count -eq 1 -and $opened[0] -eq 'https://example.com/') 'Expected exactly one recorded external URL'
        Write-Output "Trusted WebView2 click recorded $($opened[0]). Scripted click and popup recorded nothing."
    } finally {

        Close-App $app
    }
}

function Test-Failures([string] $Stage) {
    $exe = Join-Path $Stage 'dfshell.exe'
    $path = Join-Path $root 'failure cases'
    New-Item -ItemType Directory -Path $path | Out-Null
    $id = "SM.F$([guid]::NewGuid().ToString('N').Substring(0,8))"
    $port = Free-Port
    $manifest = Write-Manifest $path $id $port 'failure' @{ mode = 'attach' }
    foreach ($seam in 'DFSHELL_TEST_MISSING_RUNTIME', 'DFSHELL_TEST_DENY_STORAGE') {
        $process = Start-Owned $exe @($manifest) $root @{ DFSHELL_TEST_HEADLESS_ERRORS = '1'; $seam = '1' } -Redirect
        Expect-Exit $process 3 $seam
        $errorText = $process.StandardError.ReadToEnd()
        $expected = if ($seam -like '*RUNTIME') { 'developer.microsoft.com/microsoft-edge/webview2' } else { 'storage.*profile' }
        Assert ($errorText -match $expected) "$seam omitted guidance: $errorText"
        Assert (!(Get-ChildItem (Join-Path $root 'data') -Filter (([Convert]::ToHexString([Text.Encoding]::ASCII.GetBytes($id))).ToLowerInvariant() ) -ErrorAction SilentlyContinue)) 'Failure seam wrote configured storage'
        Assert (!(Test-Path (Join-Path $path '.dfshell'))) 'Failure seam wrote adjacent fallback storage'
        Write-Output "$seam returned exit 3 with guidance: $errorText"
    }
    $pidFile = Join-Path $path 'failed-pid.txt'
    $python = (Get-Command python.exe).Source
    $backend = @{
        program = $python
        args = @('-c', 'import os, pathlib, sys, time; pathlib.Path(sys.argv[1]).write_text(str(os.getpid())); time.sleep(60)', $pidFile)
        timeoutMs = 1200
    }
    $manifest = Write-Manifest $path $id (Free-Port) 'timeout' $backend
    $process = Start-Owned $exe @($manifest) $root @{ DFSHELL_TEST_HEADLESS_ERRORS = '1' } -Redirect
    Wait-Until { (Test-Path $pidFile) -and ((Get-Item $pidFile).Length -gt 0) } 'Failed backend never started'
    $managed = Get-Process -Id ([int](Get-Content $pidFile))
    Expect-Exit $process 4 'Timed out backend'
    Assert ($process.StandardError.ReadToEnd() -match 'did not return HTTP 2xx') 'Timeout omitted guidance'
    Assert ($managed.WaitForExit(3000)) 'Timed out managed backend survived'
    Write-Output 'Failed startup closed its managed backend job.'
}

try {
    $stageShared = & "$repo/packaging/stage.ps1" -Exe $original -Destination "$root/shared kit" -Version '0.1.0' -Layout Shared
    $stageBundled = & "$repo/packaging/stage.ps1" -Exe $original -Destination "$root/bundled kit" -Version '0.1.0' -Layout Bundled
    $pinned = Join-Path $stageShared 'dfshell.exe'
    $before = (Get-FileHash $pinned).Hash
    $next = & "$repo/packaging/stage.ps1" -Exe $original -Destination "$root/shared kit" -Version '0.1.1' -Layout Shared
    Assert ($next -ne $stageShared -and ((Get-FileHash $pinned).Hash -eq $before)) 'Staging next version changed the pinned binary'
    foreach ($stage in $stageShared, $stageBundled) {
        $exe = Join-Path $stage 'dfshell.exe'
        foreach ($example in 'python', 'node') {
            $appDir = Join-Path $stage "examples/$example"
            $process = Start-Owned $exe @('--check', (Join-Path $appDir 'app.json')) $root
            Expect-Exit $process 0 "$example --check"
            Assert (!(Test-Path (Join-Path $appDir '.dfshell'))) '--check wrote storage'
        }
    }
    '{"version":2,"id":"Smoke.Version","title":"Unsupported","url":"http://127.0.0.1:80/","backend":{"mode":"attach"}}' | Set-Content "$root/unsupported.json"
    $invalid = Start-Owned $pinned @('--check', "$root/unsupported.json") $root
    Expect-Exit $invalid 2 'Unsupported manifest version'

    if ($SkipDesktop -or ![Environment]::UserInteractive) {
        Write-Output 'SKIPPED desktop checks: interactive Windows desktop unavailable or explicitly skipped.'
    } else {
        foreach ($stage in $stageShared, $stageBundled) {
            foreach ($example in 'python', 'node') { Test-Staged $stage $example }
        }
        Test-Failures $stageShared
        Test-ExternalClick $stageShared
        if ($Milestone -eq 2) { Test-M2Window $stageShared }
    }
    Write-Output "Milestone $Milestone smoke evidence in $root"
} finally {
    foreach ($process in $owned) {
        if ($process.HasExited) { continue }
        $process.StandardInput.Close()
        [void] $process.CloseMainWindow()
        if (!$process.WaitForExit(2500)) {
            $process.Kill()
            [void] $process.WaitForExit(5000)
        }
    }
}
