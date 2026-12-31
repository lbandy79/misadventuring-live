import type { ShowFile } from '@mtp/lib/locals';

/**
 * The whole deck on paper: for guests without a phone, and for the night the
 * wifi dies. Hidden on screen; the GM page's print button brings it out.
 */
export function PaperCards({ file }: { file: ShowFile }) {
  return (
    <div className="room-print" aria-hidden="true">
      {file.deck.secrets.map((s) => (
        <article key={s.id} className="room-print__card">
          <p className="room-print__number">{s.id}</p>
          <p>Name:</p>
          <p>Job: {s.job}</p>
          <p>You want: {s.want}</p>
          <p><strong>Your secret:</strong> {s.text}</p>
          <p><em>{file.show.rule}</em></p>
        </article>
      ))}
    </div>
  );
}
