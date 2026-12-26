import { element } from './dom.js';
import { localized, t } from './i18n.js';

export function wireSettings(getState, change) {
  const gear = document.querySelector('#language');
  gear.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="8.9" stroke-dasharray="3.4 3.59"/><circle cx="12" cy="12" r="6.9"/><circle cx="12" cy="12" r="2.6"/></svg>';
  localized(gear, node => { node.title = t('settings'); node.setAttribute('aria-label', node.title); });
  const dialog = element('dialog', 'settings-dialog');
  dialog.setAttribute('aria-labelledby', 'settings-title');
  const header = element('header');
  const title = localized(element('h2'), node => { node.textContent = t('settings'); });
  title.id = 'settings-title';
  const close = element('button', 'settings-close', '×');
  localized(close, node => { node.setAttribute('aria-label', t('close')); });
  close.onclick = () => dialog.close();
  header.append(title, close);
  dialog.append(header);
  const heading = key => localized(element('h3'), node => { node.textContent = t(key); });
  dialog.append(heading('general'));
  const selects = new Map();
  let note;
  for (const [field, choices] of [['language', ['system', 'en', 'zh-CN']], ['theme', ['system', 'dark', 'light']]]) {
    const row = element('div', 'setting-row');
    const name = localized(element('span'), node => { node.textContent = t(field); });
    name.id = 'setting-' + field;
    const select = element('div', 'setting-segment');
    select.dataset.setting = field;
    select.setAttribute('role', 'group');
    select.setAttribute('aria-labelledby', name.id);
    for (const value of choices) {
      const option = localized(element('button'), node => { node.textContent = t(value); });
      option.type = 'button';
      option.dataset.value = value;
      option.onclick = () => { change(field, value); refresh(); if (field === 'theme') note.hidden = false; };
      select.append(option);
    }
    selects.set(field, select);
    row.append(name, select);
    dialog.append(row);
  }
  note = localized(element('p', 'setting-note'), node => { node.textContent = t('titleBarNote'); });
  note.hidden = true;
  dialog.append(note, heading('sidebar'));
  const row = element('div', 'setting-row');
  const label = element('div');
  label.append(localized(element('span'), node => { node.textContent = t('recentCount'); }));
  const fit = element('small');
  label.append(fit);
  const stepper = element('div', 'setting-stepper');
  const minus = element('button', '', '−');
  const plus = element('button', '', '+');
  const count = element('output');
  localized(minus, node => { node.setAttribute('aria-label', t('fewerRecent')); });
  localized(plus, node => { node.setAttribute('aria-label', t('moreRecent')); });
  stepper.append(minus, count, plus);
  row.append(label, stepper);
  dialog.append(row);
  dialog.append(heading('boardTools'));
  const toggles = new Map();
  for (const field of ['screenSizes', 'versionHistory']) {
    const row = element('label', 'setting-row');
    const description = localized(element('span'), node => {
      node.replaceChildren(t(field), element('small', '', t(field + 'Description')));
    });
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.onchange = () => change(field, checkbox.checked);
    row.append(description, checkbox);
    dialog.append(row);
    toggles.set(field, checkbox);
  }
  document.body.append(dialog);
  function refresh() {
    const state = getState();
    for (const [field, box] of toggles) box.checked = state[field] !== false;
    for (const [field, select] of selects) {
      select.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', button.dataset.value === state[field]));
    }
    count.value = state.recentCount;
    minus.disabled = state.recentCount <= 1;
    plus.disabled = state.recentCount >= 20;
    const fits = Number(document.querySelector('#pass-navigation').dataset.recentFit ?? state.recentCount);
    fit.hidden = fits >= state.recentCount;
    fit.textContent = t('recentFit', { count: fits });
  }
  localized(fit, refresh);
  minus.onclick = () => { change('recentCount', Math.max(1, getState().recentCount - 1)); refresh(); };
  plus.onclick = () => { change('recentCount', Math.min(20, getState().recentCount + 1)); refresh(); };
  gear.onclick = () => { refresh(); dialog.showModal(); };
  dialog.addEventListener('click', event => {
    const rect = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom)) dialog.close();
  });
  dialog.addEventListener('close', () => gear.focus());
  window.addEventListener('resize', refresh);
}
