import { frameScroll } from './page-history.js';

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
  frame.src = source.href;
}

export function revealFrame(board, finished = false) {
  if (finished) {
    clearTimeout(board.revealTimer);
    board.restoreScroll = undefined;
  }
  board.frame.classList.remove('restoring-scroll');
}

export function restoreFrame(board) {
  if (board.cancelScroll) revealFrame(board, true);
  else if (board.restoreScroll) frameScroll(board.frame, board.restoreScroll, 'dfd-restore-scroll');
}

export function cancelFrameRestore(board) {
  if (!board) return;
  board.cancelScroll = true;
  frameScroll(board.frame, {}, 'dfd-cancel-scroll');
  revealFrame(board, true);
}
