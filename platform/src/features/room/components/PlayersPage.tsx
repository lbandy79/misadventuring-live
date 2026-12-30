import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@mtp/lib/auth';
import {
  subscribeToList,
  subscribeToLive,
  subscribeToShow,
  type ListedLocal,
  type LocalsLive,
  type LocalsShow,
} from '@mtp/lib/locals';
import { useSubscription } from '../useSubscription';
import { CrewGate } from './CrewGate';
import { MomentScreen } from './MomentScreen';
import { RoomNotice, RoomShell } from './RoomShell';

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
  const show = useSubscription<LocalsShow | null>((ok, no) => subscribeToShow(showId, ok, no), [showId]);
  const live = useSubscription<LocalsLive>((ok, no) => subscribeToLive(showId, ok, no), [showId]);
  const list = useSubscription<ListedLocal[]>((ok, no) => subscribeToList(showId, ok, no), [showId]);

  if (list.failed || live.failed) {
    return (
      <RoomShell><RoomNotice title="Lost the list."><p>Check the wifi and reload.</p></RoomNotice></RoomShell>
    );
  }
  const locals = list.value ?? [];
  const wanted = find.trim().toLowerCase();
  const shown = locals.filter((l) => `${l.name} ${l.species} ${l.job}`.toLowerCase().includes(wanted));

  return (
    <RoomShell show={show.value}>
      <MomentScreen showId={showId} moment={live.value?.moment ?? null} phoneKey={user?.uid ?? ''} />
      <section className="page-card">
        <p className="typewriter-label">{show.value?.showName}</p>
        <h1 className="room-title">Who's in the room</h1>
        {!live.value?.listOpen ? (
          <p role="status">You don't have the list yet.</p>
        ) : (
          <>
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
                  <strong>{l.name}</strong>
                  <span>{l.species}. {l.job}.</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <Link to="/labs/sbp" className="btn-secondary btn-block room-tap">My character sheet</Link>
      </section>
    </RoomShell>
  );
}
