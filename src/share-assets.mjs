import path from 'node:path';

const sourceType = /(?:javascript|ecmascript|json|html|css)/i;
const reference = /(?:["'`]|url\(\s*)((?:(?:\.{1,2}\/|\/)?[\p{L}\p{N}_@%+.-]+\/)*[\p{L}\p{N}_@%+.-]+\.[a-z\d]{1,8})(?=["'?`#)\s]|$)/giu;

export function namedShareFiles(name, type, body) {
  if (!sourceType.test(type)) return [];
  let source = body.toString('utf8');
  if (/html/i.test(type)) {
    // Keep markup and executable/style text. Prose can mention files (such as
    // local config) that the document never loads.
    source = (source.match(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)\s*>|<[^>]+>/gi) ?? []).join(' ');
  }
  const names = new Set();
  for (const [, value] of source.matchAll(reference)) {
    const address = URL.parse(value, new URL(name, 'https://dfd-copy.invalid/'));
    if (address?.origin === 'https://dfd-copy.invalid') names.add(address.pathname.slice(1));
    // Browser APIs called from a script also resolve paths against the document.
    if (!value.startsWith('/')) names.add(value);
  }
  return [...names].filter(value => value && path.posix.extname(value));
}
