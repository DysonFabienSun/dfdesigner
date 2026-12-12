import path from 'node:path';
import { readJson } from './storage.mjs';
import { APPS } from './ui/names.js';

function projectsFile(dataDir) {
  return path.join(dataDir, 'projects.json');
}

function readProjects(dataDir) {
  return readJson(projectsFile(dataDir), { projects: {} });
}

export async function readApps(dataDir) {
  const { projects } = await readProjects(dataDir);
  const apps = new Map(Object.entries(APPS));
  for (const [name, project] of Object.entries(projects)) {
    const builtIn = Object.entries(APPS).find(([key, app]) => key === name || app.name.toLowerCase() === name);
    apps.set(builtIn?.[0] ?? name, project);
  }
  return Object.fromEntries(apps);
}
