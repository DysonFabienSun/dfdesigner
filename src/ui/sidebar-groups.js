export function groupBy(passes, field) {
  const groups = new Map();
  for (const pass of passes) {
    const key = pass[field];
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(pass);
  }
  return groups;
}

// A board marked as unread can be pulled back into Recent without changing when it was last shown.
export function recentTime(pass) {
  return pass.recentAt > pass.lastShownAt ? pass.recentAt : pass.lastShownAt;
}

// Starred boards stay on top. They and unread boards do not use up the places for recent ones.
export function recentBoards(passes, starred, dismissed = new Map()) {
  const sorted = [...passes].sort((a, b) => recentTime(b).localeCompare(recentTime(a)));
  let places = 20;
  return [
    ...sorted.filter(pass => starred.has(pass.id)),
    // Apply the history limit first so dismissing a card leaves an empty place.
    ...sorted.filter(pass => !starred.has(pass.id) && (pass.mark === 'unread' || places-- > 0))
      .filter(pass => pass.mark || dismissed.get(pass.id) !== recentTime(pass)),
  ];
}

export function canDismiss(pass, starred, chosen) {
  return !pass.mark && !starred.has(pass.id) && pass.id !== chosen;
}

export function dismissRead(cards, starred, chosen, dismissed) {
  for (const pass of cards) {
    if (canDismiss(pass, starred, chosen)) dismissed.set(pass.id, recentTime(pass));
  }
}

export function projectBoards(passes, { chosen, starred, marked }, open, expanded = false) {
  return passes.filter((pass, index) => (open && (expanded || index < 8)) ||
    pass.id === chosen || starred.has(pass.id) || marked.has(pass.id));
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
