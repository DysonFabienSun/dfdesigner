import { readFile } from 'node:fs/promises';
import { parseTarget, targetError } from './board-links.mjs';
import { URL_BASE } from './config.mjs';
import { resolvedTheme } from './theme.mjs';
import { languages } from './ui/i18n.js';

function navigation(headers) {
  return headers['sec-fetch-user'] === '?1' && headers['sec-fetch-dest'] === 'document' &&
    headers['sec-fetch-mode'] === 'navigate' && ['none', 'same-origin'].includes(headers['sec-fetch-site']) &&
    !headers['sec-purpose'] && !headers.purpose;
}

export function createHandoff({ state, registry, readRoots, activate, json }) {
  let received = 0;
  let latest = 0;
  return async (request, response, pathname) => {
    const { headers, method } = request;
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'");
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    const target = parseTarget(request.url.slice(pathname.length));
    if (pathname === '/open' && ['GET', 'HEAD'].includes(method)) {
      const { language, theme } = await state.read();
      const html = await readFile(new URL('./ui/handoff.html', import.meta.url), 'utf8');
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return response.end(method === 'HEAD' ? undefined : html
        .replace('$theme', await resolvedTheme(theme))
        .replace('$language', languages.includes(language) ? language : 'system')
        .replace('$intent', !target ? 'invalid' : navigation(headers) ? 'navigate' : 'manual'));
    }
    if (pathname !== '/api/activate' || method !== 'POST') return json(response, 405, { error: 'linkInvalid' });
    if (headers.origin !== URL_BASE || headers['sec-fetch-site'] !== 'same-origin' ||
        headers['x-dfd-open'] !== '1') return json(response, 403, { error: 'linkInvalid' });

    // A slow registry or folder lookup must not reverse two valid clicks.
    const sequence = ++received;
    const error = await targetError(target, registry, await readRoots());
    if (error) return json(response, target ? 404 : 400, { error });
    if (sequence < latest || response.destroyed) return json(response, 409, { error: 'linkFailed' });
    latest = sequence;
    try {
      await activate(target);
      return json(response, 200, { ok: true });
    } catch (error) {
      console.error('Could not open the linked board:', error.message);
      return json(response, 503, { error: 'linkFailed' });
    }
  };
}
