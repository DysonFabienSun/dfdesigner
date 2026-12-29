// Focus and launch timing never give an incoming pass ownership of an existing selection.
export function incomingShow({ viewing, show }) {
  if (!viewing.id) return 'open';
  return show.id === viewing.id ? 'refresh' : 'mark';
}
