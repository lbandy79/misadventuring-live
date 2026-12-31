import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@mtp/lib/auth';
import {
  canAsk,
  isOpen,
  subscribeToAsks,
  subscribeToList,
  subscribeToLive,
  subscribeToShow,
  type Ask,
  type ListedLocal,
  type LocalsLive,
  type LocalsShow,
} from '@mtp/lib/locals';
import { useSubscription } from '../useSubscription';
import { CrewGate } from './CrewGate';
import { MomentScreen } from './MomentScreen';
import { RoomNotice, RoomShell } from './RoomShell';
import { PickApproach, Secret, Talk } from './TalkPanel';

const playerKey = (showId: string) => `room-player-${showId}`;
function savedPlayer(showId: string): string {
  try { return window.localStorage.getItem(playerKey(showId)) ?? ''; } catch { return ''; }
}
function savePlayer(showId: string, name: string) {
  try { window.localStorage.setItem(playerKey(showId), name); } catch { /* private window: pick again after a reload */ }
}

/** /room/:showId/players — who's in the room, for the cast at the table. */
export function PlayersPage() {
  const { isAdmin, isCast } = useAuth();
  return (
    <CrewGate allowed={isCast || isAdmin} who="cast">
      <List />
    </CrewGate>
  );
}

function List() {
  const { showId = '' } = useParams();
  const { user } = useAuth();
  const [find, setFind] = useState('');
  const [player, setPlayer] = useState(() => savedPlayer(showId));
  const [picked, setPicked] = useState<string | null>(null);
  const show = useSubscription<LocalsShow | null>((ok, no) => subscribeToShow(showId, ok, no), [showId]);
  const live = useSubscription<LocalsLive>((ok, no) => subscribeToLive(showId, ok, no), [showId]);
  const list = useSubscription<ListedLocal[]>((ok, no) => subscribeToList(showId, ok, no), [showId]);
  // Shows without approaches play it all out loud, and never open this one.
  const byPhone = !!show.value?.approaches?.length;
  const asked = useSubscription<Ask[]>(
    byPhone ? (ok, no) => subscribeToAsks(showId, ok, no) : null,
    [showId, byPhone],
  );
  const mine = asked.value?.find((a) => a.playerUid === user?.uid && isOpen(a));
  // Once the ask is under way, finishing it should lead back to the list.
  const mineId = mine?.askId;
  useEffect(() => { if (mineId) setPicked(null); }, [mineId]);

  if (list.failed || live.failed) {
    return (
      <RoomShell><RoomNotice title="Lost the list."><p>Check the wifi and reload.</p></RoomNotice></RoomShell>
    );
  }
  const locals = list.value ?? [];
  const wanted = find.trim().toLowerCase();
  const asks = new Map((asked.value ?? []).map((a) => [a.id, a]));
  const mineLocal = mine && locals.find((l) => l.id === mine.id);
  const pickedLocal = picked && canAsk(asks.get(picked)) ? locals.find((l) => l.id === picked) : undefined;
  const players = show.value?.players ?? [];
  const canTalk = byPhone && !!asked.value && !asked.failed && !!live.value?.asksOpen && players.includes(player);
  const shown = locals.filter((l) => `${l.name} ${l.species} ${l.job}`.toLowerCase().includes(wanted));

  return (
    <RoomShell show={show.value}>
      <MomentScreen showId={showId} moment={live.value?.moment ?? null} phoneKey={user?.uid ?? ''} />
      <section className="page-card">
        {show.value && mine && mineLocal ? (
          <Talk key={mine.askId} ask={mine} local={mineLocal} show={show.value} />
        ) : show.value && canTalk && pickedLocal ? (
          <PickApproach showId={showId} show={show.value} local={pickedLocal} player={player} onBack={() => setPicked(null)} />
        ) : (<>
        <p className="typewriter-label">{show.value?.showName}</p>
        <h1 className="room-title">Who's in the room</h1>
        {!live.value?.listOpen ? (
          <p role="status">You don't have the list yet.</p>
        ) : (
          <>
            {byPhone && (
              <>
                <label className="room-field">
                  <span>You're playing</span>
                  <select value={players.includes(player) ? player : ''}
                    onChange={(e) => { setPlayer(e.target.value); savePlayer(showId, e.target.value); }}>
                    <option value="" disabled>Pick your character…</option>
                    {players.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </label>
                <p className="room-note" role="status">
                  {asked.failed ? 'Asking by phone is down. Play it out loud.'
                    : live.value.asksOpen ? 'Tap a name to work on them.' : "Not right now. The GM will say when."}
                </p>
              </>
            )}
            <label className="room-field">
              <span>Find a name, species or job</span>
              <input type="search" value={find} onChange={(e) => setFind(e.target.value)} />
            </label>
            <p className="room-note" role="status">
              {wanted ? `${shown.length} of ${locals.length}` : `${locals.length} in the room`}
            </p>
            <ul className="room-list">
              {shown.map((l) => (
                <li key={l.id}>
                  {canTalk && canAsk(asks.get(l.id)) ? (
                    <button type="button" className="room-name" onClick={() => setPicked(l.id)}>
                      <strong>{l.name}</strong>
                      <span>{l.species}. {l.job}.</span>
                    </button>
                  ) : (
                    <>
                      <strong>{l.name}</strong>
                      <span>{l.species}. {l.job}.</span>
                    </>
                  )}
                  <Standing ask={asks.get(l.id)} isMine={asks.get(l.id)?.playerUid === user?.uid} />
                </li>
              ))}
            </ul>
          </>
        )}
        <Link to="/labs/sbp" className="btn-secondary btn-block room-tap">My character sheet</Link>
        </>)}
      </section>
    </RoomShell>
  );
}

/** Where this local stands with the crew. */
function Standing({ ask, isMine }: { ask: Ask | undefined; isMine: boolean }) {
  const [open, setOpen] = useState(false);
  if (!ask || ask.state === 'free') return null;
  if (ask.state === 'shut') return <span className="room-standing">Done talking to all of you.</span>;
  if (ask.state !== 'told') return <span className="room-standing">Talking to {ask.player} now.</span>;
  if (!isMine) return <span className="room-standing">Told {ask.player}.</span>;
  return (
    <>
      <button type="button" className="btn-secondary room-tap" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Put it away' : 'What they told you'}
      </button>
      {open && <Secret localId={ask.id} />}
    </>
  );
}
