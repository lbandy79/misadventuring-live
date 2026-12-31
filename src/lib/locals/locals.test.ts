import { describe, expect, it } from 'vitest';
import example from '../../../docs/room/example-show.json';
import { canAsk, endState, repliesFor } from './asks';
import { isBlocked } from './cleanLine';
import { COPIES_PER_CLUE, countHolders, isProven, isWriteIn, pickPiece, pickSecret } from './dealing';
import { EMPTY_LEDGER, type Ask, type AskState, type LocalsApproach, type LocalsDeck, type LocalsLedger, type LocalsSecret } from './types';
import { validateShowFile } from './validateShowFile';

// Shaped like a real night: five clues, two of which lean on tied secrets.
const CLUES = ['who', 'where', 'what', 'when', 'from'];
const clueSecret = (id: string, clue: string, extra: Partial<LocalsSecret> = {}): LocalsSecret => ({
  id, clue, text: `secret ${id}`, isTrue: true, ...extra,
});
const deck: LocalsDeck = {
  clues: CLUES.map((id) => ({ id, label: id })),
  secrets: [
    clueSecret('1', 'who'),
    clueSecret('2', 'where'),
    clueSecret('3', 'what'),
    clueSecret('4', 'when', { job: 'Bell ringer' }),
    clueSecret('5', 'from', { job: 'Sled driver' }),
    clueSecret('9', 'when', { job: 'Odds keeper' }),
    clueSecret('10', 'from'),
    clueSecret('13', 'what', { want: 'One true vision' }),
    clueSecret('14', 'when'),
    clueSecret('15', 'from', { job: 'Clerk' }),
    { id: '16', text: 'trouble', isTrue: true },
    { id: '17', text: 'more trouble', isTrue: true },
  ],
  moments: [],
};
const anyone = { job: 'Cook', want: 'A nap' };

function dealAll(guests: { job: string; want: string }[], d = deck): LocalsLedger {
  const ledger: LocalsLedger = { ...EMPTY_LEDGER, deals: {} };
  guests.forEach((g, i) => { ledger.deals[`g${i}`] = pickSecret(d, ledger, g).id; });
  return ledger;
}
const missing = (ledger: LocalsLedger) =>
  Object.values(countHolders(deck, ledger)).filter((n) => n === 0).length;

describe('pickSecret', () => {
  it('gives five ordinary guests all five clues', () => {
    expect(missing(dealAll(Array(5).fill(anyone)))).toBe(0);
  });

  it('still covers every clue by seven guests when the tied jobs are all taken', () => {
    const picky = [
      { job: 'Bell ringer', want: '' }, { job: 'Odds keeper', want: '' },
      { job: 'Sled driver', want: '' }, { job: 'Clerk', want: '' },
      { job: 'Cook', want: 'One true vision' },
    ];
    expect(missing(dealAll([...picky, anyone, anyone]))).toBe(0);
  });

  it('matches a picked job once, then treats the next one like anybody', () => {
    const ledger = dealAll([{ job: 'bell ringer ', want: '' }, { job: 'Bell ringer', want: '' }]);
    expect(ledger.deals.g0).toBe('4');
    expect(ledger.deals.g1).not.toBe('4');
  });

  it('never gives a tied secret to someone who did not pick it', () => {
    const dealt = Object.values(dealAll(Array(40).fill(anyone)).deals);
    for (const tied of ['4', '5', '9', '13', '15']) expect(dealt).not.toContain(tied);
  });

  it('puts every clue in the room three times, then moves on to trouble', () => {
    const ledger = dealAll(Array(17).fill(anyone));
    expect(Object.values(countHolders(deck, ledger))).toEqual(CLUES.map(() => COPIES_PER_CLUE));
    expect([ledger.deals.g15, ledger.deals.g16]).toEqual(['16', '17']);
  });

  it('mixes in false secrets, but only once every clue is out', () => {
    const lies = ['L1', 'L2'].map((id) => ({ id, text: id, isTrue: false }));
    const ledger = dealAll(Array(9).fill(anyone), { ...deck, secrets: [...deck.secrets, ...lies] });
    expect(missing(ledger)).toBe(0);
    expect(ledger.deals.g5).toBe('L1');
    expect(ledger.deals.g8).toBe('L2');
  });

  it('stops dealing a clue that is already proven', () => {
    const ledger: LocalsLedger = { deals: {}, provenClues: ['who'], provenSecrets: [] };
    expect(pickSecret(deck, ledger, anyone).clue).toBe('where');
  });

  it('keeps dealing after the deck runs out', () => {
    expect(Object.keys(dealAll(Array(200).fill(anyone)).deals)).toHaveLength(200);
  });
});

describe('isProven', () => {
  const ledger: LocalsLedger = { deals: {}, provenClues: ['who'], provenSecrets: ['16'] };
  it('covers a proven clue and a secret proven on its own', () => {
    expect(isProven(deck.secrets[0], ledger)).toBe(true);
    expect(isProven(deck.secrets[1], ledger)).toBe(false);
    expect(isProven(deck.secrets[10], ledger)).toBe(true);
  });
  it('is never true for a false secret, even about a proven clue', () => {
    expect(isProven({ id: 'x', text: '', isTrue: false, clue: 'who' }, ledger)).toBe(false);
  });
});

