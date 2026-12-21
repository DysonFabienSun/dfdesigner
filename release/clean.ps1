param([string]$Stage)
$ErrorActionPreference = 'Stop'
if (!(Test-Path "$Stage/ADAPT.md") -or (Test-Path "$Stage/.git")) { throw 'Expected a staged export' }
function Update-ExportText($file, $pattern, $replacement) {
    $path = Join-Path $Stage $file
    $text = [IO.File]::ReadAllText($path)
    if ($text -cnotmatch $pattern) { throw "Review $file before exporting" }
    [IO.File]::WriteAllText($path, ($text -creplace $pattern,$replacement))
}
Update-ExportText src/config.mjs "'D:/1\. Workflow/[^']+/DFDesigner'" "path.join(process.env.LOCALAPPDATA, 'DFDesigner')"
Update-ExportText src/config.mjs "((projects|gp|art): )'[^']+'" '$1path.join(DATA_DIR, ''roots'', ''$2'')'
Update-ExportText src/dfshell.mjs "const defaultHost = .*?;" "const defaultHost = fileURLToPath(new URL('../dfshell/dfshell.exe', import.meta.url));"
Update-ExportText src/ego.mjs "'.*ego.exe'" "'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'"
Update-ExportText src/capture.mjs 'Headless Ego' 'Headless browser'
Update-ExportText assets/icon/SOURCE.md ' with .*build-icons.*' '.'
Update-ExportText skills/dfdesigner/SKILL.md 'the app.s Orca project icon with .*?\.png"' 'a project icon with `dfd project <Name> --icon "C:/path/to/icon.png"'
Update-ExportText skills/dfdesigner/SKILL.md 'Use `dfd` if .*?repository\.' 'Resolve the real path of this skill directory through any junction. For every `dfd` command use `node "<real skill directory>/../../bin/dfd.mjs"` unless `dfd` already points to this installation.'
Update-ExportText skills/dfdesigner/SKILL.md 'point them to the DFDesigner' 'use `dfd open` or, if installed, the DFDesigner'
Update-ExportText README.md '## Run' '## Run

**First setup** — Give [ADAPT.md](ADAPT.md) to your coding agent.'
Update-ExportText README.md 'Ego Lite at .*? supplies' 'Microsoft Edge supplies'
Update-ExportText README.md 'shared pin at .*?\. On another' 'bundled `dfshell/dfshell.exe`. On another'
Update-ExportText README.md 'stores data under .*? by default' 'stores data under `%LOCALAPPDATA%/DFDesigner` by default'
foreach ($file in 'README.md','SPEC.md') { Update-ExportText $file 'the owner.s main Ego browser' 'Microsoft Edge' }
