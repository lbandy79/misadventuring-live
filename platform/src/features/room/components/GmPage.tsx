import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '@mtp/lib/auth';
import {
  addLocalByHand,
  approveLocals,
  carriesClue,
  clearAsk,
  clearMoment,
  countHolders,
  findApproach,
  fireMoment,
  isProven,
  isWriteIn,
  sendBackLocal,
  setClueProven,
  setSecretProven,
  setSwitch,
  subscribeToAsks,
  subscribeToDeck,
  subscribeToLedger,
  subscribeToLive,
  subscribeToLocals,
  subscribeToShow,
  type Ask,
  type AskState,
  type Local,
  type LocalsDeck,
  type LocalsLedger,
  type LocalsLive,
  type LocalsMoment,
  type LocalsShow,
} from '@mtp/lib/locals';
import { useWakeLock } from '../../../components/spotlight/useWakeLock';
import { useSubscription } from '../useSubscription';
import { CrewGate } from './CrewGate';
import { DraftForm } from './DraftForm';
import { PaperCards } from './PaperCards';
import { RoomNotice, RoomShell } from './RoomShell';
import { ShowFilePanel } from './ShowFilePanel';

/** /room/:showId/gm — the whole night from one thumb, in the order it happens. */
export function GmPage() {
  const { isAdmin } = useAuth();
  return (
    <CrewGate allowed={isAdmin} who="GM">
      <Console />
    </CrewGate>
  );
}

/** Runs a GM action, one at a time, and says so if it fails. */
type Run = (action: () => Promise<unknown>) => Promise<void>;

function Console() {
  const { showId = '' } = useParams();
  useWakeLock();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const show = useSubscription<LocalsShow | null>((ok, no) => subscribeToShow(showId, ok, no), [showId]);
  const deck = useSubscription<LocalsDeck | null>((ok, no) => subscribeToDeck(showId, ok, no), [showId]);
  const live = useSubscription<LocalsLive>((ok, no) => subscribeToLive(showId, ok, no), [showId]);
  const ledger = useSubscription<LocalsLedger>((ok, no) => subscribeToLedger(showId, ok, no), [showId]);
  const locals = useSubscription<Local[]>((ok, no) => subscribeToLocals(showId, ok, no), [showId]);
  const byPhone = !!show.value?.approaches?.length;
  const asks = useSubscription<Ask[]>(
    byPhone ? (ok, no) => subscribeToAsks(showId, ok, no) : null,
    [showId, byPhone],
  );

  const run: Run = async (action) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      console.error('GM action failed:', err);
      setError("That didn't go through. Check the wifi and tap it again.");
    } finally {
      setBusy(false);
    }
  };

  if ([show, deck, live, ledger, locals].some((s) => s.failed)) {
    return (
      <RoomShell>
        <RoomNotice title="Lost the room."><p>Check the wifi and reload. The paper deck still works.</p></RoomNotice>
      </RoomShell>
    );
  }
  if (show.value === undefined || deck.value === undefined || !live.value || !ledger.value || !locals.value) {
    return <RoomShell><p className="room-note" role="status">Opening the box…</p></RoomShell>;
  }
  const file = show.value && deck.value ? { show: show.value, deck: deck.value } : null;
  const dealt = Object.keys(ledger.value.deals).length;

  return (
    <RoomShell show={show.value}>
      <div className="room-screen-only">
        <h1 className="room-title">{show.value?.showName ?? 'New show'}</h1>
        <p className="room-error" role="alert">{error}</p>
        {file && (
          <>
            <Door {...{ showId, show: file.show, live: live.value, locals: locals.value, busy, run }} />
            <Table {...{ showId, live: live.value, deck: file.deck, ledger: ledger.value, byPhone, busy, run }} />
            {byPhone && <Asks {...{ show: file.show, asks: asks.value ?? [], failed: asks.failed, locals: locals.value, busy, run }} />}
            <Roster {...{ showId, deck: file.deck, ledger: ledger.value, locals: locals.value, asks: asks.value ?? [], busy, run }} />
            <NoPhone showId={showId} show={file.show} />
          </>
        )}
        <ShowFilePanel showId={showId} file={file} dealt={dealt} />
      </div>
      {file && <PaperCards file={file} />}
    </RoomShell>
  );
}

function Switch({ on, label, busy, onFlip }: { on: boolean; label: string; busy: boolean; onFlip: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="room-switch" disabled={busy} onClick={onFlip}>
      <span>{label}</span>
      <strong>{on ? 'Open' : 'Closed'}</strong>
    </button>
  );
}

