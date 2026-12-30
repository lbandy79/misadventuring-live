import { useEffect, useState } from 'react';
import { pickPiece, type FiredMoment } from '@mtp/lib/locals';

const SECONDS = 10;

function lastSeen(key: string): string | null {
  try { return window.sessionStorage.getItem(key); } catch { return null; }
}
function markSeen(key: string, value: string) {
  try { window.sessionStorage.setItem(key, value); } catch { /* private window: it may show twice */ }
}

/**
 * The big moment. Fills the phone for ten seconds, then gets out of the way
 * and leaves the piece on the page so its owner can describe it.
 */
export function MomentScreen({ showId, moment, phoneKey }: {
  showId: string;
  moment: FiredMoment | null;
  /** Decides which piece this phone gets. */
  phoneKey: string;
}) {
  const [full, setFull] = useState(false);
  const firedAt = moment?.firedAt;

  useEffect(() => {
    const key = `room-moment-${showId}`;
    if (!firedAt || lastSeen(key) === String(firedAt)) {
      setFull(false);
      return;
    }
    setFull(true);
    const timer = setTimeout(() => {
      markSeen(key, String(firedAt));
      setFull(false);
    }, SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [showId, firedAt]);

  const piece = moment && pickPiece(moment.pieces, phoneKey);
  return (
    <div role="status">
      {moment && (
        <section className={full ? 'room-moment room-moment--full' : 'room-moment page-card'}>
          <h2 className="room-moment__title">{moment.title}</h2>
          <p className="room-moment__piece">{piece}</p>
          {full && <p className="room-moment__note">Only you saw this. Now eyes up.</p>}
        </section>
      )}
    </div>
  );
}
