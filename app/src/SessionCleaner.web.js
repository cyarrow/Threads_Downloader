// Web build (E2E tests): there is no session to clear.
import { useEffect } from 'react';

export function SessionCleaner({ onDone }) {
  useEffect(() => {
    onDone();
  }, [onDone]);
  return null;
}
