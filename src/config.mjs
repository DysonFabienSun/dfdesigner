import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';

export const HOST = '127.0.0.1';
function port(name, defaultPort) {
  const value = Number(process.env[name] ?? defaultPort);
  if (!Number.isInteger(value) || value < 1 || value > 65535) throw new Error(`Invalid ${name}.`);
  return value;
}

export const PORT = port('DFD_PORT', 47800);
export const BOARD_PORT = port('DFD_BOARD_PORT', 47801);
if (PORT === BOARD_PORT) throw new Error('DFDesigner viewer and board ports must differ.');
export const URL_BASE = `http://${HOST}:${PORT}`;
export const BOARD_URL = `http://${HOST}:${BOARD_PORT}`;
export const DATA_DIR = path.resolve(process.env.DFD_DATA_DIR ||
  'D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesigner');

const defaultRoots = {
  projects: 'E:/1. Workflow/1. Projects-II',
  gp: 'D:/2. Library/GP',
  art: 'D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesign/art',
};

export async function readRoots() {
  let config;
  try {
    config = JSON.parse(await readFile(path.join(DATA_DIR, 'config.json'), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  return { ...defaultRoots, ...config?.roots };
}

export function ensureDataDir() {
  return mkdir(DATA_DIR, { recursive: true });
}
