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

function classify(folder, roots) {
  const absolute = normalizePath(folder);
  const parts = absolute.split('/');
  const title = parts.at(-1) || parts.at(-2) || 'Pass';
  const scratchpad = absolute.match(/^.*?\/Temp\/claude\/[^/]+\/[^/]+\/scratchpad(?=\/|$)/i);
  if (scratchpad) return { root: scratchpad[0], project: 'Scratchpad', subject: '', title };
  const orcaChat = absolute.match(/^.*?\/orca\/chat-scratch\/[^/]+/i);
  if (orcaChat) return { root: orcaChat[0], project: 'Orca chat', subject: '', title };
  let project = parts.at(-3) ?? '';
  let subject = '';
  const pathStyle = /^[a-z]:\//i.test(absolute) ? path.win32 : path;
  let root = pathStyle.dirname(pathStyle.dirname(absolute));

  const projectPath = under(absolute, roots.projects);
  const [gpFirst, ...gpRest] = under(absolute, roots.gp);
  const artPath = under(absolute, roots.art);

  if (projectPath.length) {
    const [projectFolder] = projectPath;
    project = projectFolder.match(/^[\d-]+, Project, (.+) mk\d+$/i)?.[1] ?? projectFolder;
    subject = projectPath.slice(1, -1).join('/');
    root = pathStyle.join(roots.projects, projectFolder);
  } else if (gpFirst) {
    project = 'GP';
    const archived = gpFirst.toLowerCase() === 'archive';
    subject = (archived ? gpRest[0] : gpFirst) ?? '';
    root = pathStyle.join(roots.gp, gpFirst, archived ? subject : '');
  } else if (artPath.length) {
    project = 'DFDesign art';
    const parent = artPath.slice(0, -1);
    if (parent.at(-1)?.toLowerCase() === 'passes') parent.pop();
    subject = parent.join('/');
    root = pathStyle.dirname(normalizePath(roots.art));
  }

  return { root: normalizePath(root), project, subject, title };
}

export function inferGrouping(folder, roots) {
  const { root, ...grouping } = classify(folder, roots);
  return grouping;
}

export function servingRoot(folder, roots) {
  return classify(folder, roots).root;
}
