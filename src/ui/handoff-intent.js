// Sample before loading styles or modules. A background tab never arms itself on focus.
{
  const data = document.documentElement.dataset;
  const [entry] = performance.getEntriesByType('navigation');
  if (data.intent === 'navigate' && (window.top !== window || document.visibilityState !== 'visible' ||
      !document.hasFocus() || document.prerendering || document.wasDiscarded ||
      entry?.type !== 'navigate' || entry.activationStart !== 0 ||
      performance.getEntriesByType('visibility-state').some(event => event.name === 'hidden'))) {
    data.intent = 'manual';
  }
}
