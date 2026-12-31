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
 *   locals-secrets/{localId} the one secret dealt to that local owner + GM,
 *                            and the player who got them to talk
 *   locals-asks/{localId}    a player working on that local     owner + cast + GM
 *   locals-replies/{localId}__{askId}  what the local said back  owner + that
 *                            player + GM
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
  /** Tonight's player characters. Needed when there are approaches. */
  players?: string[];
  /** Ways a player can work on a local by phone. Leave out to play it all aloud. */
  approaches?: LocalsApproach[];
  /** Optional per-show colours, as hex. */
  accent?: string;
  accentInk?: string;
}

/** One way of getting a local to talk: charm, threaten, whatever the show needs. */
export interface LocalsApproach {
  id: string;
  /** The player's button: "Charm". */
  label: string;
  /** Finishes "Marta is …" on the guest's phone: "trying to charm you". */
  doing: string;
  works: LocalsOutcome;
  fails: LocalsOutcome & {
    /** true: this local is done with the whole crew. */
    shuts?: boolean;
  };
}

export interface LocalsOutcome {
  /** Tells the player what they won or what it cost. */
  note: string;
  /** The guest taps one of these. */
  replies: string[];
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
  /** Players can work on locals by phone. */
  asksOpen: boolean;
  moment: FiredMoment | null;
}

export const DEFAULT_LIVE: LocalsLive = {
  doorsOpen: false,
  listOpen: false,
  asksOpen: false,
  moment: null,
};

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

/**
 * called → worked | failed → told | shut | free. The player moves it along;
 * they roll a real die, so the app never decides.
 *   told  the player has the secret, and this local is finished
 *   shut  this local won't talk to the crew again
 *   free  it's over and anyone may try again
 */
export type AskState = 'called' | 'worked' | 'failed' | 'told' | 'shut' | 'free';

export interface Ask {
  /** Same as the local's id, so a local can only be asked by one player at a time. */
  id: string;
  showId: string;
  /** New for every ask, so a late reply can't land on the next player. */
  askId: string;
  playerUid: string;
  /** Character name, from show.players. */
  player: string;
  approach: string;
  state: AskState;
  /** A player hid this guest's writing: ready-made replies only from here on. */
  muted: boolean;
}

/** One tap (`pick`, an index into the outcome's replies) or one written `line`. */
export type Reply = { pick: number; line: null } | { pick: null; line: string };

export interface LocalsLedger {
  /** localId → secretId */
  deals: Record<string, string>;
  provenClues: string[];
  /** Secrets proven one at a time (the ones that carry no clue). */
  provenSecrets: string[];
}

export const EMPTY_LEDGER: LocalsLedger = { deals: {}, provenClues: [], provenSecrets: [] };

/** firestore.rules enforces the same numbers. */
export const LOCAL_LIMITS = { name: 40, species: 40, job: 60, want: 120, line: 80 } as const;
