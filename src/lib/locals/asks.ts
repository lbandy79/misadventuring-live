/** Rules of an ask that don't need Firebase. See AskState in types.ts. */

import type { Ask, AskState, LocalsApproach, LocalsShow, Reply } from './types';

/** After this long without a reply the player can carry on without one. */
export const REPLY_SECONDS = 30;

const OPEN: AskState[] = ['called', 'worked', 'failed'];
export const isOpen = (ask: Ask) => OPEN.includes(ask.state);

/** Nobody is on this local, and they haven't talked or walked off. */
export const canAsk = (ask: Ask | undefined) => !ask || ask.state === 'free';

/** Locals the GM added by hand hold a paper card, so nothing reaches a phone. */
export const hasPaperCard = (localId: string) => /__gm-/.test(localId);

export const findApproach = (show: LocalsShow | null | undefined, id: string) =>
  show?.approaches?.find((a) => a.id === id);

/** Where an ask goes when the player is finished with it. */
export function endState(ask: Ask, approach: LocalsApproach | undefined): AskState {
  if (ask.state === 'worked') return 'told';
  if (ask.state === 'failed' && approach?.fails.shuts) return 'shut';
  return 'free';
}

/** The ready-made replies that fit the roll. Empty until there is one. */
export function repliesFor(ask: Ask, approach: LocalsApproach | undefined): string[] {
  if (ask.state === 'worked') return approach?.works.replies ?? [];
  if (ask.state === 'failed') return approach?.fails.replies ?? [];
  return [];
}

export const replyText = (reply: Reply, replies: string[]) => reply.line ?? replies[reply.pick ?? -1] ?? '';
