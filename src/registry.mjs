import { createHash } from 'node:crypto';
import path from 'node:path';
import { inferGrouping, normalizePath } from './infer.mjs';
import { projectColours, projectIcon, projectMatch, readApps, validProjectName } from './projects.mjs';
import { createQueue, readJson, writeAtomic } from './storage.mjs';
import { displayName } from './ui/names.js';

export function passId(folder) {
  return createHash('sha1').update(normalizePath(folder).toLowerCase()).digest('hex').slice(0, 12);
}

function storedPass({ project, subject, title, app, colour, ground, icon, overrides = {}, ...pass }) {
  return { ...pass, overrides };
}

function resolvePasses(passes, roots, apps) {
  const projectApps = new Map(Object.entries(apps).flatMap(([key, { name }]) =>
    [[key, key], [name.toLowerCase(), key]]));
  const inferredProjects = new Map();
  const entries = passes.map(entry => {
    const { overrides, explorer, ...pass } = storedPass(entry);
    const grouping = inferGrouping(pass.path, roots, apps);
    const key = grouping.project.toLowerCase();
    const first = inferredProjects.get(key);
    if (first) first.hasPeer = true;
    else inferredProjects.set(key, { id: pass.id, project: grouping.project });
    return { pass: { ...pass, ...grouping, ...overrides }, projectOverridden: Object.hasOwn(overrides, 'project') };
  });

  return entries.map(({ pass, projectOverridden }) => {
    const key = pass.project.toLowerCase();
    const match = inferredProjects.get(key);
    if (match && (match.id !== pass.id || match.hasPeer)) pass.project = match.project;
    const canonical = projectMatch(apps, pass.project);
    if (canonical) {
      const previousName = pass.project;
      if (canonical[1].formerNames?.length) pass.project = canonical[1].name;
      if (canonical[1].formerNames?.some(name => name.toLowerCase() === previousName.toLowerCase())) pass.formerProject = previousName;
    }
    pass.app = canonical?.[0] ?? projectApps.get(key) ?? (projectOverridden ? '' : pass.app);
    if (pass.ownerTitle) {
      const currentTag = displayName(pass.title).tag;
      if (currentTag) pass.ownerTag = currentTag;
    }
    const app = Object.hasOwn(apps, pass.app) ? apps[pass.app] : undefined;
    return { ...pass, ...projectColours(pass.app, app), icon: projectIcon(app) };
  });
}

// D8b is the next round of D8, so it is not a new entry. The same tag with another name is.
function isRevision(shown, passes) {
  const parts = pass => /^([A-Z]?\d+)([a-z]?)$/.exec(displayName(pass.title).tag);
  const own = parts(shown);
  return Boolean(own?.[2]) && passes.some(pass => pass.id !== shown.id && pass.project === shown.project &&
    pass.subject === shown.subject && parts(pass)?.[1] === own[1]);
}

