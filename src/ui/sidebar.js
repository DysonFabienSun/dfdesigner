import { element, route } from './dom.js';
import { ago, displayName, subjectName } from './names.js';

// Missing or empty passes are kept out of view like hidden ones, until they have files again.
const concealed = (pass, hidden) => hidden.has(pass.id) || pass.missing || pass.empty;

function setProjectColours(node, { colour, ground }) {
  if (colour) node.style.setProperty('--project-colour', colour);
  if (ground) node.style.setProperty('--project-ground', ground);
}

function passRow(pass, context) {
  const { chosen, starred, hidden, update, recent, now } = context;
  const isStarred = starred.has(pass.id);
  const isHidden = hidden.has(pass.id);
  const row = element('div', 'pass-row');
  row.classList.toggle('missing', pass.missing || pass.empty);
  row.classList.toggle('hidden-pass', isHidden);
  row.classList.toggle('active', chosen === pass.id);
  row.dataset.passId = pass.id;
  const link = element('a', 'pass-link');
  link.href = route(pass.id);
  link.title = `${pass.path.split(/[\\/]/).at(-1) || pass.title} · ${pass.project}`;
  if (chosen === pass.id) link.setAttribute('aria-current', 'page');
  if (recent) {
    setProjectColours(row, pass);
    link.append(element('span', 'recent-square'));
  }
  const { text, tag } = displayName(pass.title);
  link.append(element('span', 'pass-name', text));
  if (recent) link.append(element('span', 'recent-project', pass.project));
  if (pass.missing || pass.empty) link.append(element('span', 'missing-label', pass.missing ? 'Missing' : 'Empty'));
  if (tag) link.append(element('span', 'pass-tag', tag));

  const star = element('button', 'row-action star', isStarred ? '★' : '☆');
  star.title = isStarred ? 'Unstar pass' : 'Star pass';
  star.setAttribute('aria-label', star.title);
  star.setAttribute('aria-pressed', isStarred);
  star.onclick = () => update('starred', pass.id, !isStarred);

  const hide = element('button', 'row-action hide', isHidden ? '↶' : '×');
  hide.title = isHidden ? 'Unhide pass' : 'Hide pass';
  hide.setAttribute('aria-label', hide.title);
  hide.onclick = () => update('hidden', pass.id, !isHidden);
  const slot = element('div', 'row-slot');
  const metadata = element('span', 'row-meta');
  if (isStarred) {
    const mark = element('span', 'row-starred', '★');
    mark.setAttribute('aria-hidden', 'true');
    metadata.append(mark);
  }
  if (!recent) metadata.append(element('span', 'pass-age', ago(pass.lastShownAt, now)));
  const actions = element('div', 'row-actions');
  actions.append(star, hide);
  slot.append(metadata, actions);
  row.append(link, slot);
  return row;
}

const DAY = 24 * 60 * 60 * 1000;

const bands = [
  { label: 'Last 24 hours', limit: DAY },
  { label: 'This week', limit: 7 * DAY },
  { label: 'Earlier', limit: Infinity },
];

function groupBy(passes, field) {
  const groups = new Map();
  for (const pass of passes) {
    const key = pass[field];
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(pass);
  }
  return groups;
}

