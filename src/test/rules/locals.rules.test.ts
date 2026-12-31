/**
 * Firestore security-rules tests for the room (src/lib/locals).
 *
 * What matters: a guest can only ever read their own secret, nobody but the
 * GM can read the deck, and a guest's text reaches the players' list only
 * through the GM. Runs against the emulator: `npm run test:rules`.
 */

import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';

const ADMIN = { uid: 'admin-uid', email: 'gm@example.com' };
const CAST = { uid: 'cast-uid', email: 'player@example.com' };
const GUEST = 'anon-guest';
const STRANGER = 'anon-stranger';
const SHOW = 'room-2027-01-16';
const CLOSED = 'room-closed';

let env: RulesTestEnvironment;

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8089').split(':');
const verified = (who: typeof ADMIN) =>
  env.authenticatedContext(who.uid, { email: who.email, email_verified: true }).firestore();
const asAdmin = () => verified(ADMIN);
const asCast = () => verified(CAST);
const anon = (uid: string) =>
  env.authenticatedContext(uid, { firebase: { sign_in_provider: 'anonymous' } }).firestore();
const asNobody = () => env.unauthenticatedContext().firestore();

const idFor = (uid: string, showId = SHOW) => `${showId}__${uid}`;
/** Exactly what localsApi.submitLocal writes. */
const newLocal = (uid: string, extra: Record<string, unknown> = {}) => ({
  name: 'Marta', species: 'Human', job: 'Tea seller', want: 'A quiet night',
  showId: SHOW, ownerUid: uid, status: 'pending', createdAt: 1, ...extra,
});
const seed = (path: string, id: string, data: Record<string, unknown>) =>
  env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), path, id), data); });

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-locals-rules',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host, port: Number(port) },
  });
});
beforeEach(async () => {
  await env.clearFirestore();
  await seed('config', 'admins', { emails: [ADMIN.email] });
  await seed('config', 'cast', { emails: [CAST.email] });
  await seed('locals-live', SHOW, { doorsOpen: true, listOpen: false });
  await seed('locals-live', CLOSED, { doorsOpen: false });
  await seed('locals-shows', SHOW, { showName: 'Test' });
  await seed('locals-decks', SHOW, { secrets: [] });
  await seed('locals-ledger', SHOW, { deals: {} });
});
afterAll(() => env.cleanup());

describe('making a local', () => {
  const create = (uid: string, data: Record<string, unknown>, id = idFor(uid)) =>
    setDoc(doc(anon(uid), 'locals', id), data);

  it('works while the doors are open', () => assertSucceeds(create(GUEST, newLocal(GUEST))));
  it('fails while they are closed', () =>
    assertFails(create(GUEST, newLocal(GUEST, { showId: CLOSED }), idFor(GUEST, CLOSED))));
  it('fails for a show that does not exist', () =>
    assertFails(create(GUEST, newLocal(GUEST, { showId: 'nope' }), idFor(GUEST, 'nope'))));
  it('fails signed out', () =>
    assertFails(setDoc(doc(asNobody(), 'locals', idFor(GUEST)), newLocal(GUEST))));
  it("fails at someone else's id, or a second id", async () => {
    await assertFails(create(STRANGER, newLocal(STRANGER), idFor(GUEST)));
    await assertFails(create(GUEST, newLocal(GUEST), `${idFor(GUEST)}-2`));
  });
  it('cannot approve itself', () => assertFails(create(GUEST, newLocal(GUEST, { status: 'approved' }))));
  it.each([
    ['a long name', { name: 'x'.repeat(41) }],
    ['a long job', { job: 'x'.repeat(61) }],
    ['a long want', { want: 'x'.repeat(121) }],
    ['an empty name', { name: '' }],
    ['a name that is not text', { name: { a: 1 } }],
    ['an extra field', { note: 'hi' }],
  ])('refuses %s', (_label, extra) => assertFails(create(GUEST, newLocal(GUEST, extra))));

  it('is locked once sent, so the GM lets in the text they read', async () => {
    const ref = doc(anon(GUEST), 'locals', idFor(GUEST));
    for (const status of ['pending', 'approved']) {
      await seed('locals', idFor(GUEST), newLocal(GUEST, { status }));
      await assertFails(setDoc(ref, newLocal(GUEST, { name: 'Rude' })));
    }
  });
  it('can be tried again after it is sent back, even with the doors closed', async () => {
    await seed('locals-live', SHOW, { doorsOpen: false });
    await seed('locals', idFor(GUEST), newLocal(GUEST, { status: 'returned' }));
    await assertSucceeds(setDoc(doc(anon(GUEST), 'locals', idFor(GUEST)), newLocal(GUEST)));
  });
});

