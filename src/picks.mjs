import { createServer } from 'node:http';
import path from 'node:path';
import { capture } from './capture.mjs';
import { readRoots } from './config.mjs';
import { servingRoot } from './infer.mjs';
import { inspectPass, servePassFile } from './pass.mjs';
import { getSelections } from './selections.mjs';

const questions = `(() => {
  const groups = new Map();
  for (const node of document.querySelectorAll('[data-q][data-opt],textarea[data-q][data-text],input[data-q][data-text]')) {
    const key = node.dataset.q;
    if (!groups.has(key)) groups.set(key, { question: key });
    if (node.hasAttribute('data-rec') && node.dataset.opt) groups.get(key).default = node.dataset.opt;
  }
  return [...groups.values()];
})()`;

export function finalAnswers(questions, saved) {
  return questions.map(({ question, default: fallback }) => {
    const answer = saved[question] ?? fallback ?? 'unanswered';
    if (typeof answer === 'string') return `${question}: ${answer}`;
    const fields = [];
    if (answer.option !== undefined) fields.push('option: ' + answer.option);
    if (answer.text !== undefined) fields.push('text: ' + JSON.stringify(answer.text));
    return `${question}: { ${fields.join(', ')} }`;
  });
}

export async function picks(folder, file) {
  const { items } = await inspectPass(folder);
  const boards = items.filter(item => item.kind === 'html' && (!file || item.file === file));
  if (!boards.length) throw new Error('No HTML boards in ' + (file || folder));
  const root = servingRoot(folder, await readRoots());
  const server = createServer((request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405);
      return response.end();
    }
    servePassFile(request, response, root, request.url.split('?')[0].slice(1), false).catch(() => {
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const lines = [];
  try {
    for (const board of boards) {
      try {
        const relative = path.relative(root, path.join(folder, board.file)).split(path.sep).map(encodeURIComponent).join('/');
        const url = `http://127.0.0.1:${server.address().port}/${relative}`;
        const found = await capture(url, AbortSignal.timeout(15000), questions);
        if (boards.length > 1) lines.push(board.file);
        lines.push(...finalAnswers(found, await getSelections(folder, board.file)));
      } catch (error) {
        throw new Error(`Could not load board ${board.file}: ${error.message}`);
      }
    }
    return lines.join('\n');
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}
