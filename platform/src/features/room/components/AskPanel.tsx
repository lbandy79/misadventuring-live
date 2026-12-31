import { useState, type FormEvent } from 'react';
import {
  findApproach,
  isBlocked,
  LOCAL_LIMITS,
  repliesFor,
  replyText,
  sendReply,
  subscribeToMyAsk,
  subscribeToReply,
  type Ask,
  type LocalsShow,
  type Reply,
} from '@mtp/lib/locals';
import { useSubscription } from '../useSubscription';

/**
 * The guest's side of an ask: who wants a word, then replies that fit the
 * player's roll. One tap is enough. Shows nothing when nobody is asking.
 */
export function AskPanel({ localId, show }: { localId: string; show: LocalsShow }) {
  // If this fails the guest still has their card and can answer out loud.
  const { value: ask } = useSubscription<Ask | null>((ok, no) => subscribeToMyAsk(localId, ok, no), [localId]);
  return (
    <div role="status">
      {ask && ask.state !== 'free' && <Asked key={ask.askId} ask={ask} show={show} />}
    </div>
  );
}

function Asked({ ask, show }: { ask: Ask; show: LocalsShow }) {
  const approach = findApproach(show, ask.approach);
  const replies = repliesFor(ask, approach);
  const reply = useSubscription<Reply | null>((ok, no) => subscribeToReply(ask, ok, no), [ask.id, ask.askId]);

  if (ask.state === 'called') {
    return (
      <section className="room-ask">
        <h2>{ask.player} wants a word.</h2>
        <p>{ask.player} is {approach?.doing ?? 'talking to you'}. Eyes up while they roll.</p>
      </section>
    );
  }
  const talked = ask.state === 'worked' || ask.state === 'told';
  if (reply.value || ask.state === 'told' || ask.state === 'shut') {
    const said = reply.value && replyText(reply.value, talked ? approach?.works.replies ?? [] : approach?.fails.replies ?? []);
    return (
      <section className="room-ask">
        <h2>{talked ? `You told ${ask.player}.` : `You kept it from ${ask.player}.`}</h2>
        {said && <p>You said: “{said}”</p>}
        <p>Now eyes up.</p>
      </section>
    );
  }
  return (
    <section className="room-ask">
      <h2>{talked ? `It worked. ${ask.player} gets your secret.` : `It didn't work. You keep your secret.`}</h2>
      <Answer ask={ask} replies={replies} />
    </section>
  );
}

function Answer({ ask, replies }: { ask: Ask; replies: string[] }) {
  const [line, setLine] = useState('');
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');

  async function send(reply: Reply) {
    if (sending) return;
    setSending(true);
    setProblem('');
    try {
      await sendReply(ask, reply);
    } catch (err) {
      console.error('Reply failed:', err);
      setProblem("That didn't go through. Just say it out loud.");
    } finally {
      setSending(false);
    }
  }
  function sendLine(e: FormEvent) {
    e.preventDefault();
    if (!line.trim()) return;
    if (isBlocked(line)) setProblem('Try that another way, or tap a reply.');
    else void send({ pick: null, line });
  }

  return (
    <>
      <p>What do you say?</p>
      {replies.map((r, pick) => (
        <button key={r} type="button" className="btn-secondary btn-block room-tap room-reply" disabled={sending}
          onClick={() => send({ pick, line: null })}>
          {r}
        </button>
      ))}
      {!ask.muted && (
        <form onSubmit={sendLine}>
          <label className="room-field">
            <span>Or say it your way</span>
            <input type="text" value={line} maxLength={LOCAL_LIMITS.line} autoComplete="off"
              onChange={(e) => { setLine(e.target.value); setProblem(''); }} />
          </label>
          {line.trim() && (
            <button type="submit" className="btn-primary btn-block room-tap" disabled={sending}>Say it</button>
          )}
        </form>
      )}
      <p className="room-error" role="alert">{problem}</p>
    </>
  );
}
