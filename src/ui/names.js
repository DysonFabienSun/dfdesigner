import { currentLanguage, t } from './i18n.js';

export const APPS = {
  dfsorter: { name: 'DFSorter' },
  dfvox: { name: 'DFVox' },
  dfreel: { name: 'DFReel' },
  dflow: { name: 'DFlow' },
  'dflow-dictation': { name: 'DFlow Dictation' },
  dfdesigner: { name: 'DFDesigner' },
  dftawave: { name: 'DFtawave', aliases: ['datawave'] },
  dfdesign: { name: 'DFDesign' },
  video: { name: 'Video tool' },
};

export function appFor(name, apps = APPS) {
  const lower = name.toLowerCase();
  if (Object.hasOwn(apps, lower)) return lower;
  const entries = Object.entries(apps);
  return entries.find(([, app]) => app.name.toLowerCase() === lower)?.[0]
    ?? entries.find(([, app]) => app.aliases?.some(alias => alias.toLowerCase() === lower))?.[0]
    ?? '';
}

function words(name) {
  const wholeApp = APPS[appFor(name)];
  if (wholeApp) return wholeApp.name;
  const text = name.replace(/[-_]/g, ' ').split(' ').map(word => APPS[appFor(word)]?.name ?? word).join(' ');
  return text.replace(/\p{L}/u, letter => letter.toUpperCase());
}

export function displayName(name) {
  const ordinal = /^(\d+[a-z]?)[-_ ](.+)$/i.exec(name);
  if (ordinal) return { text: words(ordinal[2]), tag: ordinal[1] };
  return { text: /\p{Lu}| |^\d+$/u.test(name) ? name : words(name), tag: '' };
}

export function subjectName(subject) {
  return subject.split('/').map(segment => displayName(segment).text).join(' / ');
}

const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });

export function ago(time, now) {
  const date = new Date(time);
  const minutes = Math.max(0, Math.floor((now - date) / 60_000));
  if (minutes < 1) return t('now');
  if (minutes < 60) return t('minutes', { count: minutes });
  if (minutes < 1440) return t('hours', { count: Math.floor(minutes / 60) });
  if (minutes < 10080) return t('days', { count: Math.floor(minutes / 1440) });
  // The age column has no room for 12月25日.
  if (currentLanguage() === 'zh-CN') return `${date.getMonth() + 1}/${date.getDate()}`;
  return shortDate.format(date);
}
