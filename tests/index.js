import { rmdir } from 'node:fs/promises';
import { after } from 'node:test';
import './infer.test.mjs';
import './names.test.mjs';
import './registry.test.mjs';
import './projects.test.mjs';
import './pass.test.mjs';
import './selections.test.mjs';
import './dfshell.test.mjs';
import './bundle.test.mjs';
import './external.test.mjs';
import './items.test.mjs';
import './pixel-scale.test.mjs';
import './version.test.mjs';
import './versions.test.mjs';
import './share.test.mjs';
import './imports.test.mjs';
import './events.test.mjs';
import './config.test.mjs';
import './explorer.test.mjs';
import './fit-hint.test.mjs';
import './i18n.test.mjs';
import './incoming.test.mjs';
import './state.test.mjs';
import './guide.test.mjs';

import './sidebar.test.mjs';
import './rename.test.mjs';
import './colours.test.mjs';

// Leave nothing behind in an installed copy. Folders with anything in them stay.
after(async () => {
  for (const folder of ['.scratch/tests', '.scratch']) await rmdir(folder).catch(() => {});
});
