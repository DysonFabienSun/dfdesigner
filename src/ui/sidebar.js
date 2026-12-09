import { element, route } from './dom.js';

// Missing or empty passes are kept out of view like hidden ones, until they have files again.
const concealed = (pass, hidden) => hidden.has(pass.id) || pass.missing || pass.empty;

function passRow(pass, context) {
  const { chosen, starred, hidden, update, recent } = context;
  const isStarred = starred.has(pass.id);
  const isHidden = hidden.has(pass.id);
  const row = element('div', 'pass-row');
  row.classList.toggle('missing', pass.missing || pass.empty);
  row.classList.toggle('hidden-pass', isHidden);
  row.classList.toggle('active', chosen === pass.id);
  row.dataset.passId = pass.id;
  const link = element('a', 'pass-link');
  link.href = route(pass.id);
  link.title = recent ? `${pass.title} · ${pass.project}` : pass.title;
  if (chosen === pass.id) link.setAttribute('aria-current', 'page');
  const title = element('span', 'pass-name', pass.title);
  link.append(title);
  if (recent) link.append(element('span', 'recent-project', pass.project));
  if (pass.missing || pass.empty) link.append(element('span', 'missing-label', pass.missing ? 'Missing' : 'Empty'));

  const star = element('button', 'row-action star', isStarred ? '★' : '☆');
  star.title = isStarred ? 'Unstar pass' : 'Star pass';
  star.setAttribute('aria-label', star.title);
  star.setAttribute('aria-pressed', isStarred);
  star.onclick = () => update('starred', pass.id, !isStarred);

  const hide = element('button', 'row-action hide', isHidden ? '↶' : '×');
  hide.title = isHidden ? 'Unhide pass' : 'Hide pass';
  hide.setAttribute('aria-label', hide.title);
  hide.onclick = () => update('hidden', pass.id, !isHidden);
  row.append(link, star, hide);
  return row;
}

function passGroup(parent, passes, project, subject, context) {
  const older = [];
  let recentCount = 0;
  for (const pass of passes) {
    if (concealed(pass, context.hidden)) {
      parent.append(passRow(pass, context));
      continue;
    }
    if (recentCount++ < 3 || context.starred.has(pass.id)) parent.append(passRow(pass, context));
    else older.push(pass);
  }
  if (!older.length) return;
  const key = JSON.stringify([project, subject]);
  const opened = context.expanded.has(key);
  const button = element('button', 'older', `Older (${older.length})`);
  button.dataset.groupKey = key;
  button.setAttribute('aria-expanded', opened);
  button.onclick = () => context.update('expanded', key, !opened);
  parent.append(button);
  if (opened) {
    const section = element('div', 'older-passes');
    section.append(...older.map(pass => passRow(pass, context)));
    parent.append(section);
  }
}

function groupPasses(passes) {
  const projects = new Map();
  for (const pass of passes) {
    if (!projects.has(pass.project)) projects.set(pass.project, new Map());
    const subjects = projects.get(pass.project);
    if (!subjects.has(pass.subject)) subjects.set(pass.subject, []);
    subjects.get(pass.subject).push(pass);
  }
  return projects;
}

export function renderSidebar(passes, state, chosen, showingHidden, update) {
  const scroller = document.querySelector('#pass-navigation');
  const previousScroll = scroller.scrollTop;
  const focused = scroller.contains(document.activeElement) ? document.activeElement : null;
  const row = focused?.closest('.pass-row');
  const action = focused?.classList.contains('row-action') && (focused.classList.contains('star') ? '.star' : '.hide');
  const recentRow = Boolean(row?.closest('.recent'));
  const olderKey = focused?.dataset.groupKey;

  const starred = new Set(state.starred);
  const hidden = new Set(state.hidden);
  const expanded = new Set(state.expanded);
  const context = { chosen, starred, hidden, expanded, update };
  const recent = element('section', 'recent');
  recent.append(element('h2', 'section-label', 'Recent'));
  for (const pass of passes.filter(pass => !concealed(pass, hidden)).slice(0, 10)) {
    recent.append(passRow(pass, { ...context, recent: true }));
  }

  const tree = element('div', 'pass-tree');
  for (const [project, subjects] of groupPasses(passes.filter(pass => showingHidden || !concealed(pass, hidden)))) {
    const section = element('section', 'project');
    section.append(element('h2', 'project-title', project));
    for (const [subject, entries] of subjects) {
      const parent = subject ? element('section', 'subject') : section;
      if (subject) {
        parent.append(element('h3', 'subject-title', subject));
        section.append(parent);
      }
      passGroup(parent, entries, project, subject, context);
    }
    tree.append(section);
  }
  scroller.replaceChildren(recent, tree);
  scroller.scrollTop = previousScroll;
  if (row) {
    const replacement = [...scroller.querySelectorAll('.pass-row')].find(candidate =>
      candidate.dataset.passId === row.dataset.passId && Boolean(candidate.closest('.recent')) === recentRow);
    replacement?.querySelector(action || '.pass-link')?.focus({ preventScroll: true });
  } else if (olderKey) {
    [...scroller.querySelectorAll('.older')].find(button => button.dataset.groupKey === olderKey)
      ?.focus({ preventScroll: true });
  }
}
