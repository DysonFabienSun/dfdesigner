// Runs in the loaded document through DevTools. Every returned URL is checked
// against the serving root again before the version store reads it.
export function pageAssetUrls(prefix, extended = false) {
  const urls = new Set();
  const seen = new Set();
  function add(value, base) {
    if (!value) return;
    const url = URL.parse(value, base);
    if (url?.href.startsWith(prefix)) urls.add(url.href);
  }
  for (const element of document.querySelectorAll('img[srcset],picture source,picture img')) {
    add(element.getAttribute('src'), element.baseURI);
    let candidates = element.getAttribute('srcset') ?? '';
    while ((candidates = candidates.replace(/^[,\s]+/, ''))) {
      const token = /^\S+/.exec(candidates)[0];
      add(token.replace(/,+$/, ''), element.baseURI);
      candidates = candidates.slice(token.length);
      if (!token.endsWith(',')) candidates = candidates.replace(/^[^,]*(?:,|$)/, '');
    }
  }
  if (extended) {
    for (const element of document.querySelectorAll('img[src],audio[src],video[src],source[src],track[src],iframe[src],video[poster]')) {
      add(element.getAttribute('src'), element.baseURI);
      add(element.getAttribute('poster'), element.baseURI);
    }
  }
  function readSheet(sheet) {
    if (!sheet || seen.has(sheet) || (sheet.href && !sheet.href.startsWith(prefix))) return;
    seen.add(sheet);
    let rules;
    try { rules = sheet.cssRules; } catch { return; }
    const base = sheet.href ?? document.baseURI;
    for (const rule of rules) {
      if (rule instanceof CSSImportRule) {
        add(rule.href, base);
        readSheet(rule.styleSheet);
        continue;
      }
      for (const match of rule.cssText.matchAll(/\burl\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]+))\s*\)/gi)) {
        add(match[1] ?? match[2] ?? match[3], base);
      }
    }
  }
  for (const sheet of document.styleSheets) readSheet(sheet);
  return [...urls];
}

export async function scrollForAssets() {
  const scroller = document.scrollingElement;
  const distance = scroller.scrollHeight;
  const step = Math.max(1, Math.floor(innerHeight * .85));
  for (let y = 0; y < distance; y += step) {
    window.scrollTo({ top: y, behavior: 'instant' });
    await new Promise(requestAnimationFrame);
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
}
