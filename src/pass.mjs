import { createReadStream } from 'node:fs';
import { opendir, readFile, readdir, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'yaml';
import { servingRoot } from './infer.mjs';
import { URL_BASE } from './config.mjs';

const mediaTypes = new Map([
  ['.html', ['html', 'text/html; charset=utf-8']],
  ['.htm', ['html', 'text/html; charset=utf-8']],
  ['.png', ['image', 'image/png']],
  ['.jpg', ['image', 'image/jpeg']],
  ['.jpeg', ['image', 'image/jpeg']],
  ['.webp', ['image', 'image/webp']],
  ['.gif', ['image', 'image/gif']],
  ['.svg', ['image', 'image/svg+xml']],
  ['.mp4', ['video', 'video/mp4']],
  ['.webm', ['video', 'video/webm']],
]);

const assetTypes = new Map([
  ['.css', 'text/css'],
  ['.js', 'text/javascript'],
  ['.mjs', 'text/javascript'],
  ['.json', 'application/json'],
  ['.ico', 'image/x-icon'],
  ['.avif', 'image/avif'],
  ['.mp3', 'audio/mpeg'],
  ['.wav', 'audio/wav'],
  ['.ogg', 'audio/ogg'],
  ['.m4a', 'audio/mp4'],
  ['.ttf', 'font/ttf'],
  ['.otf', 'font/otf'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2'],
]);

const nameOrder = new Intl.Collator('en', { sensitivity: 'base' });
const notFound = error => ['ENOENT', 'ENOTDIR'].includes(error.code);
const localDrive = /^[a-z]:[\\/]/i;

export function itemKind(name) {
  return mediaTypes.get(path.extname(name).toLowerCase())?.[0];
}

export function passFileUrl(pass, roots, ...segments) {
  const root = servingRoot(pass.path, roots);
  const relative = path.relative(root, path.join(pass.path, ...segments));
  return '/p/' + pass.id + '/' + relative.split(path.sep).map(encodeURIComponent).join('/');
}

export async function inspectPass(folder) {
  let entries;
  try {
    entries = await readdir(folder, { withFileTypes: true });
  } catch (error) {
    if (notFound(error)) return { missing: true, items: [] };
    throw error;
  }
  const { manifest, notice } = await readManifest(folder);
  const files = new Map(entries
    .filter(entry => entry.isFile() && itemKind(entry.name))
    .sort((a, b) => nameOrder.compare(a.name, b.name))
    .map(entry => [entry.name.toLowerCase(), { file: entry.name, title: entry.name, kind: itemKind(entry.name) }]));
  const ordered = [];
  for (const item of manifest?.items ?? []) {
    const key = item.file.toLowerCase();
    const file = files.get(key);
    if (file) {
      ordered.push({ ...file, title: item.title ?? file.title });
      files.delete(key);
    }
  }
  return { missing: false, items: [...ordered, ...files.values()], title: manifest?.title, files: manifest?.files, notice };
}

function filesPath(folder, value) {
  if (typeof value !== 'string' || !value.trim() || value.includes('\0') || /^[\\/]{2}/.test(value)) {
    throw new Error('Invalid files folder');
  }
  const target = path.resolve(folder, value);
  if (process.platform === 'win32' && (!localDrive.test(target) ||
      (/^[a-z]:|^[\\/]/i.test(value) && !localDrive.test(value)))) {
    throw new Error('Expected a local files folder');
  }
  return target;
}

export async function resolvePassFolder(folder, files) {
  const target = files === undefined ? path.normalize(folder) : filesPath(folder, files);
  let missing = false;
  try {
    const resolved = files === undefined ? target : await realpath(target);
    if (files !== undefined && process.platform === 'win32' && !localDrive.test(resolved)) {
      throw new Error('Expected a local files folder');
    }
    await (await opendir(resolved)).close();
  } catch {
    missing = true;
  }
  return { target, missing, separate: path.relative(folder, target) !== '' };
}

export async function currentPassFolder(folder) {
  const { manifest } = await readManifest(folder);
  return resolvePassFolder(folder, manifest?.files);
}

async function readManifest(folder) {
  try {
    const file = await safePassFile(folder, 'pass.yaml');
    if (file.status === 404) return {};
    if (file.status !== 200) throw new Error('Inaccessible pass.yaml');
    const manifest = parse(await readFile(file.path, 'utf8'));
    if (manifest === null) return {};
    if (typeof manifest !== 'object' || Array.isArray(manifest) ||
        (manifest.title !== undefined && typeof manifest.title !== 'string') ||
        (manifest.items !== undefined && (!Array.isArray(manifest.items) ||
          manifest.items.some(item => !item || typeof item.file !== 'string' ||
            (item.title !== undefined && typeof item.title !== 'string'))))) {
      throw new Error('Invalid pass.yaml structure');
    }
    if (manifest.files !== undefined) filesPath(folder, manifest.files);
    return { manifest };
  } catch {
    return { notice: 'Invalid pass.yaml' };
  }
}

function inside(folder, file) {
  const relative = path.relative(folder, file);
  return relative && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

export function passPath(folder, encodedPath) {
  let relative;
  try {
    relative = decodeURIComponent(encodedPath).replaceAll('\\', '/');
  } catch {
    return { status: 400 };
  }
  if (relative.startsWith('/') || relative.includes(':') || relative.includes('\0')) return { status: 403 };
  const file = path.resolve(folder, relative);
  if (!inside(folder, file)) return { status: 403 };
  return { status: 200, path: file };
}

export async function safePassFile(folder, encodedPath) {
  const file = passPath(folder, encodedPath);
  if (file.status !== 200) return file;

  try {
    const root = await realpath(folder);
    const resolved = await realpath(file.path);
    if (!inside(root, resolved)) return { status: 403 };
    const stats = await stat(resolved);
    return stats.isFile() ? { status: 200, path: resolved, size: stats.size } : { status: 404 };
  } catch (error) {
    if (notFound(error)) return { status: 404 };
    throw error;
  }
}

export function injectScript(html, theme, { load, page, readOnly } = {}) {
  if (theme === 'dark' || theme === 'light') {
    const attribute = ` data-dfd-theme="${theme}"`;
    const opening = /^((?:\s|<!--[^]*?-->|<!doctype[^>]*>)*)<html\b((?:"[^"]*"|'[^']*'|[^'"<>])*)>/i;
    if (opening.test(html)) {
      html = html.replace(opening, (_, before, attributes) =>
        before + '<html' + attribute + attributes.replace(/\sdata-dfd-theme(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/i, '') + '>');
    } else {
      html = html.replace(/^((?:\s|<!--[^]*?-->|<!doctype[^>]*>)*)/i, '$1<html' + attribute + '>');
    }
  }
  const params = new URLSearchParams();
  if (load) params.set('load', load);
  if (page) params.set('page', '1');
  if (readOnly) params.set('archive', '1');
  const script = `<script src="${URL_BASE}/inject.js${params.size ? '?' + params.toString().replaceAll('&', '&amp;') : ''}"></script>`;
  if (/<\/body\s*>/i.test(html)) return html.replace(/<\/body\s*>/i, closing => script + closing);
  return html + script;
}

function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || !(match[1] || match[2]) || size === 0) return null;
  const start = match[1] ? Number(match[1]) : Math.max(size - Number(match[2]), 0);
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end ? { start, end } : null;
}

