import path from 'node:path';

export function normalizePath(value) {
  const portable = value.replaceAll('\\', '/');
  const resolved = /^[a-z]:\//i.test(portable)
    ? path.win32.resolve(portable)
    : path.resolve(portable);
  return resolved.replaceAll('\\', '/');
}

function under(absolute, root) {
  const prefix = normalizePath(root).replace(/\/$/, '') + '/';
  if (absolute.toLowerCase().startsWith(prefix.toLowerCase())) {
    return absolute.slice(prefix.length).split('/');
  }
  return [];
}

export function inferGrouping(folder, roots) {
  const absolute = normalizePath(folder);
  const parts = absolute.split('/');
  let project = parts.at(-3) ?? '';
  let subject = '';

  const projectPath = under(absolute, roots.projects);
  const [gpFirst, ...gpRest] = under(absolute, roots.gp);
  const artPath = under(absolute, roots.art);

  if (projectPath.length) {
    const [root] = projectPath;
    project = root.match(/^[\d-]+, Project, (.+) mk\d+$/i)?.[1] ?? root;
    subject = projectPath.slice(1, -1).join('/');
  } else if (gpFirst) {
    project = 'GP';
    subject = (gpFirst.toLowerCase() === 'archive' ? gpRest[0] : gpFirst) ?? '';
  } else if (artPath.length) {
    project = 'DFDesign art';
    const parent = artPath.slice(0, -1);
    if (parent.at(-1)?.toLowerCase() === 'passes') parent.pop();
    subject = parent.join('/');
  }

  return { project, subject, title: parts.at(-1) || parts.at(-2) || 'Pass' };
}
