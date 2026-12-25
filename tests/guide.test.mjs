import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import test from 'node:test';
import { inspectPass } from '../src/pass.mjs';
import { languages } from '../src/ui/i18n.js';
import { fileURLToPath } from 'node:url';

const folder = language => new URL(`../guide/${language}/`, import.meta.url);
const read = language => readFile(new URL('guide.html', folder(language)), 'utf8');
// Everything but the words: elements, questions, options and linked files.
const structure = html => [...html.matchAll(/<(\w+)|data-(?:q|opt)="\w+"|data-(?:rec|text)\b/g)].map(match => match[0]);

test('the guide exists in every language with the same structure', async () => {
  const english = structure(await read('en'));
  for (const language of languages) {
    const html = await read(language);
    assert.match(html, new RegExp(`<html lang="${language}">`));
    assert.deepEqual(structure(html), english, language);
    const { items, title, notice } = await inspectPass(fileURLToPath(folder(language)));
    assert.deepEqual(items.map(item => item.file), ['guide.html']);
    assert.ok(title && !notice, language);
    for (const [, link] of html.matchAll(/(?:src|href)="([^"]+)"/g)) await access(new URL(link, folder(language)));
  }
});
