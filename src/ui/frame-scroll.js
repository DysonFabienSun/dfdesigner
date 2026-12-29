import { frameScroll } from './page-history.js';

// The old document and the next board can both be dark while the empty iframe is white.
// Normal boards report readiness at DOMContentLoaded. Imports and scriptless pages use load.
export function loadFrame(frame, url) {
  frame.classList.add('awaiting-paint');
  frame.onload = () => frameReady(frame);
  frame.src = url;
}

export function frameReady(frame) {
  const load = frame.onload;
  if (!load) return;
  // Give the embedded document a paint before exposing it. A newer navigation owns its own reveal.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (frame.onload !== load) return;
    frame.onload = null;
    frame.classList.remove('awaiting-paint');
  }));
}

export function navigateFrame(board, url) {
  const { frame } = board;
  const position = board.restoreScroll ?? board.scroll;
  board.restoreScroll = position;
  board.cancelScroll = false;
  if (position?.x || position?.y) {
    frame.classList.add('restoring-scroll');
    clearTimeout(board.revealTimer);
    board.revealTimer = setTimeout(() => revealFrame(board, true), 2500);
  }
  const source = new URL(url);
  board.load = crypto.randomUUID();
  source.searchParams.set('dfd-load', board.load);
  loadFrame(frame, source.href);
}

export function revealFrame(board, finished = false) {
  if (finished) {
    clearTimeout(board.revealTimer);
    board.restoreScroll = undefined;
  }
  board.frame.classList.remove('restoring-scroll');
}

export function restoreFrame(board) {
  frameReady(board.frame);
  if (board.cancelScroll) revealFrame(board, true);
  else if (board.restoreScroll) frameScroll(board.frame, board.restoreScroll, 'dfd-restore-scroll');
}

export function cancelFrameRestore(board) {
  if (!board) return;
  board.cancelScroll = true;
  frameScroll(board.frame, {}, 'dfd-cancel-scroll');
  revealFrame(board, true);
}
