import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseDocument, stringify } from 'yaml';
import { safePassFile } from './pass.mjs';
import { createQueue, writeAtomic } from './storage.mjs';

const comment = "# Written by DFDesigner. The owner's chat reply overrides this file.\n";
const queues = new Map();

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
        [...questions].some(([question, option]) => typeof question !== 'string' || typeof option !== 'string')) {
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
  return Object.fromEntries((await read(folder)).get(item) ?? []);
}

export function toggleSelection(folder, item, question, option) {
  const key = path.resolve(folder).toLowerCase();
  if (!queues.has(key)) queues.set(key, { enqueue: createQueue(), pending: 0 });
  const queue = queues.get(key);
  queue.pending++;
  return queue.enqueue(async () => {
    const records = await read(folder);
    const questions = records.get(item) ?? new Map();
    if (questions.get(question) === option) questions.delete(question);
    else questions.set(question, option);
    if (questions.size) records.set(item, questions);
    else records.delete(item);
    records.delete('updated');
    const next = new Map([['updated', timestamp(new Date())], ...records]);
    await writeAtomic(path.join(folder, 'selections.yaml'), comment + stringify(next));
    return Object.fromEntries(questions);
  }).finally(() => {
    if (--queue.pending === 0) queues.delete(key);
  });
}
