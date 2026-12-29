import { URL_BASE } from './config.mjs';
import { inspectPass, itemKind } from './pass.mjs';

export function validBoardId(id) {
  return typeof id === 'string' && /^[0-9a-f]{12}$/.test(id);
}

function validItem(item) {
  return typeof item === 'string' && !/[\\/:\x00-\x1f]/.test(item) && !!itemKind(item);
}

export function boardLink(id, item) {
  if (!validBoardId(id) || (item !== undefined && !validItem(item))) return null;
  const url = new URL('/open', URL_BASE);
  url.searchParams.set('id', id);
  if (item !== undefined) url.searchParams.set('item', item);
  // Keep spaces and punctuation unambiguous inside a Markdown link.
  return url.href.replaceAll('+', '%20');
}

export function parseTarget(search) {
  // Reject malformed escapes instead of matching a file with a replacement character.
  try { decodeURIComponent(search); } catch { return null; }
  const params = new URLSearchParams(search);
  const id = params.get('id');
  const item = params.get('item') ?? undefined;
  if (!validBoardId(id) || params.size !== (item === undefined ? 1 : 2) ||
      (item !== undefined && !validItem(item))) return null;
  return item === undefined ? { id } : { id, item };
}

export async function targetError(target, registry, roots) {
  if (!target) return 'linkInvalid';
  const pass = await registry.get(target.id, roots);
  if (!pass) return 'linkUnknown';
  const details = await inspectPass(pass.path).catch(() => null);
  if (!details?.items.length) return 'linkUnavailable';
  if (target.item !== undefined && !details.items.some(item => item.file === target.item)) return 'linkMissingItem';
}