describe('small helpers', () => {
  it('shows one phone the same piece every time, and spreads pieces out', () => {
    const pieces = ['a', 'b', 'c'];
    expect(pickPiece(pieces, 'uid-1')).toBe(pickPiece(pieces, 'uid-1'));
    expect(new Set(Array.from({ length: 30 }, (_, i) => pickPiece(pieces, `uid-${i}`))).size).toBe(3);
  });
  it('spots a write-in whatever the capitals', () => {
    expect(isWriteIn('bell ringer', ['Bell ringer'])).toBe(false);
    expect(isWriteIn('Ghost', ['Bell ringer'])).toBe(true);
  });
});

describe('validateShowFile', () => {
  const copy = () => structuredClone(example) as any;

  it('accepts the example file', () => {
    expect(validateShowFile(example).problems).toEqual([]);
  });

  it('accepts numbers as secret ids', () => {
    const f = copy();
    f.deck.secrets[0].id = 1;
    expect(validateShowFile(f).file?.deck.secrets[0].id).toBe('1');
  });

  it.each([
    ['nonsense', () => 'hello', /"show" part/],
    ['a missing title', () => { const f = copy(); delete f.show.title; return f; }, /"title" is missing/],
    ['a job that is not in the list', () => { const f = copy(); f.deck.secrets[2].job = 'Diver'; return f; }, /"Diver" isn't in the job list/],
    ['an unknown clue', () => { const f = copy(); f.deck.secrets[0].clue = 'why'; return f; }, /no clue is called "why"/],
    ['a repeated secret', () => { const f = copy(); f.deck.secrets[1].id = '1'; return f; }, /"1" is there twice/],
    ['isTrue left out', () => { const f = copy(); delete f.deck.secrets[4].isTrue; return f; }, /"isTrue" should be true or false/],
    ['a clue only a tied secret carries', () => { const f = copy(); f.deck.secrets.splice(1, 1); return f; }, /clue "where": needs a true secret/],
    ['a bad colour', () => { const f = copy(); f.show.accent = 'red;'; return f; }, /should look like/],
  ])('explains %s', (_name, make, message) => {
    const result = validateShowFile(make());
    expect(result.file).toBeNull();
    expect(result.problems.join('\n')).toMatch(message);
  });
});

describe('isBlocked', () => {
  it.each([
    'Get lost.', "Who's asking?", 'What the hell do you want', 'Damn, no.', "I'll kick your butt", 'No!', 'Ask me at 10',
    'I heard the bells at 7 and 9', 'A big deal. I need a nap.', "Shh! It's a secret...", 'He passed the class', 'Coffee and beer, now!!!',
    'Look at the cook, good book', 'Sooo not my problem', 'I am a cat', 'We saw a ship', 'vast savvy',
  ])('lets "%s" through', (line) => expect(isBlocked(line)).toBe(false));

  it.each([
    'shit', 'sh1t', 's h i t', 's.h.i.t', 'shiiit', 'sh.it', 'f*ck off', 'fuuuck you', 'fuuck', 'fvck', 'fück', '$hit', 'mierda',
    'go kill yourself', 'call 407-555-0199', 'meet me at www.x.com', 'example.com', 'follow @someone',
  ])('blocks "%s"', (line) => expect(isBlocked(line)).toBe(true));
});

describe('asks', () => {
  const approach = example.show.approaches[1] as LocalsApproach;
  const ask = (state: AskState): Ask => ({
    id: 'room-x__u', showId: 'room-x', askId: '1', playerUid: 'p', player: 'Vell', approach: approach.id, state, muted: false,
  });

  it('ends as told, shut or free', () => {
    expect(endState(ask('worked'), approach)).toBe('told');
    expect(endState(ask('failed'), approach)).toBe('shut');
    expect(endState(ask('failed'), example.show.approaches[0] as LocalsApproach)).toBe('free');
    expect(endState(ask('called'), approach)).toBe('free');
  });
  it('shows replies that fit the roll, and none before it', () => {
    expect(repliesFor(ask('called'), approach)).toEqual([]);
    expect(repliesFor(ask('worked'), approach)).toEqual(approach.works.replies);
    expect(repliesFor(ask('failed'), approach)).toEqual(approach.fails.replies);
  });
  it('leaves a local alone once they have talked or walked off', () => {
    expect(canAsk(undefined)).toBe(true);
    expect(canAsk(ask('free'))).toBe(true);
    for (const s of ['called', 'worked', 'failed', 'told', 'shut'] as const) expect(canAsk(ask(s))).toBe(false);
  });
  it('explains a broken approach, and still takes a file without any', () => {
    const { approaches: _a, players: _p, ...plain } = example.show;
    expect(validateShowFile({ ...example, show: plain }).problems).toEqual([]);
    const { problems } = validateShowFile({
      ...example,
      show: { ...plain, approaches: [{ id: 'charm', label: 'Charm', doing: 'charming you', works: { note: 'x', replies: [] } }] },
    });
    expect(problems.join(' ')).toMatch(/works replies needs at least one/);
    expect(problems.join(' ')).toMatch(/"players" list/);
  });
});
