import { groupBy, projectBoards, readCards, recentView, timeGroups } from './sidebar-groups.js';
import { currentLanguage, localized, t } from './i18n.js';
import { setProjectColours } from './colours.js';
import { wireBandOrder, deferDuringDrag } from './sidebar-order.js';
import { fitRecentCount, sizeRecent, wireRecentResize } from './sidebar-resize.js';
import { element, route } from './dom.js';
import { ago, boardName, subjectName } from './names.js';
import { searchBoards } from './sidebar-search.js';

// Missing or empty passes are kept out of view like hidden ones, until they have files again.
export const concealed = (pass, hidden) => hidden.has(pass.id) || pass.missing || pass.empty;

export function recentForSidebar(passes, state, dismissed) {
  const hidden = new Set(state.hidden);
  const starred = new Set(state.starred);
  const eligible = passes.filter(pass => !concealed(pass, hidden));
  return { hidden, starred, eligible, ...recentView(eligible, starred, dismissed) };
}

function passRow(pass, context) {
  const { chosen, starred, hidden, update, recent, now, marked } = context;
  const isStarred = starred.has(pass.id);
  const isHidden = hidden.has(pass.id);
  const row = element('div', 'pass-row');
  row.classList.toggle('missing', pass.missing || pass.empty);
  row.classList.toggle('hidden-pass', isHidden);
  row.classList.toggle('active', chosen === pass.id);
  row.classList.toggle('starred', isStarred);
  row.dataset.passId = pass.id;
  const link = element('a', 'pass-link');
  link.href = route(pass.id);
  link.title = `${pass.path.split(/[\\/]/).at(-1) || pass.title} · ${pass.project}`;
  if (chosen === pass.id) link.setAttribute('aria-current', 'page');
  if (recent) {
    setProjectColours(row, pass);
    const icon = pass.icon ? element('img', 'project-icon') : element('span', 'project-icon project-initial', [...pass.project][0]?.toUpperCase());
    if (pass.icon) { icon.src = pass.icon; icon.alt = ''; }
    const top = element('span', 'recent-top');
    const projectLabel = localized(element('span', 'recent-project'), node => {
      node.textContent = pass.imported ? t('imported') : pass.project;
    });
    top.append(icon, projectLabel, element('span', 'recent-subject', subjectName(pass.subject || '')));
    link.append(top);
  }
  const { text, tag } = boardName(pass);
  const words = recent ? element('span', 'recent-bottom') : link;
  words.append(element('span', 'pass-name', text));
  if (recent) link.append(words);
  if (pass.missing || pass.empty) words.append(element('span', 'missing-label', t(pass.missing ? 'missing' : 'empty')));
  if (marked.has(pass.id)) {
    // Recent has room for the word; the full list gets a dot.
    const stamp = localized(element('span', (recent ? 'stamp ' : 'stamp-dot ') + pass.mark), node => {
      if (recent) node.textContent = t(pass.mark);
      else node.title = t(pass.mark);
      node.setAttribute('aria-label', t(pass.mark));
    });
    words.append(stamp);
  }
  if (pass.imported) {
    row.append(link);
    return row;
  }
  if (tag) words.append(element('span', 'pass-tag', tag));

  const star = element('button', 'row-action star');
  if (recent) {
    const viewBox = isStarred ? '0 0 12 12' : '-0.5 -0.5 13 13';
    star.innerHTML = `<svg aria-hidden="true" viewBox="${viewBox}"><g transform="translate(.22 -.25)">` +
      '<path d="M6 1.4 10.6 6 M6.8 2.2 4 5 2 5.25 6.75 10 7 8 9.8 5.2 M4.4 7.6 1.5 10.5"/></g></svg>';
    star.title = t(isStarred ? 'unpinBoard' : 'pinBoard');
  } else {
    star.textContent = isStarred ? '★' : '☆';
    star.title = t(isStarred ? 'unstar' : 'star');
  }
  star.setAttribute('aria-label', star.title);
  star.setAttribute('aria-pressed', isStarred);
  star.onclick = () => update('starred', pass.id, !isStarred);

  const slot = element('div', 'row-slot');
  const metadata = element('span', 'row-meta');
  if (isStarred && !recent) {
    const mark = element('span', 'row-starred', '★');
    mark.setAttribute('aria-hidden', 'true');
    metadata.append(mark);
  }
  metadata.append(element('span', 'pass-age', ago(pass.lastShownAt, now)));
  const actions = element('div', 'row-actions');
  // A pinned card keeps the same toggle visible below its project icon.
  row.append(link);
  if (recent && isStarred) row.append(star);
  else actions.append(star);
  // Only a Recent card can be dismissed. Hiding a pass is an explicit menu action.
  if (context.dismiss && !isStarred) {
    const close = localized(element('button', 'row-action dismiss-card'), node => {
      node.title = t('dismissCard');
      node.setAttribute('aria-label', node.title);
    });
    close.innerHTML = '<svg aria-hidden="true" viewBox="0 0 12 12"><path d="M2.25 2.25 9.75 9.75M9.75 2.25 2.25 9.75"/></svg>';
    close.onclick = () => context.dismiss([pass]);
    actions.append(close);
  } else if (isHidden) {
    const restore = localized(element('button', 'row-action unhide', '↶'), node => {
      node.title = t('unhide');
      node.setAttribute('aria-label', node.title);
    });
    restore.onclick = () => update('hidden', pass.id, false);
    actions.append(restore);
  }
  slot.append(metadata);
  if (actions.childElementCount) slot.append(actions);
  row.append(slot);
  return row;
}