describe('reading', () => {
  const allOf = (path: string) => (db: ReturnType<typeof anon>) =>
    getDocs(query(collection(db, path), where('showId', '==', SHOW)));

  beforeEach(async () => {
    await seed('locals', idFor(GUEST), newLocal(GUEST));
    await seed('locals-secrets', idFor(GUEST), { showId: SHOW, ownerUid: GUEST, text: 'shh' });
    await seed('locals-list', idFor(GUEST), { showId: SHOW, name: 'Marta' });
  });

  it('lets guests read the show and the switches', async () => {
    await assertSucceeds(getDoc(doc(asNobody(), 'locals-shows', SHOW)));
    await assertSucceeds(getDoc(doc(asNobody(), 'locals-live', SHOW)));
  });
  it.each(['locals', 'locals-secrets'])('keeps %s to its owner and the GM', async (path) => {
    await assertSucceeds(getDoc(doc(anon(GUEST), path, idFor(GUEST))));
    await assertSucceeds(getDoc(doc(asAdmin(), path, idFor(GUEST))));
    await assertSucceeds(allOf(path)(asAdmin()));
    for (const db of [anon(STRANGER), asCast(), asNobody()]) {
      await assertFails(getDoc(doc(db, path, idFor(GUEST))));
      await assertFails(allOf(path)(db));
    }
    await assertFails(allOf(path)(anon(GUEST)));
  });
  it('lets a guest listen for a secret they have not been dealt yet', () =>
    assertSucceeds(getDoc(doc(anon(STRANGER), 'locals-secrets', idFor(STRANGER)))));
  it('shows the list to the cast and nobody else', async () => {
    await assertSucceeds(allOf('locals-list')(asCast()));
    await assertFails(allOf('locals-list')(anon(GUEST)));
  });
  it.each(['locals-decks', 'locals-ledger'])('keeps %s to the GM', async (path) => {
    await assertSucceeds(getDoc(doc(asAdmin(), path, SHOW)));
    for (const db of [anon(GUEST), asCast(), asNobody()]) await assertFails(getDoc(doc(db, path, SHOW)));
  });
});

describe('GM-only writes', () => {
  it.each(['locals-shows', 'locals-live', 'locals-decks', 'locals-ledger', 'locals-list', 'locals-secrets'])(
    'refuses guests and cast on %s',
    async (path) => {
      const id = path === 'locals-list' || path === 'locals-secrets' ? idFor(GUEST) : SHOW;
      for (const db of [anon(GUEST), asCast()]) {
        await assertFails(setDoc(doc(db, path, id), { showId: SHOW }));
        await assertFails(deleteDoc(doc(db, path, id)));
      }
      await assertSucceeds(setDoc(doc(asAdmin(), path, id), { showId: SHOW }));
    },
  );
  it('lets the GM add a local by hand', () =>
    assertSucceeds(
      setDoc(doc(asAdmin(), 'locals', `${SHOW}__gm-1`), newLocal('x', { ownerUid: null, status: 'approved' })),
    ));
});

