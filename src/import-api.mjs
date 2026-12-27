import { MAX_IMPORT_BYTES } from './imports.mjs';
import { BOARD_URL, URL_BASE } from './config.mjs';
import { openExplorer } from './explorer.mjs';

export function importPass(record, details = false) {
  return {
    id: record.id, ownerTitle: record.name, ownerTag: '', title: record.name, path: record.path, project: 'Imported', subject: '',
    imported: true, mark: 'temporary', lastShownAt: record.lastShownAt, page: false,
    items: details ? [{
      file: record.name, title: record.name, kind: 'html', url: BOARD_URL + '/imports/' + record.id,
    }] : undefined,
  };
}

function importedInput(request) {
  return new URL(request.url, URL_BASE).searchParams.get('name') ?? '';
}

async function readImport(request) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length <= MAX_IMPORT_BYTES) chunks.push(chunk);
  }
  return length <= MAX_IMPORT_BYTES ? Buffer.concat(chunks, length) : null;
}

export function importApi({ imports, list, events, json }) {
  return async (request, response, pathname) => {
    const match = /^\/api\/imports\/([a-f0-9]{12})\/(remove|explorer)$/.exec(pathname);
    if (pathname !== '/api/imports' && !match) return false;
    if (request.method === 'GET' && !match) {
      json(response, 200, { imports: (await list()).map(({ id, name, path }) => ({ id, name, path })) });
      return true;
    }
    if (request.method !== 'POST' || request.headers.origin !== URL_BASE) {
      json(response, 403, { error: 'Forbidden' });
      return true;
    }
    if (!match) {
      const body = await readImport(request);
      const record = body ? await imports.add(importedInput(request), body) : { error: 'drop-size' };
      if (!record.error) events.send('projects', {});
      json(response, 200, record.error ? record : { id: record.id });
    } else if (match[2] === 'remove') {
      await imports.remove(match[1]);
      events.send('projects', {});
      json(response, 200, { ok: true });
    } else {
      const record = await imports.get(match[1]);
      if (record) await openExplorer({ target: record.path, select: true });
      json(response, record ? 200 : 404, record ? { ok: true } : { error: 'Unknown import' });
    }
    return true;
  };
}
