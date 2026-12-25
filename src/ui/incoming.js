// A new window receives the show that opened it moments after loading.
const settleTime = 2000;

// What to do when an agent shows a pass: open it, refresh the page in place, or only mark it as new.
export function incomingShow({ focused, sinceLoad, viewing, show }) {
  if (!viewing.id || !focused || sinceLoad < settleTime) return 'open';
  return show.id === viewing.id ? 'refresh' : 'mark';
}