const DAY = 24 * 60 * 60 * 1000;

const bands = [
  { label: 'lastDay', limit: DAY },
  { label: 'lastWeek', limit: 7 * DAY },
  { label: 'earlier', limit: Infinity },
];

const sessionExpanded = new Set();

function expansionButton(key, total, shown, redraw) {
  const expanded = sessionExpanded.has(key);
  if (total <= shown && !expanded) return null;
  const button = localized(element('button', 'show-more'), node => {
    node.textContent = expanded ? t('showFewer') : t('moreBoards', { count: total - shown });
  });
  button.classList.toggle('expanded', expanded);
  button.setAttribute('aria-expanded', expanded);
  button.onclick = () => {
    if (expanded) sessionExpanded.delete(key);
    else sessionExpanded.add(key);
    redraw();
  };
  return button;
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

  const listed = projectBoards(passes, context, open, sessionExpanded.has(key));
  const more = open && expansionButton(key, passes.length, listed.length, context.redraw);
  if (more) section.append(more);
  const append = (...nodes) => more ? more.before(...nodes) : section.append(...nodes);
  if (!open) {
    append(...listed.map(pass => passRow(pass, context)));
    return section;
  }

  const subjects = groupBy(listed, 'subject');
  const misc = subjects.get('');
  if (misc && subjects.size === 1) {
    append(...misc.map(pass => passRow(pass, context)));
    return section;
  }
  subjects.delete('');
  if (misc) subjects.set('', misc);
  for (const [subject, entries] of subjects) {
    const group = element('section', 'subject');
    group.append(element('h3', 'subject-label', subject ? subjectName(subject) : t('misc')));
    group.append(...entries.map(pass => passRow(pass, context)));
    append(group);
  }
  return section;
}

// The normal lists and search results have independent scroll positions.
let treeScroll = 0;
let recentScroll = 0;

export function renderSidebar(passes, state, chosen, showingHidden, dismissed, actions) {
  const redraw = () => renderSidebar(passes, state, chosen, showingHidden, dismissed, actions);
  if (deferDuringDrag(redraw)) return;
  const scroller = document.querySelector('#pass-navigation');
  const query = document.querySelector('#board-search').value.trim();
  const tree = scroller.querySelector('.pass-tree');
  if (tree) {
    treeScroll = tree.scrollTop;
    recentScroll = scroller.querySelector('.recent-cards').scrollTop;
  }
  const focused = scroller.contains(document.activeElement) ? document.activeElement : null;
  const row = focused?.closest('.pass-row');
  const action = focused?.classList.contains('star') ? '.star' : '.pass-link';
  const recentRow = Boolean(row?.closest('.recent'));
  const projectKey = focused?.dataset.projectKey;
  const dismissFocused = focused?.classList.contains('dismiss-read');
  const resizeFocused = focused?.classList.contains('recent-resize');

  const now = new Date();
  const { cards: visibleRecent, marked, hidden, starred, eligible } = recentForSidebar(passes, state, dismissed);
  const context = { chosen, starred, hidden, update: actions.update, now, marked, redraw };
  const fit = fitRecentCount(scroller.clientHeight, state.recentCount);
  scroller.dataset.recentFit = fit;
  const shown = showingHidden ? passes : eligible;
  if (query) {
    const results = searchBoards(shown, query, context);
    const section = element('section', 'recent board-results');
    const heading = localized(element('h2', 'recent-heading'), node => {
      node.textContent = results.length ? t('searchResults', { count: results.length }) : t('noMatches');
    });
    heading.setAttribute('role', 'status');
    const cards = element('div', 'recent-cards');
    const previous = scroller.querySelector('.board-results');
    const offset = previous?.dataset.query === query ? previous.querySelector('.recent-cards').scrollTop : 0;
    section.dataset.query = query;
    for (const pass of results) cards.append(passRow(pass, { ...context, recent: true }));
    section.append(heading, cards);
    scroller.replaceChildren(section);
    cards.scrollTop = offset;
  } else {
    renderLists(scroller, visibleRecent, shown.filter(pass => !pass.imported), state, context, fit, actions);
  }
  if (resizeFocused) scroller.querySelector('.recent-resize')?.focus({ preventScroll: true });
  else if (dismissFocused) scroller.querySelector('.dismiss-read:enabled, .pass-link, .recent-resize')?.focus({ preventScroll: true });
  else if (row) {
    const replacement = [...scroller.querySelectorAll('.pass-row')].find(candidate =>
      candidate.dataset.passId === row.dataset.passId && Boolean(candidate.closest('.recent')) === recentRow);
    replacement?.querySelector(action)?.focus({ preventScroll: true });
  } else if (projectKey) {
    [...scroller.querySelectorAll('.project-toggle')].find(button => button.dataset.projectKey === projectKey)
      ?.focus({ preventScroll: true });
  }
}

