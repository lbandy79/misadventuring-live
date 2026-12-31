/**
 * Which secret does the next local get? Pure, so it can be tested without
 * Firebase. The order of preference:
 *
 *   1. A secret written for the job or want they picked, if nobody has it.
 *   2. The clue the fewest guests hold, until every clue is in the room.
 *   3. After that, more copies of each clue, with a false secret mixed in
 *      every third deal so the room can't trust everything it hears.
 *   4. Everything left over: false secrets and trouble.
 *
 * Secrets repeat once the deck runs out, so a big room always gets dealt.
 */

import type { LocalDraft, LocalsDeck, LocalsLedger, LocalsSecret } from './types';

/** Enough holders that a shy or departed guest can't take a clue with them. */
export const COPIES_PER_CLUE = 3;
const FALSE_EVERY = 3;

const norm = (s: string) => s.trim().toLowerCase();

export const isTied = (s: LocalsSecret) => !!(s.job || s.want);
export const carriesClue = (s: LocalsSecret) => s.isTrue && !!s.clue;

export function isProven(secret: LocalsSecret, ledger: LocalsLedger): boolean {
  if (!secret.isTrue) return false;
  return (
    ledger.provenSecrets.includes(secret.id) ||
    (!!secret.clue && ledger.provenClues.includes(secret.clue))
  );
}

/** clue id → how many locals hold a true secret about it. */
export function countHolders(deck: LocalsDeck, ledger: LocalsLedger): Record<string, number> {
  const byId = new Map(deck.secrets.map((s) => [s.id, s]));
  const counts: Record<string, number> = Object.fromEntries(deck.clues.map((c) => [c.id, 0]));
  for (const secretId of Object.values(ledger.deals)) {
    const secret = byId.get(secretId);
    if (secret && carriesClue(secret)) counts[secret.clue!] = (counts[secret.clue!] ?? 0) + 1;
  }
  return counts;
}

export function pickSecret(
  deck: LocalsDeck,
  ledger: LocalsLedger,
  local: Pick<LocalDraft, 'job' | 'want'>,
): LocalsSecret {
  const uses = new Map<string, number>();
  for (const id of Object.values(ledger.deals)) uses.set(id, (uses.get(id) ?? 0) + 1);
  const used = (s: LocalsSecret) => uses.get(s.id) ?? 0;
  const leastUsed = (list: LocalsSecret[]): LocalsSecret | undefined =>
    list.reduce<LocalsSecret | undefined>(
      (best, s) => (best === undefined || used(s) < used(best) ? s : best),
      undefined,
    );

  const forThem = deck.secrets.find(
    (s) =>
      used(s) === 0 &&
      ((s.job && norm(s.job) === norm(local.job)) || (s.want && norm(s.want) === norm(local.want))),
  );
  if (forThem) return forThem;

  const free = deck.secrets.filter((s) => !isTied(s));
  const holders = countHolders(deck, ledger);
  const shortClues = deck.clues
    .filter((c) => !ledger.provenClues.includes(c.id) && holders[c.id] < COPIES_PER_CLUE)
    .filter((c) => free.some((s) => carriesClue(s) && s.clue === c.id))
    .sort((a, b) => holders[a.id] - holders[b.id]);

  const unusedLies = free.filter((s) => !s.isTrue && used(s) === 0);
  const everyClueIsOut = shortClues.every((c) => holders[c.id] > 0);
  const dealNumber = Object.keys(ledger.deals).length + 1;
  if (everyClueIsOut && unusedLies.length > 0 && dealNumber % FALSE_EVERY === 0) {
    return unusedLies[0];
  }

  if (shortClues.length > 0) {
    return leastUsed(free.filter((s) => carriesClue(s) && s.clue === shortClues[0].id))!;
  }

  const secret = leastUsed(free.filter((s) => !carriesClue(s))) ?? leastUsed(free);
  if (!secret) throw new Error('The deck has no secret that can go to just anyone.');
  return secret;
}

/** Same phone, same piece, every time it looks. */
export function pickPiece(pieces: string[], key: string): string {
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return pieces[hash % pieces.length] ?? '';
}

/** True when the text isn't one of the dropdown's own options. */
export function isWriteIn(value: string, options: string[]): boolean {
  return !options.some((o) => norm(o) === norm(value));
}