function renderProject(project, passes, defaultOpen, context, collapsed, expanded) {
  const key = 'project:' + project;
  const open = expanded.has(key) || (!collapsed.has(key) && defaultOpen);
  const section = element('section', 'project');
  section.classList.toggle('project-open', open);
  setProjectColours(section, passes[0]);

  const toggle = element('button', 'project-toggle');
  toggle.type = 'button';
  toggle.dataset.projectKey = key;
  toggle.setAttribute('aria-expanded', open);
  const icon = passes[0].icon
    ? element('img', 'project-icon')
    : element('span', 'project-icon project-initial', [...project][0]?.toUpperCase());
  if (passes[0].icon) {
    icon.src = passes[0].icon;
    icon.alt = '';
    icon.draggable = false;
    icon.width = 16;
    icon.height = 16;
  } else {
    icon.setAttribute('aria-hidden', 'true');
  }
  toggle.append(
    icon,
    element('span', 'project-name', project),
    element('span', 'project-meta', `${passes.length} · ${ago(passes[0].lastShownAt, context.now)}`),
  );
  toggle.onclick = () => {
    // A project can change bands while retaining a previous preference.
    if (defaultOpen && expanded.has(key)) context.update('expanded', key, false);
    if (!defaultOpen && collapsed.has(key)) context.update('collapsed', key, false);
    context.update(defaultOpen ? 'collapsed' : 'expanded', key, defaultOpen === open);
  };
  section.append(toggle);

  if (!open) {
    const peek = passes.find(pass => pass.id === context.chosen) ?? passes[0];
    const starred = passes.filter(pass => pass !== peek && context.starred.has(pass.id));
    section.append(...[peek, ...starred].map(pass => passRow(pass, context)));
    return section;
  }

  const subjects = groupBy(passes, 'subject');
  const misc = subjects.get('');
  if (misc && subjects.size === 1) {
    section.append(...misc.map(pass => passRow(pass, context)));
    return section;
  }
  subjects.delete('');
  if (misc) subjects.set('', misc);
  for (const [subject, entries] of subjects) {
    const group = element('section', 'subject');
    group.append(element('h3', 'subject-label', subject ? subjectName(subject) : 'Misc'));
    group.append(...entries.map(pass => passRow(pass, context)));
    section.append(group);
  }
  return section;
}

export function renderSidebar(passes, state, chosen, showingHidden, update) {
  const scroller = document.querySelector('#pass-navigation');
  const previousScroll = scroller.scrollTop;
  const focused = scroller.contains(document.activeElement) ? document.activeElement : null;
  const row = focused?.closest('.pass-row');
  const action = focused?.classList.contains('row-action') && (focused.classList.contains('star') ? '.star' : '.hide');
  const recentRow = Boolean(row?.closest('.recent'));
  const projectKey = focused?.dataset.projectKey;

  const starred = new Set(state.starred);
  const hidden = new Set(state.hidden);
  const collapsed = new Set(state.collapsed ?? []);
  const expanded = new Set(state.expanded ?? []);
  const now = new Date();
  const context = { chosen, starred, hidden, update, now };
  const recent = element('section', 'recent');
  recent.append(element('h2', 'section-label', 'Recent'));
  for (const pass of passes.filter(pass => !concealed(pass, hidden)).slice(0, 5)) {
    recent.append(passRow(pass, { ...context, recent: true }));
  }

  const tree = element('div', 'pass-tree');
  const shown = passes.filter(pass => showingHidden || !concealed(pass, hidden));
  const projectsByBand = bands.map(() => []);
  for (const [project, entries] of groupBy(shown, 'project')) {
    const age = now - new Date(entries[0].lastShownAt);
    const index = bands.findIndex(({ limit }) => age < limit);
    projectsByBand[index === -1 ? bands.length - 1 : index].push([project, entries]);
  }
  for (const [index, projects] of projectsByBand.entries()) {
    if (!projects.length) continue;
    const defaultOpen = tree.childElementCount === 0;
    const block = element('section', defaultOpen ? 'band' : 'band later-band');
    block.append(element('h2', 'section-label band-label', bands[index].label));
    for (const [project, entries] of projects) {
      block.append(renderProject(project, entries, defaultOpen, context, collapsed, expanded));
    }
    tree.append(block);
  }
  scroller.replaceChildren(recent, tree);
  scroller.scrollTop = previousScroll;
  if (row) {
    const replacement = [...scroller.querySelectorAll('.pass-row')].find(candidate =>
      candidate.dataset.passId === row.dataset.passId && Boolean(candidate.closest('.recent')) === recentRow);
    replacement?.querySelector(action || '.pass-link')?.focus({ preventScroll: true });
  } else if (projectKey) {
    [...scroller.querySelectorAll('.project-toggle')].find(button => button.dataset.projectKey === projectKey)
      ?.focus({ preventScroll: true });
  }
}
