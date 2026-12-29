// Focus and launch timing never give an incoming pass ownership of an existing selection.
export function incomingShow({ viewing, show }) {
  if (!viewing.id) return 'open';
  return show.id === viewing.id ? 'refresh' : 'mark';
}

// The sole HTML file is also the normal folder view. Keep that document when
// moving between the two equivalent links, but never keep an archived version.
export function linkedView(viewing, target, pass, archive) {
  if (pass.imported || pass.missing || !pass.items.length ||
      (target.item !== undefined && !pass.items.some(item => item.file === target.item))) return 'missing';
  if (viewing.id !== target.id || archive) return 'open';
  const html = pass.items.filter(item => item.kind === 'html');
  const normal = html.length === 1 ? html[0].file : undefined;
  return (viewing.item ?? normal) === (target.item ?? normal) ? 'keep' : 'open';
}