export function passFileType(file) {
  const extension = path.extname(file).toLowerCase();
  const [, mediaType] = mediaTypes.get(extension) ?? [];
  return mediaType ?? assetTypes.get(extension) ?? 'application/octet-stream';
}

export async function servePassFile(request, response, folder, relative, mediaOnly, { archived, theme, readOnly } = {}) {
  const checked = passPath(folder, relative);
  const file = checked.status !== 200 ? checked : archived ?? await safePassFile(folder, relative);
  if (file.status !== 200) {
    response.writeHead(file.status);
    return response.end();
  }
  const extension = path.extname(checked.path).toLowerCase();
  const kind = itemKind(checked.path);
  if (mediaOnly && kind !== 'image' && kind !== 'video') {
    response.writeHead(404);
    return response.end();
  }
  const headers = {
    'Content-Type': passFileType(checked.path),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };
  if (mediaOnly && extension === '.svg') headers['Content-Security-Policy'] = 'sandbox';
  if (kind === 'html') {
    const query = new URL(request.url, URL_BASE).searchParams;
    const load = query.get('dfd-load');
    const body = injectScript(await readFile(file.path, 'utf8'), await theme?.(), {
      load: /^[a-f0-9-]{36}$/.test(load) ? load : undefined, page: query.has('dfd-page'), readOnly,
    });
    if (readOnly) headers['Content-Security-Policy'] = "form-action 'none'";
    response.writeHead(200, headers);
    return response.end(request.method === 'HEAD' ? undefined : body);
  }

  let range;
  if (kind === 'video') {
    headers['Accept-Ranges'] = 'bytes';
    if (request.headers.range) {
      range = byteRange(request.headers.range, file.size);
      if (!range) {
        response.writeHead(416, { ...headers, 'Content-Range': 'bytes */' + file.size });
        return response.end();
      }
      headers['Content-Range'] = 'bytes ' + range.start + '-' + range.end + '/' + file.size;
    }
  }
  headers['Content-Length'] = range ? range.end - range.start + 1 : file.size;
  response.writeHead(range ? 206 : 200, headers);
  if (request.method === 'HEAD') return response.end();
  const stream = createReadStream(file.path, range);
  stream.on('error', error => response.destroy(error));
  response.on('close', () => stream.destroy());
  stream.pipe(response);
}
