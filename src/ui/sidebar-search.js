import { t } from './i18n.js';
import { ago, boardName, subjectName } from './names.js';

const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[\s›·#/_-]+/g, ' ').trim();
const ordinal = /^([a-z]?)(\d+)([a-z]?)$/;

// Compare the number as a whole so D14 also finds D14b, but never D140.
function tagRank(tag, term) {
  if (tag === term) return 0;
  const wanted = ordinal.exec(term);
  const found = ordinal.exec(tag);
  if (!wanted || !found || (wanted[1] && wanted[1] !== found[1]) || Number(wanted[2]) !== Number(found[2])) return 2;
  if (wanted[3] === found[3]) return 0;
  return wanted[3] ? 2 : 1;
}

export function searchBoards(passes, query, { now, marked }) {
  const normalized = normalize(query);
  if (!normalized) return [];
  const terms = normalized.split(' ');
  const matches = [[], [], []];
  for (const pass of passes) {
    const { text, tag } = boardName(pass);
    const label = pass.imported ? t('imported') : pass.project;
    const stamp = marked.has(pass.id) ? t(pass.mark) : '';
    const status = pass.missing ? t('missing') : pass.empty ? t('empty') : '';
    const number = pass.imported ? '' : normalize(tag);
    const age = pass.imported ? '' : normalize(ago(pass.lastShownAt, now));
    // Include dates and translated ages only as complete labels. "14" should not match every "14m".
    const words = normalize([label, subjectName(pass.subject || ''), text, stamp, status,
      normalized.includes(age) ? age : ''].join(' '));
    let rank = 2;
    const hit = terms.every(term => {
      const order = tagRank(number, term);
      rank = Math.min(rank, order);
      return order < 2 || words.includes(term);
    });
    if (hit) matches[rank].push(pass);
  }
  return matches.flat();
}
