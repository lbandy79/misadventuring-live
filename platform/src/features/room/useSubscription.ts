import { useEffect, useState } from 'react';

type Subscribe<T> = (onChange: (value: T) => void, onError: (err: Error) => void) => () => void;

export interface Subscribed<T> {
  /** undefined until the first answer arrives. */
  value: T | undefined;
  failed: boolean;
}

/** Runs one Firestore subscription. Pass null to wait (not signed in yet). */
export function useSubscription<T>(subscribe: Subscribe<T> | null, deps: unknown[]): Subscribed<T> {
  const [state, setState] = useState<Subscribed<T>>({ value: undefined, failed: false });
  useEffect(() => {
    setState({ value: undefined, failed: false });
    if (!subscribe) return;
    return subscribe(
      (value) => setState({ value, failed: false }),
      (err) => {
        console.error('room listener failed:', err);
        setState((s) => ({ ...s, failed: true }));
      },
    );
    // The caller's deps decide when to resubscribe; `subscribe` is a new closure each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}
