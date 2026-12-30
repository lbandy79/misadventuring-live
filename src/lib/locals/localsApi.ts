/**
 * All Firestore access for the room. See types.ts for the collections.
 *
 * Every GM write that touches secrets goes through a transaction on the
 * ledger, so two GM devices can't deal the same card or miss a reveal.
 */

import { signInAnonymously } from 'firebase/auth';
import {
  collection,
  deleteField,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type DocumentReference,
  type Transaction,
} from 'firebase/firestore';
import { auth, db } from '../../firebase';
import { isProven, pickSecret } from './dealing';
import {
  DEFAULT_LIVE,
  EMPTY_LEDGER,
  LOCAL_LIMITS,
  type DealtSecret,
  type ListedLocal,
  type Local,
  type LocalDraft,
  type LocalsDeck,
  type LocalsLedger,
  type LocalsLive,
  type LocalsMoment,
  type LocalsSecret,
  type LocalsShow,
  type ShowFile,
} from './types';

type OnError = (err: Error) => void;

const showRef = (showId: string) => doc(db, 'locals-shows', showId);
const liveRef = (showId: string) => doc(db, 'locals-live', showId);
const deckRef = (showId: string) => doc(db, 'locals-decks', showId);
const ledgerRef = (showId: string) => doc(db, 'locals-ledger', showId);
const localRef = (id: string) => doc(db, 'locals', id);
const listRef = (id: string) => doc(db, 'locals-list', id);
const secretRef = (id: string) => doc(db, 'locals-secrets', id);

export const buildLocalId = (showId: string, uid: string) => `${showId}__${uid}`;

function watch<T>(ref: DocumentReference, onChange: (value: T | null) => void, onError: OnError) {
  return onSnapshot(ref, (snap) => onChange(snap.exists() ? (snap.data() as T) : null), onError);
}

function trimDraft(draft: LocalDraft): LocalDraft {
  return {
    name: draft.name.trim().slice(0, LOCAL_LIMITS.name),
    species: draft.species.trim().slice(0, LOCAL_LIMITS.species),
    job: draft.job.trim().slice(0, LOCAL_LIMITS.job),
    want: draft.want.trim().slice(0, LOCAL_LIMITS.want),
  };
}

// ─── Everyone ─────────────────────────────────────────────────────────────────

/** Guests never sign up; they get an anonymous uid that lasts as long as the browser. */
export async function ensureGuestSignedIn(): Promise<void> {
  if (!auth.currentUser) await signInAnonymously(auth);
}

export const subscribeToShow = (id: string, fn: (s: LocalsShow | null) => void, onError: OnError) =>
  watch<LocalsShow>(showRef(id), fn, onError);

export const subscribeToLive = (id: string, fn: (l: LocalsLive) => void, onError: OnError) =>
  watch<Partial<LocalsLive>>(liveRef(id), (l) => fn({ ...DEFAULT_LIVE, ...l }), onError);

// ─── Guest ────────────────────────────────────────────────────────────────────

export const subscribeToMyLocal = (
  showId: string,
  uid: string,
  fn: (l: Local | null) => void,
  onError: OnError,
) => {
  const id = buildLocalId(showId, uid);
  return watch<Omit<Local, 'id'>>(localRef(id), (l) => fn(l && { ...l, id }), onError);
};

export const subscribeToMySecret = (
  showId: string,
  uid: string,
  fn: (s: DealtSecret | null) => void,
  onError: OnError,
) => watch<DealtSecret>(secretRef(buildLocalId(showId, uid)), fn, onError);

/** Sends a local to the GM. Also how a guest answers one that was sent back. */
export async function submitLocal(showId: string, draft: LocalDraft): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('submitLocal: not signed in');
  await setDoc(localRef(buildLocalId(showId, uid)), {
    ...trimDraft(draft),
    showId,
    ownerUid: uid,
    status: 'pending',
    createdAt: Date.now(),
  });
}

// ─── Players ──────────────────────────────────────────────────────────────────

