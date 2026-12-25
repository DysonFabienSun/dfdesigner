import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HOST = '127.0.0.1';
const REPO_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOCAL_CONFIG = path.join(REPO_DIR, 'config.local.json');
const localAppData = process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || '.', 'AppData', 'Local');
const defaultConfig = {
  dataDir: path.join(localAppData, 'DFDesigner'),
  dfshell: path.join(REPO_DIR, 'dfshell', 'dfshell.exe'),
  browser: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  port: 47800,
};
const keys = new Set(['dataDir', 'dfshell', 'browser', 'port', 'roots']);
const rootKeys = new Set(['projects', 'gp', 'art']);
function absolute(value, file, key) {
  const isDrivePath = typeof value === 'string' && /^[a-z]:[\\/]/i.test(value);
  const isUncPath = typeof value === 'string' && /^\\\\/.test(value);
  if (!isDrivePath && !isUncPath) throw new Error(`Invalid ${key} in ${file}: expected an absolute path.`);
  return path.resolve(value);
}
export async function parseLocalConfig(file) {
  let text;
  try {
    text = await readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  let config;
  try {
    config = JSON.parse(text);
  } catch (error) {
    throw new Error(`Invalid JSON in ${file}: ${error.message}`);
  }
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error(`Invalid config in ${file}.`);
  for (const key of Object.keys(config)) if (!keys.has(key)) throw new Error(`Unknown key ${key} in ${file}.`);
  for (const key of ['dataDir', 'dfshell', 'browser']) if (key in config) config[key] = absolute(config[key], file, key);
  // The next port up is used for boards.
  if ('port' in config && !(Number.isInteger(config.port) && config.port >= 1024 && config.port <= 65534)) {
    throw new Error(`Invalid port in ${file}: expected a number from 1024 to 65534.`);
  }
  if ('roots' in config) {
    if (!config.roots || typeof config.roots !== 'object' || Array.isArray(config.roots)) throw new Error(`Invalid roots in ${file}.`);
    for (const key of Object.keys(config.roots)) {
      if (!rootKeys.has(key)) throw new Error(`Unknown key roots.${key} in ${file}.`);
      config.roots[key] = absolute(config.roots[key], file, `roots.${key}`);
    }
  }
  return config;
}
let local;
try {
  local = await parseLocalConfig(LOCAL_CONFIG);
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
function port(name, fallback) {
  const value = Number(process.env[name] || fallback);
  if (!Number.isInteger(value) || value < 1 || value > 65535) throw new Error(`Invalid ${name}.`);
  return value;
}
export const PORT = port('DFD_PORT', local?.port ?? defaultConfig.port);
export const BOARD_PORT = port('DFD_BOARD_PORT', PORT + 1);
if (PORT === BOARD_PORT) throw new Error('DFDesigner viewer and board ports must differ.');
export const URL_BASE = `http://${HOST}:${PORT}`;
export const BOARD_URL = `http://${HOST}:${BOARD_PORT}`;
// A copy on another port gets its own window and taskbar button.
export const APP_ID = process.env.DFD_DFSHELL_APP_ID || 'DFS.DFDesigner' + (PORT === defaultConfig.port ? '' : '.Port' + PORT);
export const DATA_DIR = path.resolve(process.env.DFD_DATA_DIR || local?.dataDir || defaultConfig.dataDir);
export const DFSHELL_PATH = path.resolve(process.env.DFD_DFSHELL_PATH || local?.dfshell || defaultConfig.dfshell);
export const BROWSER = path.resolve(process.env.DFD_BROWSER_PATH || local?.browser || defaultConfig.browser);
export async function readRoots() {
  let config;
  try {
    config = JSON.parse(await readFile(path.join(DATA_DIR, 'config.json'), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  return { ...(local?.roots || {}), ...(config?.roots || {}) };
}
export function ensureDataDir() {
  return mkdir(DATA_DIR, { recursive: true });
}
