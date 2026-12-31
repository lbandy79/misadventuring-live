import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '@mtp/lib/auth';
import {
  ensureGuestSignedIn,
  submitLocal,
  subscribeToLive,
  subscribeToMyLocal,
  subscribeToMySecret,
  subscribeToShow,
  type DealtSecret,
  type Local,
  type LocalsLive,
  type LocalsShow,
} from '@mtp/lib/locals';
import { useSubscription } from '../useSubscription';
import { AskPanel } from './AskPanel';
import { DraftForm } from './DraftForm';
import { MomentScreen } from './MomentScreen';
import { RoomNotice, RoomShell } from './RoomShell';

/** /room/:showId — what the QR opens. */
export function GuestPage() {
  const { showId = '' } = useParams();
  const { user, isLoading } = useAuth();
  const uid = user?.uid;
  const [signInFailed, setSignInFailed] = useState(false);

  useEffect(() => {
    if (isLoading || uid) return;
    ensureGuestSignedIn().catch((err) => {
      console.error('Anonymous sign-in failed:', err);
      setSignInFailed(true);
    });
  }, [isLoading, uid]);

  const show = useSubscription<LocalsShow | null>((ok, no) => subscribeToShow(showId, ok, no), [showId]);
  const live = useSubscription<LocalsLive>(
    (ok, no) => subscribeToLive(showId, ok, no),
    [showId],
  );
  const local = useSubscription<Local | null>(
    uid ? (ok, no) => subscribeToMyLocal(showId, uid, ok, no) : null,
    [showId, uid],
  );
  const secret = useSubscription<DealtSecret | null>(
    uid ? (ok, no) => subscribeToMySecret(showId, uid, ok, no) : null,
    [showId, uid],
  );

  if (signInFailed || show.failed || live.failed || local.failed || secret.failed) {
    return (
      <RoomShell>
        <RoomNotice title="The line went quiet.">
          <p>Check the wifi and reload. Or ask us for a paper card. It works just as well.</p>
          <button type="button" className="btn-primary room-tap" onClick={() => window.location.reload()}>
            Reload
          </button>
        </RoomNotice>
      </RoomShell>
    );
  }
  if (show.value === undefined || live.value === undefined || local.value === undefined || !uid) {
    return <RoomShell><p className="room-note" role="status">Finding you a seat…</p></RoomShell>;
  }
  if (!show.value) {
    return (
      <RoomShell>
        <RoomNotice title="Nobody's here yet."><p>Come back closer to showtime.</p></RoomNotice>
      </RoomShell>
    );
  }

  return (
    <RoomShell show={show.value}>
      <MomentScreen showId={showId} moment={live.value.moment} phoneKey={uid} />
      {!!show.value.approaches?.length && local.value?.status === 'approved' && (
        <AskPanel localId={local.value.id} show={show.value} />
      )}
      <MyLocal
        showId={showId}
        show={show.value}
        local={local.value}
        secret={secret.value ?? null}
        doorsOpen={live.value.doorsOpen}
      />
    </RoomShell>
  );
}

function MyLocal({ showId, show, local, secret, doorsOpen }: {
  showId: string;
  show: LocalsShow;
  local: Local | null;
  secret: DealtSecret | null;
  doorsOpen: boolean;
}) {
  if (!local && !doorsOpen) {
    return (
      <RoomNotice title={show.showName}>
        <p role="status">The doors aren't open right now. Keep this page open and it will let you in.</p>
      </RoomNotice>
    );
  }

  if (!local || local.status === 'returned') {
    return (
      <section className="page-card">
        <p className="typewriter-label">{show.showName}</p>
        <h1 className="room-title">{show.title}</h1>
        <p className="room-intro" role="status">
          {local ? 'The GM would like you to change something. Have another go.' : show.intro}
        </p>
        <DraftForm
          show={show}
          initial={local ?? undefined}
          submitLabel="That's me"
          onSubmit={(draft) => submitLocal(showId, draft)}
        />
      </section>
    );
  }

  return (
    <section className="page-card">
      <p className="typewriter-label">{show.showName}</p>
      <h1 className="room-title">{local.name}</h1>
      <p className="room-who">{local.species}. {local.job}.</p>
      <h2 className="room-label">You want</h2>
      <p className="room-line">{local.want}</p>
      <div role="status">
        {secret && local.status === 'approved' ? (
          <div className={`room-secret ${secret.proven ? 'room-secret--proven' : ''}`}>
            <h2 className="room-label">Your secret</h2>
            <p className="room-line">{secret.text}</p>
            {secret.proven && <p className="room-proven">You were right. It's true.</p>}
          </div>
        ) : (
          <p className="room-note">You're at the door. Your secret is on its way.</p>
        )}
      </div>
      {secret && <p className="room-rule">{show.rule}</p>}
    </section>
  );
}
