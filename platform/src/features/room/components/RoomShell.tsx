import type { ReactNode } from 'react';
import type { LocalsShow } from '@mtp/lib/locals';
import '../room.css';

/** Page frame shared by the three phones, with the show's own colours. */
export function RoomShell({ show, children }: { show?: LocalsShow | null; children: ReactNode }) {
  const style: Record<string, string> = {};
  if (show?.accent) style['--accent'] = show.accent;
  if (show?.accentInk) style['--accent-ink'] = show.accentInk;
  return (
    <main className="room" style={style}>
      {children}
    </main>
  );
}

export function RoomNotice({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section className="page-card">
      <h1 className="room-title">{title}</h1>
      {children}
    </section>
  );
}
