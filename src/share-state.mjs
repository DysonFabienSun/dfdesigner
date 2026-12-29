const entries = value => Object.fromEntries(Object.entries(value && typeof value === 'object' ? value : {})
  .filter(([, text]) => typeof text === 'string'));

export function readPageState(value) {
  return {
    local: entries(value?.local),
    session: entries(value?.session),
    languages: Array.isArray(value?.languages) ? value.languages.filter(tag => typeof tag === 'string' && tag) : [],
  };
}

// Every board shares one origin, so a copy may only take the keys its own files name.
export function ownPageState({ local, session }, files) {
  const sources = [...files.values()].filter(({ type }) => /html|javascript/.test(type)).map(({ body }) => body.toString('utf8'));
  const named = key => sources.some(source =>
    ['"', "'", '`'].some(quote => source.includes(quote + key + quote)) ||
    source.includes('localStorage.' + key) || source.includes('sessionStorage.' + key));
  const own = values => Object.fromEntries(Object.entries(values).filter(([key]) => named(key)));
  return { local: own(local), session: own(session) };
}

// Runs in the page before its own scripts. `once` lets a page save a new choice and reload.
export function applyPageState({ local = {}, session = {}, languages = [], once }) {
  if (languages.length) {
    Object.defineProperty(navigator, 'languages', { configurable: true, get: () => Object.freeze([...languages]) });
    Object.defineProperty(navigator, 'language', { configurable: true, get: () => languages[0] });
  }
  if (window !== window.top) return;
  try {
    if (sessionStorage.getItem(once)) return;
    sessionStorage.setItem(once, '1');
    for (const [key, value] of Object.entries(local)) localStorage.setItem(key, value);
    for (const [key, value] of Object.entries(session)) sessionStorage.setItem(key, value);
  } catch {}
}
