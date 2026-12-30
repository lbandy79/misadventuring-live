/**
 * The room: every guest makes a "local", holds a secret, and the players
 * work the room. Nothing here knows what tonight's show is about. Place,
 * species, jobs, wants, secrets and the big moment all come from one JSON
 * file the GM uploads, because the repo is public and guests could read
 * secrets in it.
 *
 * Collections (firestore.rules, src/test/rules/locals.rules.test.ts):
 *   locals-shows/{showId}    what guests may read: copy and dropdowns
 *   locals-live/{showId}     tonight's switches: doors, list, big moment
 *   locals-decks/{showId}    secrets, clues, moments           GM only
 *   locals-ledger/{showId}   who was dealt what, what's proven  GM only
 *   locals/{localId}         a guest's local, want included     owner + GM
 *   locals-list/{localId}    name, species, job once approved   cast + GM
 *   locals-secrets/{localId} the one secret dealt to that local owner + GM
 *
 * localId is `{showId}__{uid}`, so each phone gets one local per show.
 */

export interface LocalsShow {
  showName: string;
  /** Page heading on the guest's phone, e.g. "Who are you tonight?" */
  title: string;
  /** One or two lines that set the scene. */
  intro: string;
  /** The house rule, repeated on the guest's card. */
  rule: string;
  species: string[];
  jobs: string[];
  wants: string[];
  /** Optional per-show colours, as hex. */
  accent?: string;
  accentInk?: string;
}

export interface LocalsClue {
  id: string;
  /** GM-facing: "Who took the bell". */
  label: string;
}

export interface LocalsSecret {
  /** Also the number on the matching paper card. */
  id: string;
  text: string;
  isTrue: boolean;
  /** Clue id. True secrets that carry a clue are dealt first. */
  clue?: string;
  /** Only goes to a guest who picked this job (or want) from the dropdown. */
  job?: string;
  want?: string;
}

/** Something every phone sees at once. Each phone gets one of the pieces. */
export interface LocalsMoment {
  id: string;
  /** GM-facing button: "The bell rings". */
  label: string;
  /** Guest-facing heading. */
  title: string;
  pieces: string[];
}

export interface LocalsDeck {
  clues: LocalsClue[];
  secrets: LocalsSecret[];
  moments: LocalsMoment[];
}

export interface ShowFile {
  show: LocalsShow;
  deck: LocalsDeck;
}

export interface FiredMoment {
  id: string;
  title: string;
  pieces: string[];
  /** Changes on every firing, so phones can tell a new one from an old one. */
  firedAt: number;
}

export interface LocalsLive {
  /** Guests can make a local. */
  doorsOpen: boolean;
  /** Players can see the list. */
  listOpen: boolean;
  moment: FiredMoment | null;
}

export const DEFAULT_LIVE: LocalsLive = { doorsOpen: false, listOpen: false, moment: null };

export interface LocalDraft {
  name: string;
  species: string;
  job: string;
  want: string;
}

export type LocalStatus = 'pending' | 'approved' | 'returned';

export interface Local extends LocalDraft {
  id: string;
  showId: string;
  /** null for a local the GM added for someone without a phone. */
  ownerUid: string | null;
  status: LocalStatus;
  createdAt: number;
}

/** What the players see. Never the want or the secret. */
export interface ListedLocal {
  id: string;
  name: string;
  species: string;
  job: string;
}

export interface DealtSecret {
  secretId: string;
  text: string;
  /** Set when the GM reveals in play that it was true. */
  proven: boolean;
}

export interface LocalsLedger {
  /** localId → secretId */
  deals: Record<string, string>;
  provenClues: string[];
  /** Secrets proven one at a time (the ones that carry no clue). */
  provenSecrets: string[];
}

export const EMPTY_LEDGER: LocalsLedger = { deals: {}, provenClues: [], provenSecrets: [] };

/** firestore.rules enforces the same numbers. */
export const LOCAL_LIMITS = { name: 40, species: 40, job: 60, want: 120 } as const;
