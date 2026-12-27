import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const bundled = name => readFile(new URL('../dfshell/' + name, import.meta.url));

test('the bundled DFShell matches its checksum', async () => {
  const [expected] = (await bundled('SHA256.txt')).toString().split(/\s/);
  assert.equal(createHash('sha256').update(await bundled('dfshell.exe')).digest('hex').toUpperCase(), expected);
});
