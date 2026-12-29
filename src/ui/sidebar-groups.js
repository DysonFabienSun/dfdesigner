export function groupBy(passes, field) {
  const groups = new Map();
  for (const pass of passes) {
    const key = pass[field];
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(pass);
  }
  return groups;
}

// A missing or empty folder keeps its registry entry so search can still find it.
export const availableBoard = pass => !pass.missing && !pass.empty;

// A board marked as unread can be pulled back into Recent without changing when it was last shown.
export function recentTime(pass) {
  return pass.recentAt > pass.lastShownAt ? pass.recentAt : pass.lastShownAt;
}

// Starred boards stay on top. They and unread boards do not use up the places for recent ones.
export function recentBoards(passes, starred, limit = 20) {
  const sorted = [...passes].sort((a, b) => recentTime(b).localeCompare(recentTime(a)));
  let places = limit;
  return [
    ...sorted.filter(pass => starred.has(pass.id)),
    ...sorted.filter(pass => !starred.has(pass.id) && (pass.mark === 'unread' || places-- > 0)),
  ];
}

export function recentView(passes, starred, dismissed) {
  // Bound the history before dismissing cards. This preserves badges elsewhere and prevents backfill.
  const history = recentBoards(passes, starred);
  return {
    cards: history.filter(pass => starred.has(pass.id) || dismissed.get(pass.id) !== recentTime(pass)),
    marked: new Set(history.filter(pass => pass.mark).map(pass => pass.id)),
  };
}

export function readCards(cards, starred, chosen) {
  return cards.filter(pass => !pass.mark && !starred.has(pass.id) && pass.id !== chosen);
}

// Ctrl+W targets only the open card, even when keyboard focus is on another row.
export function activeCardToDismiss({ cards, starred }, chosen) {
  return cards.find(pass => pass.id === chosen && !pass.imported && !starred.has(pass.id));
}

// Use the displayed order before removal, including pins and excluding earlier dismissals.
export function nextRecentCard(cards, chosen) {
  const index = cards.findIndex(pass => pass.id === chosen);
  return index < 0 ? undefined : cards[index + 1] ?? cards[index - 1];
}

export function dismissCards(cards, dismissed) {
  for (const pass of cards) dismissed.set(pass.id, recentTime(pass));
}

export function projectBoards(passes, { chosen, starred, marked }, open) {
  if (open) return passes;
  return passes.filter(pass => pass.id === chosen || starred.has(pass.id) || marked.has(pass.id));
}

const localDay = value => {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

export function timeGroups(passes, now = new Date()) {
  const today = localDay(now);
  const previous = new Date(now);
  previous.setDate(previous.getDate() - 1);
  const yesterday = localDay(previous);
  const groups = new Map();
  for (const pass of [...passes].sort((a, b) => b.lastShownAt.localeCompare(a.lastShownAt))) {
    const key = localDay(pass.lastShownAt);
    if (!groups.has(key)) groups.set(key, { key, label: key === today ? 'today' : key === yesterday ? 'yesterday' : key, passes: [] });
    groups.get(key).passes.push(pass);
  }
  return [...groups.values()];
}
