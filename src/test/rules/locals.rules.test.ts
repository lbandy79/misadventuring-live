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
