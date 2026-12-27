import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseDocument, stringify } from 'yaml';
import { safePassFile } from './pass.mjs';
import { createQueue, writeAtomic } from './storage.mjs';

const comment = '# Written by DFDesigner. Run "dfd picks <folder>" for the final answers. The owner\'s chat reply overrides them.\n';
const queues = new Map();

// An answer is an option ("b", "deny") or, once the owner has typed, a map with the text and any option.
function validAnswer(answer) {
  if (typeof answer === 'string') return true;
  return answer instanceof Map && typeof answer.get('text') === 'string' &&
    (!answer.has('option') || typeof answer.get('option') === 'string') &&
    [...answer.keys()].every(key => key === 'text' || key === 'option');
}

const plain = questions => Object.fromEntries([...questions].map(([question, answer]) =>
  [question, answer instanceof Map ? Object.fromEntries(answer) : answer]));

async function read(folder) {
  const file = await safePassFile(folder, 'selections.yaml');
  if (file.status === 404) return new Map();
  if (file.status !== 200) throw new Error('Could not read selections.yaml');
  const document = parseDocument(await readFile(file.path, 'utf8'));
  if (document.errors.length) throw document.errors[0];
  const records = document.toJS({ mapAsMap: true });
  if (records === null) return new Map();
  if (!(records instanceof Map)) throw new Error('Invalid selections.yaml');
  for (const [item, questions] of records) {
    if (item === 'updated') continue;
    if (typeof item !== 'string' || !(questions instanceof Map) ||
        [...questions].some(([question, answer]) => typeof question !== 'string' || !validAnswer(answer))) {
      throw new Error('Invalid selections.yaml item');
    }
  }
  return records;
}

function timestamp(date) {
  const offset = -date.getTimezoneOffset();
  const localTime = new Date(date.getTime() + offset * 60000).toISOString().slice(0, 19);
  const hours = String(Math.floor(Math.abs(offset) / 60)).padStart(2, '0');
  const minutes = String(Math.abs(offset) % 60).padStart(2, '0');
  return localTime + (offset >= 0 ? '+' : '-') + hours + ':' + minutes;
}

export async function getSelections(folder, item) {
  return plain((await read(folder)).get(item) ?? new Map());
}

export function clearSelections(folder, item) {
  return editRecords(folder, records => {
    if (!records.has(item)) return false;
    records.delete(item);
    return true;
  });
}

// Clicking an option again keeps it, so boards can use repeated clicks. Only a denial toggles.
export function toggleSelection(folder, item, question, option) {
  return update(folder, item, question, answer => ({
    ...answer,
    option: option === 'deny' && answer.option === 'deny' ? undefined : option,
  }));
}

export function setText(folder, item, question, text) {
  return update(folder, item, question, answer => ({ ...answer, text: text.trim() || undefined }));
}

function update(folder, item, question, change) {
  return editRecords(folder, records => {
    const questions = records.get(item) ?? new Map();
    const saved = questions.get(question);
    const { option, text } = change(saved instanceof Map ? Object.fromEntries(saved) : { option: saved });
    if (text !== undefined) questions.set(question, new Map(option === undefined ? [['text', text]] : [['option', option], ['text', text]]));
    else if (option !== undefined) questions.set(question, option);
    else questions.delete(question);
    if (questions.size) records.set(item, questions);
    else records.delete(item);
    return plain(questions);
  });
}

function editRecords(folder, edit) {
  const key = path.resolve(folder).toLowerCase();
  if (!queues.has(key)) queues.set(key, { enqueue: createQueue(), pending: 0 });
  const queue = queues.get(key);
  queue.pending++;
  return queue.enqueue(async () => {
    const records = await read(folder);
    const result = edit(records);
    if (result !== false) {
      records.delete('updated');
      const next = new Map([['updated', timestamp(new Date())], ...records]);
      await writeAtomic(path.join(folder, 'selections.yaml'), comment + stringify(next));
    }
    return result;
  }).finally(() => {
    if (--queue.pending === 0) queues.delete(key);
  });
}
