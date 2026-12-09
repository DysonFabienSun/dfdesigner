(() => {
  if (window.parent === window) return;
  const viewerOrigin = new URL(document.currentScript.src).origin;
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      window.parent.postMessage({ type: 'dfd-escape' }, viewerOrigin);
    }
  });
})();
