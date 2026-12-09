import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';

export const HOST = '127.0.0.1';
export const PORT = 47800;
export const BOARD_PORT = 47801;
export const URL_BASE = `http://${HOST}:${PORT}`;
export const BOARD_URL = `http://${HOST}:${BOARD_PORT}`;
export const DATA_DIR = path.resolve(process.env.DFD_DATA_DIR ||
  'D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesigner');
export const EGO_PROFILE = path.resolve(process.env.DFD_EGO_PROFILE ||
  'D:/1. Workflow/2. Resources (for Projects)/DFS/DFDesigner/ego-profile');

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
