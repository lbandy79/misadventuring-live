import type { ReactNode } from 'react';
import { useAuth } from '@mtp/lib/auth';
import { RoomNotice, RoomShell } from './RoomShell';

/** Sign-in screen for the crew pages. The real lock is firestore.rules. */
export function CrewGate({ allowed, who, children }: { allowed: boolean; who: 'cast' | 'GM'; children: ReactNode }) {
  const { user, isLoading, isAdminLoading, isCastLoading, signIn } = useAuth();
  if (isLoading || isAdminLoading || isCastLoading) {
    return <RoomShell><p className="room-note" role="status">Checking the guest list…</p></RoomShell>;
  }
  if (allowed) return <>{children}</>;
  return (
    <RoomShell>
      <RoomNotice title={who === 'GM' ? 'GM only' : 'Cast only'}>
        <p>
          {user?.email
            ? `${user.email} isn't on the ${who} list.`
            : `Sign in with the Google account that's on the ${who} list.`}
        </p>
        <button
          type="button"
          className="btn-primary btn-block room-tap"
          onClick={() => signIn().catch((err) => console.error('Sign-in failed:', err))}
        >
          Sign in with Google
        </button>
      </RoomNotice>
    </RoomShell>
  );
}
