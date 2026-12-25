import { element, route } from './dom.js';
import { t } from './i18n.js';
import { ago, displayName, subjectName } from './names.js';

// Missing or empty passes are kept out of view like hidden ones, until they have files again.
const concealed = (pass, hidden) => hidden.has(pass.id) || pass.missing || pass.empty;

function setProjectColours(node, { colour, ground }) {
  if (colour) node.style.setProperty('--project-colour', colour);
  if (ground) node.style.setProperty('--project-ground', ground);
}

function passRow(pass, context) {
  const { chosen, starred, hidden, update, recent, now, unopened } = context;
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
  if (pass.missing || pass.empty) link.append(element('span', 'missing-label', t(pass.missing ? 'missing' : 'empty')));
  if (unopened.has(pass.id)) link.append(element('span', 'new-label', t('new')));
  if (tag) link.append(element('span', 'pass-tag', tag));

  const star = element('button', 'row-action star', isStarred ? '★' : '☆');
  star.title = t(isStarred ? 'unstar' : 'star');
  star.setAttribute('aria-label', star.title);
  star.setAttribute('aria-pressed', isStarred);
  star.onclick = () => update('starred', pass.id, !isStarred);

  const hide = element('button', 'row-action hide', isHidden ? '↶' : '×');
  hide.title = t(isHidden ? 'unhide' : 'hide');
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
  { label: 'lastDay', limit: DAY },
  { label: 'lastWeek', limit: 7 * DAY },
  { label: 'earlier', limit: Infinity },
];

let drag;
let deferredRender;

function projectInsertion(sections, y) {
  let previous;
  for (const [index, section] of sections.entries()) {
    const next = section.getBoundingClientRect();
    if (y < next.top + next.height / 2) {
      return { index, center: previous ? (previous.bottom + next.top) / 2 : next.top - 3 };
    }
    previous = next;
  }
  return { index: sections.length, center: previous.bottom + 3 };
}

function wireProjectOrder(section, projects, band, line, index, move) {
  const header = section.querySelector('.project-toggle');
  header.draggable = true;
  header.onkeydown = event => {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    const target = index + (event.key === 'ArrowUp' ? -1 : 1);
    if (target >= 0 && target < projects.length) move(index, target);
  };
  header.ondragstart = event => {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', projects[index]);
    drag = { band, line, index };
    section.classList.add('project-dragging');
  };
  header.ondragend = () => {
    if (drag?.band !== band || drag.index !== index) return;
    line.hidden = true;
    section.classList.remove('project-dragging');
    drag = undefined;
    const render = deferredRender;
    deferredRender = undefined;
    render?.();
  };
}

function wireBandOrder(band, sections, projects, move) {
  const line = element('div', 'drop-line');
  line.hidden = true;
  band.append(line);
  sections.forEach((section, index) => wireProjectOrder(section, projects, band, line, index, move));

  const targetIndex = index => index - Number(drag.index < index);
  band.ondragover = event => {
    if (!drag) return;
    const insertion = drag.band === band ? projectInsertion(sections, event.clientY) : null;
    const allowed = insertion && targetIndex(insertion.index) !== drag.index;
    event.dataTransfer.dropEffect = allowed ? 'move' : 'none';
    if (allowed) {
      event.preventDefault();
      // Center the 2 px line between the neighboring project sections.
      line.style.top = (insertion.center - band.getBoundingClientRect().top - 1) + 'px';
      line.hidden = false;
    } else {
      drag.line.hidden = true;
    }
  };
  band.ondragleave = event => {
    if (!band.contains(event.relatedTarget)) line.hidden = true;
  };
  band.ondrop = event => {
    if (drag?.band !== band) return;
    event.preventDefault();
    line.hidden = true;
    const target = targetIndex(projectInsertion(sections, event.clientY).index);
    if (target !== drag.index) move(drag.index, target);
  };
}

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
    group.append(element('h3', 'subject-label', subject ? subjectName(subject) : t('misc')));
    group.append(...entries.map(pass => passRow(pass, context)));
    section.append(group);
  }
  return section;
}

export function renderSidebar(passes, state, chosen, showingHidden, update, reorder, unopened) {
  if (drag) {
    deferredRender = () => renderSidebar(passes, state, chosen, showingHidden, update, reorder, unopened);
    return;
  }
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
  const order = state.order ?? [];
  const orderIndex = new Map(order.map((name, index) => [name, index]));
  const now = new Date();
  const context = { chosen, starred, hidden, update, now, unopened };
  const recent = element('section', 'recent');
  recent.append(element('h2', 'section-label', t('recent')));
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
    block.append(element('h2', 'section-label band-label', t(bands[index].label)));
    projects.sort(([a], [b]) => (orderIndex.get(a) ?? -1) - (orderIndex.get(b) ?? -1));
    const names = projects.map(([name]) => name);
    const bandNames = new Set(names);
    const move = (from, to) => {
      const bandList = [...names];
      const [project] = bandList.splice(from, 1);
      bandList.splice(to, 0, project);
      reorder([...bandList, ...order.filter(name => !bandNames.has(name))]);
    };
    const sections = projects.map(([project, entries]) => renderProject(project, entries, defaultOpen, context, collapsed, expanded));
    block.append(...sections);
    wireBandOrder(block, sections, names, move);
    tree.append(block);
  }
  // The label alone says nothing when there is no recent pass.
  scroller.replaceChildren(...(recent.childElementCount > 1 ? [recent, tree] : [tree]));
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
