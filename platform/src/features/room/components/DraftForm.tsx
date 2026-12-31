import { useId, useState, type FormEvent } from 'react';
import { isWriteIn, LOCAL_LIMITS, type LocalDraft, type LocalsShow } from '@mtp/lib/locals';

const WRITE_IN = '__write-in__';

interface PickProps {
  label: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
  writeIn?: { option: string; label: string; maxLength: number };
}

/** A dropdown of examples, with "write your own" at the bottom when allowed. */
function Pick({ label, options, value, onChange, writeIn }: PickProps) {
  const id = useId();
  const [writing, setWriting] = useState(!!writeIn && value !== '' && isWriteIn(value, options));
  return (
    <div className="room-field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={writing ? WRITE_IN : value}
        onChange={(e) => {
          const own = e.target.value === WRITE_IN;
          setWriting(own);
          onChange(own ? '' : e.target.value);
        }}
      >
        <option value="" disabled>Pick one…</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
        {writeIn && <option value={WRITE_IN}>{writeIn.option}</option>}
      </select>
      {writing && writeIn && (
        <input
          type="text"
          aria-label={writeIn.label}
          placeholder={writeIn.label}
          value={value}
          maxLength={writeIn.maxLength}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="off"
        />
      )}
    </div>
  );
}

interface Props {
  show: LocalsShow;
  initial?: LocalDraft;
  submitLabel: string;
  onSubmit: (draft: LocalDraft) => Promise<void>;
}

const BLANK: LocalDraft = { name: '', species: '', job: '', want: '' };

/** Used by guests, and by the GM for a guest without a phone. */
export function DraftForm({ show, initial, submitLabel, onSubmit }: Props) {
  const nameId = useId();
  // Copied field by field: `initial` may be a whole saved local.
  const { name, species, job, want } = initial ?? BLANK;
  const [draft, setDraft] = useState<LocalDraft>({ name, species, job, want });
  const [sending, setSending] = useState(false);
  const [slow, setSlow] = useState(false);
  const [failed, setFailed] = useState(false);
  const set = (key: keyof LocalDraft) => (value: string) => setDraft((d) => ({ ...d, [key]: value }));
  const ready = Object.values(draft).every((v) => v.trim());

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!ready || sending) return;
    setSending(true);
    setFailed(false);
    // Offline, Firestore holds the write and sends it when the wifi is back.
    const timer = setTimeout(() => setSlow(true), 6000);
    try {
      await onSubmit(draft);
    } catch (err) {
      console.error('Could not save the local:', err);
      setFailed(true);
    } finally {
      clearTimeout(timer);
      setSlow(false);
      setSending(false);
    }
  }

  return (
    <form className="room-form" onSubmit={handleSubmit}>
      <div className="room-field">
        <label htmlFor={nameId}>Name</label>
        <input
          id={nameId}
          type="text"
          value={draft.name}
          maxLength={LOCAL_LIMITS.name}
          onChange={(e) => set('name')(e.target.value)}
          autoComplete="off"
        />
      </div>
      <Pick label="Species" options={show.species} value={draft.species} onChange={set('species')} />
      <Pick
        label="Job"
        options={show.jobs}
        value={draft.job}
        onChange={set('job')}
        writeIn={{ option: 'Write your own…', label: 'Your own job', maxLength: LOCAL_LIMITS.job }}
      />
      <Pick
        label="What you want tonight"
        options={show.wants}
        value={draft.want}
        onChange={set('want')}
        writeIn={{ option: 'Write your own…', label: 'Your own want', maxLength: LOCAL_LIMITS.want }}
      />
      <button type="submit" className="btn-primary btn-block room-tap" disabled={!ready || sending}>
        {sending ? 'Sending…' : submitLabel}
      </button>
      <p className="room-note" role="status">
        {slow && 'The wifi is slow. Keep this page open and it will send itself.'}
        {failed && "That didn't go through. Try again."}
      </p>
    </form>
  );
}
