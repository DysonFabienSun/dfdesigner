import { execFile } from 'node:child_process';
import { appendFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const script = fileURLToPath(new URL('./share-clipboard.ps1', import.meta.url));

export async function copyShared(target, format, signal) {
  const log = process.env.DFD_EXTERNAL_OPEN_LOG;
  if (log) return appendFile(log, JSON.stringify({ clipboard: format === 'png' ? 'image' : 'file', path: target }) + '\n');
  if (process.platform !== 'win32') throw new Error('Clipboard export is available on Windows.');
  const executable = path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe');
  await run(executable, ['-NoProfile', '-NonInteractive', '-Sta', '-ExecutionPolicy', 'Bypass', '-File', script, '-Target', target, '-Format', format],
    { windowsHide: true, timeout: 10000, signal });
}