function Door({ showId, show, live, locals, busy, run }: {
  showId: string; show: LocalsShow; live: LocalsLive; locals: Local[]; busy: boolean; run: Run;
}) {
  const waiting = locals.filter((l) => l.status === 'pending');
  const wroteIn = (l: Local) => isWriteIn(l.job, show.jobs) || isWriteIn(l.want, show.wants);
  const plain = waiting.filter((l) => !wroteIn(l));
  // Write-ins first: they're the ones that need reading.
  const queue = [...waiting.filter(wroteIn), ...plain];
  return (
    <section className="page-card">
      <h2>At the door</h2>
      <Switch
        on={live.doorsOpen}
        label="Doors"
        busy={busy}
        onFlip={() => run(() => setSwitch(showId, { doorsOpen: !live.doorsOpen }))}
      />
      <p className="room-note" role="status">
        {waiting.length === 0 ? 'Nobody waiting.' : `${waiting.length} waiting.`}
      </p>
      {plain.length > 1 && (
        <button
          type="button"
          className="btn-primary btn-block room-tap"
          disabled={busy}
          onClick={() => run(() => approveLocals(showId, plain.map((l) => l.id)))}
        >
          Let in all {plain.length} without write-ins
        </button>
      )}
      <ul className="room-queue">
        {queue.map((l) => (
          <li key={l.id}>
            <strong>{l.name}</strong>
            <span>{l.species}</span>
            <Answer label="Job" value={l.job} options={show.jobs} />
            <Answer label="Want" value={l.want} options={show.wants} />
            <div className="room-row">
              <button type="button" className="btn-primary room-tap" disabled={busy}
                aria-label={`Let in ${l.name}`} onClick={() => run(() => approveLocals(showId, [l.id]))}>
                Let in
              </button>
              <button type="button" className="btn-secondary room-tap" disabled={busy}
                aria-label={`Send back ${l.name}`} onClick={() => run(() => sendBackLocal(l))}>
                Send back
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Answer({ label, value, options }: { label: string; value: string; options: string[] }) {
  return (
    <span>
      {label}: {value} {isWriteIn(value, options) && <em className="room-flag">Write-in</em>}
    </span>
  );
}

function Table({ showId, live, deck, ledger, byPhone, busy, run }: {
  showId: string; live: LocalsLive; deck: LocalsDeck; ledger: LocalsLedger; byPhone: boolean; busy: boolean; run: Run;
}) {
  const holders = countHolders(deck, ledger);
  return (
    <section className="page-card">
      <h2>On stage</h2>
      <Switch
        on={live.listOpen}
        label="Players' list"
        busy={busy}
        onFlip={() => run(() => setSwitch(showId, { listOpen: !live.listOpen }))}
      />
      {byPhone && (
        <Switch
          on={live.asksOpen}
          label="Asking by phone"
          busy={busy}
          onFlip={() => run(() => setSwitch(showId, { asksOpen: !live.asksOpen }))}
        />
      )}
      {deck.clues.length > 0 && <h3>When a clue comes true, tap it</h3>}
      {deck.clues.map((c) => {
        const proven = ledger.provenClues.includes(c.id);
        return (
          <button
            key={c.id}
            type="button"
            className="room-switch"
            aria-pressed={proven}
            disabled={busy}
            onClick={() => run(() => setClueProven(showId, c.id, !proven))}
          >
            <span>{c.label}</span>
            <strong>{proven ? 'True' : `Held by ${holders[c.id]}`}</strong>
          </button>
        );
      })}
      {deck.moments.map((m) => (
        <MomentButton key={m.id} moment={m} fired={live.moment?.id === m.id} busy={busy}
          onFire={() => run(() => fireMoment(showId, m))} onClear={() => run(() => clearMoment(showId))} />
      ))}
    </section>
  );
}

/** Every phone in the room lights up, so it takes two taps. */
function MomentButton({ moment, fired, busy, onFire, onClear }: {
  moment: LocalsMoment; fired: boolean; busy: boolean; onFire: () => void; onClear: () => void;
}) {
  const [armed, setArmed] = useState(false);
  if (fired) {
    return (
      <div className="room-big">
        <p role="status">{moment.label}: every phone has it.</p>
        <button type="button" className="btn-secondary btn-block room-tap" disabled={busy} onClick={onClear}>
          Take it off the phones
        </button>
      </div>
    );
  }
  return (
    <div className="room-big">
      {armed ? (
        <div className="room-row">
          <button type="button" className="btn-primary room-tap" disabled={busy}
            onClick={() => { setArmed(false); onFire(); }}>
            Yes, every phone
          </button>
          <button type="button" className="btn-secondary room-tap" onClick={() => setArmed(false)}>Not yet</button>
        </div>
      ) : (
        <button type="button" className="btn-primary btn-block room-tap" disabled={busy} onClick={() => setArmed(true)}>
          {moment.label}
        </button>
      )}
    </div>
  );
}

const STANDING: Record<AskState, string> = {
  called: 'rolling', worked: 'it worked', failed: 'it failed', told: 'got the secret', shut: 'shut out', free: 'no luck',
};

/** Who asked whom. Nothing here needs the GM unless a player's phone dies. */
function Asks({ show, asks, failed, locals, busy, run }: {
  show: LocalsShow; asks: Ask[]; failed: boolean; locals: Local[]; busy: boolean; run: Run;
}) {
  const names = new Map(locals.map((l) => [l.id, l.name]));
  const latest = [...asks].sort((a, b) => Number(b.askId) - Number(a.askId));
  return (
    <details className="page-card">
      <summary>Who's been asked ({asks.length})</summary>
      {failed && <p>Asking by phone isn't working. The database rules may need deploying. Play it out loud.</p>}
      <ul className="room-queue">
        {latest.map((a) => (
          <li key={a.id}>
            <strong>{names.get(a.id) ?? 'Someone who left'}</strong>
            <span>{a.player}, {findApproach(show, a.approach)?.label ?? a.approach}: {STANDING[a.state]}.</span>
            {a.state !== 'free' && (
              <button type="button" className="btn-secondary room-tap" disabled={busy}
                aria-label={`Let ${names.get(a.id) ?? 'them'} be asked again`} onClick={() => run(() => clearAsk(a.id))}>
                Let them be asked again
              </button>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}

function Roster({ showId, deck, ledger, locals, asks, busy, run }: {
  showId: string; deck: LocalsDeck; ledger: LocalsLedger; locals: Local[]; asks: Ask[]; busy: boolean; run: Run;
}) {
  const inRoom = locals.filter((l) => l.status === 'approved');
  const byId = new Map(deck.secrets.map((s) => [s.id, s]));
  return (
    <details className="page-card">
      <summary>In the room ({inRoom.length})</summary>
      <ul className="room-queue">
        {inRoom.map((l) => {
          const secret = byId.get(ledger.deals[l.id]);
          const proven = !!secret && isProven(secret, ledger);
          return (
            <li key={l.id}>
              <strong>{l.name}</strong>
              <span>{l.species}. {l.job}. {!l.ownerUid && 'Paper card.'}</span>
              <span>Wants: {l.want}</span>
              {secret && (
                <span>
                  Secret {secret.id} ({secret.isTrue ? (proven ? 'true, and they know' : 'true') : 'false'}): {secret.text}
                </span>
              )}
              <div className="room-row">
                {secret?.isTrue && !carriesClue(secret) && (
                  <button type="button" className="btn-secondary room-tap" disabled={busy}
                    onClick={() => run(() => setSecretProven(showId, secret.id, !proven))}>
                    {proven ? 'Take back' : 'It came true'}
                  </button>
                )}
                <button type="button" className="btn-secondary room-tap" disabled={busy}
                  aria-label={`Take ${l.name} off the list`} onClick={() => run(async () => {
                    await sendBackLocal(l);
                    // They come back with a new secret, so the old ask is over.
                    if (asks.some((a) => a.id === l.id)) await clearAsk(l.id);
                  })}>
                  Take off the list
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function NoPhone({ showId, show }: { showId: string; show: LocalsShow }) {
  const [card, setCard] = useState<{ name: string; secretId: string } | null>(null);
  const [round, setRound] = useState(0);
  return (
    <details className="page-card">
      <summary>Guest without a phone</summary>
      <p role="status">{card && <strong>Give {card.name} paper card {card.secretId}.</strong>}</p>
      <DraftForm
        key={round}
        show={show}
        submitLabel="Put them on the list"
        onSubmit={async (draft) => {
          const secret = await addLocalByHand(showId, draft);
          setCard({ name: draft.name.trim(), secretId: secret.id });
          setRound((n) => n + 1);
        }}
      />
    </details>
  );
}