describe('asking a local by phone', () => {
  const LOCAL = idFor(GUEST);
  const RIVAL = { uid: 'cast-2', email: 'player2@example.com' };
  const newAsk = (extra: Record<string, unknown> = {}) => ({
    showId: SHOW, askId: '100', playerUid: CAST.uid, player: 'Vell', approach: 'charm', state: 'called', muted: false, ...extra,
  });
  const reply = (extra: Record<string, unknown> = {}) => ({
    showId: SHOW, localId: LOCAL, askId: '100', ownerUid: GUEST, playerUid: CAST.uid, pick: 0, line: null, ...extra,
  });
  const askRef = (db: ReturnType<typeof anon>, id = LOCAL) => doc(db, 'locals-asks', id);
  const replyRef = (db: ReturnType<typeof anon>, askId = '100') => doc(db, 'locals-replies', `${LOCAL}__${askId}`);

  beforeEach(async () => {
    await seed('config', 'cast', { emails: [CAST.email, RIVAL.email] });
    await seed('locals-live', SHOW, { doorsOpen: true, asksOpen: true });
    await seed('locals-list', LOCAL, { showId: SHOW, name: 'Marta' });
    await seed('locals-secrets', LOCAL, { showId: SHOW, ownerUid: GUEST, text: 'shh' });
  });

  it('lets a player start one, and nobody else', async () => {
    await assertFails(setDoc(askRef(anon(GUEST)), newAsk({ playerUid: GUEST })));
    await assertFails(setDoc(askRef(asCast()), newAsk({ playerUid: RIVAL.uid })));
    await assertFails(setDoc(askRef(asCast()), newAsk({ state: 'worked' })));
    await assertFails(setDoc(askRef(asCast(), idFor(STRANGER)), newAsk()));
    await assertSucceeds(setDoc(askRef(asCast()), newAsk()));
  });
  it('only while asking is on', async () => {
    await seed('locals-live', SHOW, { doorsOpen: true });
    await assertFails(setDoc(askRef(asCast()), newAsk()));
  });
  it('goes one step at a time, by the player who started it', async () => {
    await seed('locals-asks', LOCAL, newAsk());
    await assertFails(updateDoc(askRef(verified(RIVAL)), { state: 'worked' }));
    await assertFails(setDoc(askRef(verified(RIVAL)), newAsk({ playerUid: RIVAL.uid, askId: '101' })));
    await assertFails(updateDoc(askRef(anon(GUEST)), { state: 'failed' }));
    await assertFails(updateDoc(askRef(asCast()), { state: 'told' }));
    await assertSucceeds(updateDoc(askRef(asCast()), { state: 'worked' }));
    await assertFails(updateDoc(askRef(asCast()), { state: 'failed' }));
    await assertSucceeds(updateDoc(askRef(asCast()), { state: 'told' }));
    await assertFails(setDoc(askRef(asCast()), newAsk({ askId: '101' })));
    await assertSucceeds(deleteDoc(askRef(asAdmin())));
  });
  it('can be tried again once it is free, and stays muted', async () => {
    await seed('locals-asks', LOCAL, newAsk({ state: 'free', muted: true }));
    const again = { playerUid: RIVAL.uid, askId: '101' };
    await assertFails(setDoc(askRef(verified(RIVAL)), newAsk(again)));
    await assertSucceeds(setDoc(askRef(verified(RIVAL)), newAsk({ ...again, muted: true })));
  });
  it('opens the secret only to the player whose roll worked', async () => {
    const hear = (db: ReturnType<typeof anon>) => getDoc(doc(db, 'locals-secrets', LOCAL));
    for (const state of ['called', 'failed', 'shut', 'free']) {
      await seed('locals-asks', LOCAL, newAsk({ state }));
      await assertFails(hear(asCast()));
    }
    for (const state of ['worked', 'told']) {
      await seed('locals-asks', LOCAL, newAsk({ state }));
      await assertSucceeds(hear(asCast()));
      await assertFails(hear(verified(RIVAL)));
      await assertFails(hear(anon(STRANGER)));
    }
  });
  it('takes one reply per ask, from the guest, after the roll', async () => {
    await seed('locals-asks', LOCAL, newAsk());
    await assertFails(setDoc(replyRef(anon(GUEST)), reply()));
    await seed('locals-asks', LOCAL, newAsk({ state: 'failed' }));
    await assertFails(setDoc(replyRef(anon(STRANGER)), reply({ ownerUid: STRANGER })));
    await assertFails(setDoc(replyRef(anon(GUEST), '99'), reply({ askId: '99' })));
    await assertFails(setDoc(replyRef(anon(GUEST)), reply({ playerUid: RIVAL.uid })));
    await assertFails(setDoc(replyRef(anon(GUEST)), reply({ pick: null, line: 'x'.repeat(81) })));
    await assertFails(setDoc(replyRef(anon(GUEST)), reply({ line: 'both' })));
    await assertSucceeds(setDoc(replyRef(anon(GUEST)), reply({ pick: null, line: 'Get lost.' })));
    await assertFails(setDoc(replyRef(anon(GUEST)), reply()));
  });
  it('takes only ready-made replies from a muted guest', async () => {
    await seed('locals-asks', LOCAL, newAsk({ state: 'worked', muted: true }));
    await assertFails(setDoc(replyRef(anon(GUEST)), reply({ pick: null, line: 'Hi' })));
    await assertSucceeds(setDoc(replyRef(anon(GUEST)), reply()));
  });
  it('shows a reply to its writer, its player and the GM', async () => {
    await assertSucceeds(getDoc(replyRef(asCast())));
    await seed('locals-replies', `${LOCAL}__100`, reply());
    for (const db of [asCast(), anon(GUEST), asAdmin()]) await assertSucceeds(getDoc(replyRef(db)));
    for (const db of [verified(RIVAL), anon(STRANGER), asNobody()]) await assertFails(getDoc(replyRef(db)));
    await assertFails(getDocs(query(collection(asCast(), 'locals-replies'), where('playerUid', '==', CAST.uid))));
  });
  it('shows asks to the cast and to the guest being asked', async () => {
    await seed('locals-asks', LOCAL, newAsk());
    await assertSucceeds(getDocs(query(collection(asCast(), 'locals-asks'), where('showId', '==', SHOW))));
    await assertSucceeds(getDoc(askRef(anon(GUEST))));
    await assertFails(getDoc(askRef(anon(STRANGER))));
  });
});
