import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { DATA_DIR, URL_BASE } from '../src/config.mjs';
import { manifestPath, WINDOW_APP_ID, windowManifest } from '../src/dfshell.mjs';

test('DFShell uses an attach manifest with the viewer identity, icon, and isolated storage', () => {
  const manifest = windowManifest();
  const url = new URL(manifest.url);
  assert.equal(url.origin, URL_BASE);
  assert.equal(url.pathname, '/');
  assert.equal(url.hash, '');
  assert.equal(url.searchParams.get('dfd-window'), WINDOW_APP_ID);
  assert.equal(manifest.id, WINDOW_APP_ID);
  assert.equal(manifest.version, 1);
  assert.deepEqual(manifest.backend, { mode: 'attach', readyPath: '/api/health' });
  assert.deepEqual(manifest.window, {
    titleBar: 'native',
    theme: 'dark',
    captionColor: '#0B0E13',
    textColor: '#EEF2F6',
    backgroundColor: '#0B0E13',
    foregroundColor: '#EEF2F6',
  });
  assert.equal(manifest.storageDir, path.join(DATA_DIR, 'dfshell', 'storage'));
  assert.equal(manifestPath, path.join(DATA_DIR, 'dfshell', WINDOW_APP_ID + '.json'));
  assert.equal(path.basename(manifest.icon), 'dfdesigner.ico');
});


test('a new viewer launched for a show waits for the requested pass and item', () => {
  const url = new URL(windowManifest('dark', { waitForShow: true }).url);
  assert.equal(url.hash, '#/select');
  assert.equal(url.searchParams.get('dfd-window'), WINDOW_APP_ID);
});

test('light manifest uses matching native caption and loading colours', () => {
  const { window } = windowManifest('light');
  assert.equal(window.theme, 'light');
  assert.equal(window.captionColor, '#ECEFF3');
  assert.equal(window.textColor, '#12181F');
  assert.equal(window.backgroundColor, '#F6F8FA');
});
