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

const appKeys = new Map(Object.entries(APPS).flatMap(([key, { aliases = [] }]) =>
  [key, ...aliases].map(name => [name, key])));

export function appFor(name) {
  return appKeys.get(name.toLowerCase()) ?? '';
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
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h`;
  if (minutes < 10080) return `${Math.floor(minutes / 1440)}d`;
  return shortDate.format(date);
}