export function subscribeToList(showId: string, fn: (l: ListedLocal[]) => void, onError: OnError) {
  return onSnapshot(
    query(collection(db, 'locals-list'), where('showId', '==', showId)),
    (snap) =>
      fn(
        snap.docs
          .map((d) => ({ ...(d.data() as Omit<ListedLocal, 'id'>), id: d.id }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      ),
    onError,
  );
}

// ─── GM ───────────────────────────────────────────────────────────────────────

export const subscribeToDeck = (id: string, fn: (d: LocalsDeck | null) => void, onError: OnError) =>
  watch<LocalsDeck>(deckRef(id), fn, onError);

export const subscribeToLedger = (id: string, fn: (l: LocalsLedger) => void, onError: OnError) =>
  watch<Partial<LocalsLedger>>(ledgerRef(id), (l) => fn({ ...EMPTY_LEDGER, ...l }), onError);

export function subscribeToLocals(showId: string, fn: (l: Local[]) => void, onError: OnError) {
  return onSnapshot(
    query(collection(db, 'locals'), where('showId', '==', showId)),
    (snap) =>
      fn(
        snap.docs
          .map((d) => ({ ...(d.data() as Omit<Local, 'id'>), id: d.id }))
          .sort((a, b) => a.createdAt - b.createdAt),
      ),
    onError,
  );
}

export async function uploadShowFile(showId: string, file: ShowFile): Promise<void> {
  const batch = writeBatch(db);
  batch.set(showRef(showId), file.show);
  batch.set(deckRef(showId), file.deck);
  await batch.commit();
}

export async function setSwitch(
  showId: string,
  patch: Partial<Pick<LocalsLive, 'doorsOpen' | 'listOpen'>>,
): Promise<void> {
  await setDoc(liveRef(showId), patch, { merge: true });
}

/**
 * Makes the printed QR (/join) open this show. setCurrentShow in lib/shows
 * can't, because it only takes registered shows and a room is just a file.
 */
export async function pointJoinHere(showId: string): Promise<void> {
  await setDoc(
    doc(db, 'config', 'platform'),
    { currentShowId: showId, updatedAt: serverTimestamp() },
    { merge: true },
  );
}

/** The pieces travel with the firing, so nobody can read them early. */
export async function fireMoment(showId: string, moment: LocalsMoment): Promise<void> {
  const { id, title, pieces } = moment;
  await setDoc(
    liveRef(showId),
    { moment: { id, title, pieces, firedAt: Date.now() } },
    { merge: true },
  );
}

export async function clearMoment(showId: string): Promise<void> {
  await setDoc(liveRef(showId), { moment: null }, { merge: true });
}

async function readTable(tx: Transaction, showId: string) {
  const [deckSnap, ledgerSnap] = await Promise.all([tx.get(deckRef(showId)), tx.get(ledgerRef(showId))]);
  if (!deckSnap.exists()) throw new Error('Upload a show file first.');
  const ledger: LocalsLedger = { ...EMPTY_LEDGER, ...(ledgerSnap.data() as Partial<LocalsLedger>) };
  return { deck: deckSnap.data() as LocalsDeck, ledger: { ...ledger, deals: { ...ledger.deals } } };
}

function dealTo(tx: Transaction, local: Local, deck: LocalsDeck, ledger: LocalsLedger): LocalsSecret {
  const secret = pickSecret(deck, ledger, local);
  ledger.deals[local.id] = secret.id;
  const { showId, ownerUid, name, species, job } = local;
  tx.set(listRef(local.id), { showId, name, species, job });
  tx.set(secretRef(local.id), {
    showId,
    ownerUid,
    secretId: secret.id,
    text: secret.text,
    proven: isProven(secret, ledger),
  });
  return secret;
}

/** Puts locals on the players' list and deals each of them a secret. */
export async function approveLocals(showId: string, ids: string[]): Promise<void> {
  // Three writes a local; a transaction holds 500.
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    await runTransaction(db, async (tx) => {
      const { deck, ledger } = await readTable(tx, showId);
      const snaps = await Promise.all(chunk.map((id) => tx.get(localRef(id))));
      for (const snap of snaps) {
        const local = { ...(snap.data() as Omit<Local, 'id'>), id: snap.id };
        // Someone else approved or removed it while this was on its way.
        if (!snap.exists() || local.status !== 'pending') continue;
        dealTo(tx, local, deck, ledger);
        tx.update(snap.ref, { status: 'approved' });
      }
      tx.set(ledgerRef(showId), ledger);
    });
  }
}

/** For a guest with no phone. Returns the secret, so the GM can hand over the matching card. */
export async function addLocalByHand(showId: string, draft: LocalDraft): Promise<LocalsSecret> {
  const id = `${showId}__gm-${crypto.randomUUID()}`;
  return runTransaction(db, async (tx) => {
    const { deck, ledger } = await readTable(tx, showId);
    const local: Local = {
      ...trimDraft(draft),
      id,
      showId,
      ownerUid: null,
      status: 'approved',
      createdAt: Date.now(),
    };
    const secret = dealTo(tx, local, deck, ledger);
    const { id: _id, ...data } = local;
    tx.set(localRef(id), data);
    tx.set(ledgerRef(showId), ledger);
    return secret;
  });
}

/**
 * Sends a local back to its guest for another go, taking its secret and its
 * place on the list. One the GM added by hand has nobody to go back to, so
 * it is deleted.
 */
export async function sendBackLocal(local: Local): Promise<void> {
  const batch = writeBatch(db);
  if (local.ownerUid) batch.update(localRef(local.id), { status: 'returned' });
  else batch.delete(localRef(local.id));
  batch.delete(listRef(local.id));
  batch.delete(secretRef(local.id));
  batch.set(ledgerRef(local.showId), { deals: { [local.id]: deleteField() } }, { merge: true });
  await batch.commit();
}

async function setProven(
  showId: string,
  change: (ledger: LocalsLedger) => Partial<LocalsLedger>,
): Promise<void> {
  await runTransaction(db, async (tx) => {
    const { deck, ledger: before } = await readTable(tx, showId);
    const after = { ...before, ...change(before) };
    const byId = new Map(deck.secrets.map((s) => [s.id, s]));
    for (const [localId, secretId] of Object.entries(after.deals)) {
      const secret = byId.get(secretId);
      if (!secret) continue;
      const proven = isProven(secret, after);
      if (proven !== isProven(secret, before)) tx.update(secretRef(localId), { proven });
    }
    tx.set(ledgerRef(showId), after);
  });
}

const toggled = (list: string[], id: string, on: boolean) =>
  on ? [...new Set([...list, id])] : list.filter((x) => x !== id);

/** Tells everyone holding a true secret about this clue that they were right. */
export const setClueProven = (showId: string, clueId: string, on: boolean) =>
  setProven(showId, (l) => ({ provenClues: toggled(l.provenClues, clueId, on) }));

/** The same, for one secret that isn't part of a clue. */
export const setSecretProven = (showId: string, secretId: string, on: boolean) =>
  setProven(showId, (l) => ({ provenSecrets: toggled(l.provenSecrets, secretId, on) }));