export function createRegistry(dataDir) {
  const file = path.join(dataDir, 'registry.json');
  const read = () => readJson(file, { passes: [] });
  const enqueue = createQueue();

  const list = async roots => {
    const [{ passes }, apps] = await Promise.all([read(), readApps(dataDir)]);
    return resolvePasses(passes, roots, apps);
  };

  function updateRecent(id, { unread, pull }, now) {
    return enqueue(async () => {
      const registry = await read();
      const pass = registry.passes.find(pass => pass.id === id);
      if (!pass) return null;
      if (unread) {
        pass.mark = 'unread';
        delete pass.seen;
      }
      if (pull) pass.recentAt = now.toISOString();
      await writeAtomic(file, JSON.stringify(registry, null, 2) + '\n');
      return pass;
    });
  }

  return {
    list,
    setPage(id, enabled) {
      if (typeof enabled !== 'boolean') return Promise.resolve(null);
      return enqueue(async () => {
        const registry = await read();
        const pass = registry.passes.find(pass => pass.id === id);
        if (!pass) return null;
        pass.ownerPage = enabled;
        await writeAtomic(file, JSON.stringify(registry, null, 2) + '\n');
        return pass;
      });
    },
    // `again`: it was shown again while the owner was looking at it.
    markSeen(id, again = false) {
      return enqueue(async () => {
        const registry = await read();
        const pass = registry.passes.find(pass => pass.id === id);
        if (!pass?.mark || (pass.seen && !(again && pass.mark === 'new'))) return;
        pass.seen = true;
        if (again) pass.mark = 'updated';
        await writeAtomic(file, JSON.stringify(registry, null, 2) + '\n');
      });
    },
    clearMark(id) {
      return enqueue(async () => {
        const registry = await read();
        const pass = registry.passes.find(pass => pass.id === id);
        if (!pass?.mark) return;
        delete pass.mark;
        delete pass.seen;
        await writeAtomic(file, JSON.stringify(registry, null, 2) + '\n');
      });
    },
    // `pull` puts a board that is no longer in Recent back at the top of it.
    markUnread(id, pull = false, now = new Date()) {
      return updateRecent(id, { unread: true, pull }, now);
    },
    bringToRecent(id, now = new Date()) {
      return updateRecent(id, { pull: true }, now);
    },
    clearMarks() {
      return enqueue(async () => {
        const registry = await read();
        const marked = registry.passes.filter(pass => pass.mark);
        if (!marked.length) return;
        for (const pass of marked) {
          delete pass.mark;
          delete pass.seen;
        }
        await writeAtomic(file, JSON.stringify(registry, null, 2) + '\n');
      });
    },
    rename(id, name) {
      if (typeof name !== 'string' || (name.trim() && !validProjectName(name))) return Promise.resolve(null);
      return enqueue(async () => {
        const registry = await read();
        const pass = registry.passes.find(pass => pass.id === id);
        if (!pass) return null;
        if (name.trim()) {
          if (!pass.ownerTitle) {
            const roots = {};
            const grouping = inferGrouping(pass.path, roots);
            pass.ownerTag = displayName(pass.overrides?.title ?? grouping.title).tag;
          }
          pass.ownerTitle = name.trim();
        } else {
          delete pass.ownerTitle;
          delete pass.ownerTag;
        }
        await writeAtomic(file, JSON.stringify(registry, null, 2) + '\n');
        return pass;
      });
    },
    async get(id, roots) { return (await list(roots)).find(pass => pass.id === id); },
    async explorer(id, item) {
      const { passes } = await read();
      const explorer = passes.find(pass => pass.id === id)?.explorer;
      return explorer?.item === item ? explorer : undefined;
    },
    register(folder, roots, overrides = {}, now = new Date(), explorer, page) {
      return enqueue(async () => {
        const [registry, apps] = await Promise.all([read(), readApps(dataDir)]);
        registry.passes = registry.passes.map(storedPass);
        const absolute = normalizePath(folder);
        const id = passId(absolute);
        const existing = registry.passes.find(pass => pass.id === id);
        const timestamp = now.toISOString();
        const pass = {
          id,
          path: absolute,
          overrides,
          registeredAt: existing?.registeredAt ?? timestamp,
          lastShownAt: timestamp,
          // New until the owner has looked at it, however often it is shown before that.
          mark: !existing || (existing.mark === 'new' && !existing.seen) ? 'new' : 'updated',
        };

        if (explorer !== undefined) pass.explorer = explorer;
        if (page === true) pass.page = true;
        if (existing) {
          Object.assign(existing, pass);
          delete existing.seen;
        }
        else registry.passes.push(pass);
        const resolved = resolvePasses(registry.passes, roots, apps);
        const shown = resolved.find(entry => entry.id === id);
        if (!existing && isRevision(shown, resolved)) {
          shown.mark = 'updated';
          registry.passes.at(-1).mark = 'updated';
        }
        await writeAtomic(file, JSON.stringify(registry, null, 2) + '\n');
        return shown;
      });
    },
  };
}

export function isPage(pass) {
  return (pass?.ownerPage ?? pass?.page) === true;
}
