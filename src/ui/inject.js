(() => {
  if (window.parent === window) return;
  const viewerOrigin = new URL(document.currentScript.src).origin;
  const send = (type, values = {}) => window.parent.postMessage({ type, ...values }, viewerOrigin);

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented) send('dfd-escape');
  });

  function options() {
    return document.querySelectorAll('[data-q][data-opt]');
  }

  function start() {
    if (!options().length) return;
    const style = document.createElement('style');
    style.textContent = '[data-dfd-selected] { outline: 2px solid #43B6C3 !important; outline-offset: 2px !important; }';
    document.head.append(style);
    window.addEventListener('message', event => {
      if (event.source !== window.parent || event.origin !== viewerOrigin || event.data?.type !== 'dfd-selections') return;
      const selections = event.data.selections;
      for (const option of options()) {
        const { q, opt } = option.dataset;
        option.toggleAttribute('data-dfd-selected', Object.hasOwn(selections, q) && selections[q] === opt);
      }
    });
    document.addEventListener('click', event => {
      const option = event.target instanceof Element && event.target.closest('[data-q][data-opt]');
      if (!option) return;
      const { q, opt } = option.dataset;
      send('dfd-select', { question: q, option: opt });
    });
    send('dfd-restore');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
