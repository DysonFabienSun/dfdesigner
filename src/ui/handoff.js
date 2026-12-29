import { localized, resolveLanguage, setLanguage, t } from './i18n.js';

const data = document.documentElement.dataset;
setLanguage(resolveLanguage(data.language, navigator.languages));
const status = document.querySelector('[role=status]');
const button = document.querySelector('button');
const message = key => localized(status, node => { node.textContent = t(key); });
const action = key => localized(button, node => { node.textContent = t(key); });
const errors = ['linkInvalid', 'linkUnknown', 'linkUnavailable', 'linkMissingItem'];

async function openBoard() {
  if (window.top !== window || document.visibilityState !== 'visible' || !document.hasFocus() ||
      document.prerendering || button.disabled) return;
  button.disabled = true;
  message('linkOpening');
  try {
    const response = await fetch('/api/activate' + location.search, {
      method: 'POST', mode: 'same-origin', headers: { 'X-DFD-Open': '1' },
    });
    const result = await response.json();
    if (response.ok && result.ok) {
      message('linkOpened');
      button.hidden = true;
      return;
    }
    message(errors.includes(result.error) ? result.error : 'linkFailed');
  } catch {
    message('linkFailed');
  }
  action('linkRetry');
  button.disabled = false;
}

if (data.intent === 'invalid' || location.hash) {
  message('linkInvalid');
} else {
  message('linkReady');
  action('linkOpen');
  button.hidden = false;
  button.onclick = event => { if (event.isTrusted) openBoard(); };
  if (data.intent === 'navigate') openBoard();
}
