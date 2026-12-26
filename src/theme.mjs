import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

export async function systemTheme() {
  try {
    const { stdout } = await run('reg', ['query',
      'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize',
      '/v', 'AppsUseLightTheme'], { windowsHide: true, timeout: 3000 });
    return /AppsUseLightTheme\s+REG_DWORD\s+0x1\b/i.test(stdout) ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export async function resolvedTheme(setting) {
  return setting === 'system' ? systemTheme() : setting === 'light' ? 'light' : 'dark';
}
