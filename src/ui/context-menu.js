import { api, element } from './dom.js';
import { PALETTE, setProjectColours } from './colours.js';
import { localized, t } from './i18n.js';
import { boardName } from './names.js';

export function wireContextMenu(getContext, refresh, update, markUnread, concealed) {
  let menu;
  const close = () => { menu?.remove(); menu = undefined; };
  document.addEventListener('pointerdown', event => { if (!menu?.contains(event.target)) close(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && menu) { event.preventDefault(); close(); } });
  document.addEventListener('scroll', close, true);
  window.addEventListener('hashchange', close);
  function open(pass, project, x, y) {
    close();
    menu = element('div', 'context-menu');
    menu.setAttribute('role', 'menu');
    document.body.append(menu);
    let section = menu;
    const action = (key, run) => {
      const button = localized(element('button', 'context-action'), node => { node.textContent = t(key); });
      button.setAttribute('role', 'menuitem');
      button.onclick = () => run();
      section.append(button);
      return button;
    };
    const failure = error => {
      if (menu) menu.append(element('p', 'context-hint', error.message));
    };
    const saveProject = async change => {
      try { await api('/api/projects', change); close(); await refresh(); } catch (error) { failure(error); }
    };
    const edit = (kind, value, save) => {
      menu.replaceChildren();
      const label = element('label', 'rename-label');
      const caption = localized(element('span'), node => { node.textContent = t(kind); });
      const input = element('input');
      input.type = 'text'; input.value = value; input.maxLength = 80;
      const hint = localized(element('p', 'context-hint'), node => { node.textContent = ''; });
      label.append(caption, input); menu.append(label, hint);
      let existing = getContext().passes.filter(entry => !entry.imported).map(entry => ({ name: entry.project }));
      if (kind === 'renameProject') api('/api/projects').then(result => { existing = [...existing, ...result.projects]; });
      const showHint = () => localized(hint, node => {
        node.textContent = existing.some(entry => entry.name.toLowerCase() === input.value.trim().toLowerCase() && entry.name !== value) ? t('joinProject') : '';
      });
      input.oninput = showHint;
      input.onkeydown = event => {
        if (event.key !== 'Enter' || event.isComposing) return;
        event.preventDefault();
        if ((!input.value.trim() && kind === 'renameProject') || /[\p{Cc}\u2028\u2029]/u.test(input.value)) return;
        save(input.value.trim()).catch(failure);
      };
      input.focus(); input.select();
    };
    if (pass?.imported) {
      menu.append(element('h4', 'context-heading', pass.title));
      action('openFolder', async () => {
        try { await api('/api/imports/' + pass.id + '/explorer', {}); close(); } catch (error) { failure(error); }
      });
      action('copyFilePath', async () => {
        try { await navigator.clipboard.writeText(pass.path); close(); } catch (error) { failure(error); }
      });
      action('removeImport', async () => {
        try { await api('/api/imports/' + pass.id + '/remove', {}); close(); await refresh(); } catch (error) { failure(error); }
      });
      return placeMenu(x, y);
    }
    if (pass) {
      const boardHeading = element('h4', 'context-heading');
      const boardLabel = boardName(pass);
      boardHeading.append(element('span', 'context-heading-name', boardLabel.text));
      if (boardLabel.tag) boardHeading.append(element('span', 'context-heading-tag', boardLabel.tag));
      menu.append(boardHeading);
      const state = getContext().state;
      // Recent leaves concealed boards out, so there is nowhere to show the mark.
      if (!concealed(pass)) {
        const unread = pass.mark !== 'unread';
        action(unread ? 'markUnread' : 'markRead', () => { close(); markUnread(pass, unread); });
      }
      action(state.starred.includes(pass.id) ? 'unstar' : 'star', () => { update('starred', pass.id, !state.starred.includes(pass.id)); close(); });
      menu.append(element('hr'));
      action('openFolder', async () => {
        try { await api('/api/pass/' + pass.id + '/open-folder', {}); close(); } catch (error) { failure(error); }
      });
      action('renameBoard', () => edit('renameBoard', pass.ownerTitle || boardName(pass).text, async name => {
        await api('/api/pass/' + pass.id + '/rename', { name }); close(); await refresh();
      }));
      if (pass.canBePage || pass.items?.filter(item => item.kind === 'html').length === 1) {
        const toggle = action('treatAsPage', async () => {
          try { await api('/api/pass/' + pass.id + '/page', { enabled: !pass.page }); close(); await refresh(); }
          catch (error) { failure(error); }
        });
        toggle.setAttribute('role', 'menuitemcheckbox');
        toggle.setAttribute('aria-checked', String(pass.page));
        toggle.classList.toggle('page-checked', pass.page);
      }
      menu.append(element('hr'));
      action(state.hidden.includes(pass.id) ? 'unhide' : 'hide', () => { update('hidden', pass.id, !state.hidden.includes(pass.id)); close(); });
      // The project's actions sit in a quieter block below the board's.
      section = element('div', 'context-project');
      menu.append(section);
    }
    const projectHeading = element('h4', 'context-heading');
    const projectPass = getContext().passes.find(entry => !entry.imported && entry.project === project);
    const projectIcon = projectPass?.icon ? element('img', 'project-icon') : element('span', 'project-icon project-initial', [...project][0]?.toUpperCase());
    if (projectPass?.icon) { projectIcon.src = projectPass.icon; projectIcon.alt = ''; }
    if (projectPass) setProjectColours(projectHeading, projectPass);
    projectHeading.append(projectIcon, element('span', 'context-heading-name', project));
    section.append(projectHeading);
    action('renameProject', () => edit('renameProject', project, async name => saveProject({ name: project, rename: name })));
    section.append(localized(element('p', 'context-caption'), node => { node.textContent = t('projectColour'); }));
    const swatches = element('div', 'colour-swatches');
    const first = getContext().passes.find(entry => !entry.imported && entry.project === project);
    for (const color of PALETTE) {
      const button = element('button');
      button.style.background = color;
      button.setAttribute('aria-label', color);
      button.setAttribute('aria-pressed', first?.colour?.toLowerCase() === color.toLowerCase());
      button.onclick = () => saveProject({ name: project, color });
      swatches.append(button);
    }
    const custom = element('input');
    custom.type = 'color'; custom.value = /^#[\da-f]{6}$/i.test(first?.colour) ? first.colour : '#43B6C3';
    localized(custom, node => node.setAttribute('aria-label', t('otherColour')));
    custom.onchange = () => saveProject({ name: project, color: custom.value });
    swatches.append(custom); section.append(swatches);
    placeMenu(x, y);
  }
  function placeMenu(x, y) {
    const bounds = menu.getBoundingClientRect();
    menu.style.left = Math.max(4, Math.min(x, innerWidth - bounds.width - 4)) + 'px';
    menu.style.top = Math.max(4, Math.min(y, innerHeight - bounds.height - 4)) + 'px';
    menu.querySelector('button')?.focus();
  }
  const native = target => getSelection()?.toString() || target.closest('input,textarea,[contenteditable],a[href],img,video');
  const onMenu = event => {
    if (menu?.contains(event.target) || getSelection()?.toString()) return;
    const row = event.target.closest('[data-pass-id]');
    const projectHeader = event.target.closest('.project-toggle');
    const appLogo = event.target.closest('.sidebar-header img');
    if (!row && !projectHeader && !appLogo && native(event.target)) return;
    if (!row && !projectHeader && !appLogo && event.target.closest('input,textarea,[contenteditable],img,video')) return;
    event.preventDefault();
    const context = getContext();
    const pass = projectHeader ? undefined : context.passes.find(pass => pass.id === (row?.dataset.passId ?? context.id));
    const project = projectHeader?.dataset.projectKey.slice(8) ?? pass?.project;
    if (project) open(pass, project, event.clientX || 20, event.clientY || 60);
  };
  document.addEventListener('contextmenu', onMenu);
  document.addEventListener('keydown', event => {
    if ((event.key === 'F10' && event.shiftKey) || event.key === 'ContextMenu') onMenu(event);
  });
  return { open, close };
}