function renderLists(scroller, visibleRecent, shown, state, context, fit, { preference, dismiss, reorder }) {
  const { now, chosen, starred, redraw } = context;
  const collapsed = new Set(state.collapsed ?? []);
  const expanded = new Set(state.expanded ?? []);
  const order = state.order ?? [];
  const orderIndex = new Map(order.map((name, index) => [name, index]));
  const recent = element('section', 'recent');
  const heading = element('div', 'recent-heading');
  heading.append(element('h2', '', t('recent')));
  const clear = localized(element('button', 'dismiss-read'), node => {
    node.textContent = t('dismissRead');
    node.title = t('dismissHint');
  });
  clear.type = 'button';
  const read = readCards(visibleRecent, starred, chosen);
  clear.disabled = read.length === 0;
  clear.onclick = () => dismiss(read);
  heading.append(clear);
  recent.append(heading);
  const cards = element('div', 'recent-cards');
  for (const pass of visibleRecent) {
    cards.append(passRow(pass, { ...context, recent: true, dismiss }));
  }
  sizeRecent(cards, fit);
  recent.append(cards);
  const handle = element('div', 'recent-resize');
  wireRecentResize(handle, () => state.recentCount, preference);
  recent.append(handle);

  const tree = element('div', 'pass-tree');
  const allHeader = element('div', 'all-heading');
  allHeader.append(localized(element('h2'), node => { node.textContent = t('allBoards'); }));
  const sort = element('div', 'sort-switch');
  for (const value of ['project', 'time']) {
    const button = localized(element('button'), node => { node.textContent = t(value); });
    button.setAttribute('aria-pressed', state.sort === value);
    button.onclick = () => preference('sort', value);
    sort.append(button);
  }
  allHeader.append(sort);
  tree.append(allHeader);
  const projectsByBand = bands.map(() => []);
  if (state.sort !== 'time') for (const [project, entries] of groupBy(shown, 'project')) {
    const age = now - new Date(entries[0].lastShownAt);
    const index = bands.findIndex(({ limit }) => age < limit);
    projectsByBand[index === -1 ? bands.length - 1 : index].push([project, entries]);
  }
  for (const [index, projects] of projectsByBand.entries()) {
    if (!projects.length) continue;
    const defaultOpen = tree.childElementCount === 1;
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
  if (state.sort === 'time') {
    for (const group of timeGroups(shown, now)) {
      const section = element('section', 'time-group');
      section.append(localized(element('h3', 'section-label'), node => {
        node.textContent = ['today', 'yesterday'].includes(group.label)
          ? t(group.label)
          : new Intl.DateTimeFormat(currentLanguage(), { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(group.key + 'T12:00:00'));
      }));
      const key = 'day:' + group.key;
      const listed = sessionExpanded.has(key) ? group.passes : group.passes.slice(0, 8);
      for (const pass of listed) {
        const row = passRow(pass, context);
        setProjectColours(row, pass);
        const link = row.querySelector('.pass-link');
        const icon = pass.icon ? element('img', 'project-icon') : element('span', 'project-icon project-initial', [...pass.project][0]?.toUpperCase());
        if (pass.icon) { icon.src = pass.icon; icon.alt = ''; }
        link.prepend(icon, element('span', 'time-project', pass.project));
        section.append(row);
      }
      const more = expansionButton(key, group.passes.length, listed.length, redraw);
      if (more) section.append(more);
      tree.append(section);
    }
  }
  scroller.replaceChildren(recent, allHeader, tree);
  tree.scrollTop = treeScroll;
  cards.scrollTop = recentScroll;
}
