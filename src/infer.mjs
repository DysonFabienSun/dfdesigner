import path from 'node:path';
import { APPS, appFor } from './ui/names.js';

export function normalizePath(value) {
  const portable = value.replaceAll('\\', '/');
  const resolved = /^[a-z]:\//i.test(portable)
    ? path.win32.resolve(portable)
    : path.resolve(portable);
  return resolved.replaceAll('\\', '/');
}

function under(absolute, root) {
  if (!root) return [];
  const prefix = normalizePath(root).replace(/\/$/, '') + '/';
  if (absolute.toLowerCase().startsWith(prefix.toLowerCase())) {
    return absolute.slice(prefix.length).split('/');
  }
  return [];
}
function stripDatePrefix(name) {
  return name.replace(/^\d{4}-\d{1,2}-\d{1,2}[-_ ](?=.)/s, '');
}

function projectSubject(segments) {
  return segments.slice(segments[0]?.toLowerCase() === '.scratch' ? 1 : 0, -1).join('/');
}

function classify(folder, roots, apps) {
  const folderApp = name => {
    const app = appFor(name, apps);
    return app === 'video' ? '' : app;
  };
  const absolute = normalizePath(folder);
  const parts = absolute.split('/');
  const title = stripDatePrefix(parts.at(-1) || parts.at(-2) || 'Pass');
  const scratchpad = absolute.match(/^.*?\/Temp\/claude\/[^/]+\/[^/]+\/scratchpad(?=\/|$)/i);
  if (scratchpad) return { root: scratchpad[0], project: 'Scratchpad', subject: '', title, app: '' };
  const orcaChat = absolute.match(/^.*?\/orca\/chat-scratch\/[^/]+/i);
  if (orcaChat) return { root: orcaChat[0], project: 'Orca chat', subject: '', title, app: '' };
  let project = parts.at(-3) ?? '';
  let subject = '';
  let app = '';
  const pathStyle = /^[a-z]:\//i.test(absolute) ? path.win32 : path;
  let root = pathStyle.dirname(pathStyle.dirname(absolute));

  const projectPath = under(absolute, roots.projects);
  const [gpFirst, ...gpRest] = under(absolute, roots.gp);
  const artPath = under(absolute, roots.art);

  if (projectPath.length) {
    const [projectFolder] = projectPath;
    project = projectFolder.match(/^[\d-]+, Project, (.+) mk\d+$/i)?.[1] ?? projectFolder;
    app = folderApp(project);
    subject = projectSubject(projectPath.slice(1));
    root = pathStyle.join(roots.projects, projectFolder);
  } else if (gpFirst) {
    project = 'GP';
    const archived = gpFirst.toLowerCase() === 'archive';
    subject = (archived ? gpRest[0] : gpFirst) ?? '';
    root = pathStyle.join(roots.gp, gpFirst, archived ? subject : '');
  } else if (artPath.length) {
    const parent = artPath.slice(0, -1);
    if (parent.at(-1)?.toLowerCase() === 'passes') parent.pop();
    const [kind = '', appFolder = ''] = parent;
    const section = kind.toLowerCase() === 'icon-themes' ? 'Icon' : kind.toLowerCase() === 'app-themes' ? 'UI' : '';
    const owner = section ? folderApp(appFolder) : '';
    app = owner || 'dfdesign';
    subject = owner ? section : parent.join('/');
    root = pathStyle.dirname(normalizePath(roots.art));
  } else {
    const worktree = parts.findIndex((part, index) => index < parts.length - 1 && /-wt$/i.test(part));
    if (worktree !== -1) {
      const branch = parts.slice(0, worktree + 2).join('/');
      project = parts[worktree].slice(0, -3);
      app = folderApp(project);
      subject = projectSubject(parts.slice(worktree + 2));
      // A nested pass can already have a serving root inside the branch.
      if (normalizePath(root).length < branch.length) root = branch;
    } else {
      const owner = parts.slice(0, -1).findLastIndex(part => folderApp(part));
      if (owner !== -1) {
        app = folderApp(parts[owner]);
        if (owner < parts.length - 3 && project.toLowerCase() !== '.scratch') subject = project;
      }
    }
  }

  return {
    root: normalizePath(root), project: apps[app]?.name ?? project,
    subject: subject.split('/').map(stripDatePrefix).join('/'), title, app,
  };
}

export function inferGrouping(folder, roots, apps = APPS) {
  const { root, ...grouping } = classify(folder, roots, apps);
  return grouping;
}

export function servingRoot(folder, roots) {
  return classify(folder, roots, APPS).root;
}
