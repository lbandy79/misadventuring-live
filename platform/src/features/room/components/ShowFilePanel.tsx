import { useState, type ChangeEvent } from 'react';
import { pointJoinHere, uploadShowFile, validateShowFile, type ShowFile } from '@mtp/lib/locals';
import { useShow } from '@mtp/lib/shows';

/** Setup: upload tonight's show file, print the deck, point the QR here. */
export function ShowFilePanel({ showId, file, dealt }: { showId: string; file: ShowFile | null; dealt: number }) {
  const { showId: currentShowId } = useShow();
  const [ready, setReady] = useState<ShowFile | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [message, setMessage] = useState('');

  async function choose(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    setMessage('');
    setReady(null);
    try {
      const result = validateShowFile(JSON.parse(await picked.text()));
      setProblems(result.problems);
      setReady(result.file);
    } catch {
      setProblems(["That isn't a JSON file, or a comma or quote is out of place."]);
    }
  }

  async function act(action: () => Promise<void>, done: string) {
    try {
      await action();
      setReady(null);
      setMessage(done);
    } catch (err) {
      console.error('Setup action failed:', err);
      setMessage("That didn't go through. Try again.");
    }
  }

  return (
    <details className="page-card" open={!file || undefined}>
      <summary>Set up the show</summary>
      <label className="room-field">
        <span>{file ? 'Replace the show file' : 'Upload the show file'}</span>
        <input type="file" accept=".json,application/json" onChange={choose} />
      </label>
      {problems.length > 0 && (
        <div role="alert">
          <p>Not uploaded. Fix these and try again:</p>
          <ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      )}
      {ready && (
        <>
          <p>
            {ready.show.showName}: {ready.show.jobs.length} jobs, {ready.show.wants.length} wants,{' '}
            {ready.deck.secrets.length} secrets, {ready.deck.secrets.filter((s) => !s.isTrue).length} of them false.{' '}
            {ready.show.approaches?.length
              ? `Players can ask by phone, ${ready.show.approaches.length} ways.`
              : 'No approaches, so players ask out loud.'}
          </p>
          {dealt > 0 && <p>{dealt} secrets are already dealt. Those guests keep the old wording.</p>}
          <button type="button" className="btn-primary btn-block room-tap"
            onClick={() => act(() => uploadShowFile(showId, ready), 'Show file is in.')}>
            Use this file
          </button>
        </>
      )}
      {file && (
        <div className="room-row">
          <button type="button" className="btn-secondary room-tap" onClick={() => window.print()}>
            Print paper cards
          </button>
          {currentShowId === showId ? (
            <p>The QR code opens this show.</p>
          ) : (
            <button type="button" className="btn-secondary room-tap"
              onClick={() => act(() => pointJoinHere(showId), 'The QR code opens this show now.')}>
              Point the QR code here
            </button>
          )}
        </div>
      )}
      <p role="status">{message}</p>
    </details>
  );
}
