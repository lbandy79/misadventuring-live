import { useEffect, useState } from 'react';
import {
  endState,
  findApproach,
  hasPaperCard,
  hearSecret,
  isBlocked,
  moveAsk,
  muteLocal,
  repliesFor,
  REPLY_SECONDS,
  replyText,
  startAsk,
  subscribeToReply,
  type Ask,
  type AskState,
  type ListedLocal,
  type LocalsShow,
  type Reply,
} from '@mtp/lib/locals';
import { useSubscription } from '../useSubscription';

/** Runs one tap at a time and says so if it fails. */
function useAct() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function act(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      console.error('Player action failed:', err);
      setError("That didn't go through. Tap it again, or just play it out loud.");
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, setError, act };
}

/** Step one: how are you going to get it out of them? */
export function PickApproach({ showId, show, local, player, onBack }: {
  showId: string; show: LocalsShow; local: ListedLocal; player: string; onBack: () => void;
}) {
  const { busy, error, setError, act } = useAct();
  return (
    <section>
      <h1 className="room-title">{local.name}</h1>
      <p className="room-who">{local.species}. {local.job}.</p>
      <h2>How are you playing it?</h2>
      {show.approaches?.map((a) => (
        <button key={a.id} type="button" className="btn-primary btn-block room-tap room-reply" disabled={busy}
          onClick={() => act(async () => {
            if (!(await startAsk(showId, local.id, player, a.id))) setError(`Somebody got to ${local.name} first.`);
          })}>
          {a.label}
        </button>
      ))}
      <p className="room-error" role="alert">{error}</p>
      <button type="button" className="btn-secondary btn-block room-tap" onClick={onBack}>Back to the list</button>
    </section>
  );
}

/** The rest of it: call the name, roll, hear them out. */
export function Talk({ ask, local, show }: { ask: Ask; local: ListedLocal; show: LocalsShow }) {
  const { busy, error, act } = useAct();
  const approach = findApproach(show, ask.approach);
  const paper = hasPaperCard(local.id);
  const move = (state: AskState) => act(() => moveAsk(ask.id, state));

  return (
    <section>
      <p className="typewriter-label">{approach?.label}</p>
      <h1 className="room-title">{local.name}</h1>
      <p className="room-who">{local.species}. {local.job}.</p>
      {ask.state === 'called' ? (
        <>
          <p className="room-line">
            {paper
              ? `Call their name. ${local.name} has a paper card, so do it all out loud. Then roll.`
              : `Say it out loud: “${local.name}, check your phone.” Then roll.`}
          </p>
          <div className="room-row">
            <button type="button" className="btn-primary room-tap" disabled={busy} onClick={() => move('worked')}>
              It worked
            </button>
            <button type="button" className="btn-primary room-tap" disabled={busy} onClick={() => move('failed')}>
              It failed
            </button>
          </div>
          <button type="button" className="btn-secondary btn-block room-tap" disabled={busy} onClick={() => move('free')}>
            Never mind
          </button>
        </>
      ) : (
        <Heard {...{ ask, show, paper, busy, act }} onDone={() => move(endState(ask, approach))} />
      )}
      <p className="room-error" role="alert">{error}</p>
    </section>
  );
}

function Heard({ ask, show, paper, busy, act, onDone }: {
  ask: Ask; show: LocalsShow; paper: boolean; busy: boolean;
  act: (action: () => Promise<unknown>) => Promise<void>; onDone: () => void;
}) {
  const approach = findApproach(show, ask.approach);
  const outcome = ask.state === 'worked' ? approach?.works : approach?.fails;
  const reply = useSubscription<Reply | null>(
    paper ? null : (ok, no) => subscribeToReply(ask, ok, no),
    [ask.id, ask.askId, paper],
  );
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setQuiet(true), REPLY_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [ask.askId]);

  const line = reply.value?.line;
  // Checked again here, so skipping the check on the guest's phone gets nobody anywhere.
  const hidden = !!line && (ask.muted || isBlocked(line));
  const ready = paper || !!reply.value || quiet || reply.failed;

  return (
    <div role="status">
      {!ready && <p className="room-line">Waiting for them to answer…</p>}
      {reply.value && !hidden && <p className="room-said">“{replyText(reply.value, repliesFor(ask, approach))}”</p>}
      {hidden && <p>They said something not worth repeating. They only get the ready-made replies now.</p>}
      {ready && !reply.value && !paper && <p>They went quiet. Carry on without them.</p>}
      {ready && (
        <>
          {ask.state === 'worked' && <Secret localId={ask.id} />}
          <p>{outcome?.note}</p>
          <button type="button" className="btn-primary btn-block room-tap" disabled={busy}
            onClick={() => {
              // The filter caught it but nobody has muted them yet.
              if (hidden && !ask.muted) void act(() => muteLocal(ask.id)).then(onDone);
              else onDone();
            }}>
            Done. Eyes up
          </button>
          {line && !hidden && (
            <button type="button" className="btn-secondary btn-block room-tap room-reply" disabled={busy}
              onClick={() => act(() => muteLocal(ask.id))}>
              Hide what they wrote
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** What a local told this player. Asked for once; the rules decide who may hear it. */
export function Secret({ localId }: { localId: string }) {
  const [text, setText] = useState<string>();
  const [tries, setTries] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let gone = false;
    let retry: ReturnType<typeof setTimeout>;
    hearSecret(localId).then(
      (secret) => { if (!gone) { setText(secret); setFailed(false); } },
      (err) => {
        // This phone sees its own roll a moment before the database does.
        if (gone) return;
        if (tries < 3) retry = setTimeout(() => setTries((n) => n + 1), 700);
        else { console.error('Could not hear the secret:', err); setFailed(true); }
      },
    );
    return () => { gone = true; clearTimeout(retry); };
  }, [localId, tries]);
  return (
    <div className="room-secret">
      <h2 className="room-label">Their secret</h2>
      <p className="room-line">{failed ? "The wifi ate it. Ask them to read it out." : text ?? 'Leaning in…'}</p>
    </div>
  );
}
