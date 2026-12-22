import { useEffect, useState } from 'preact/hooks';
import { pwaState, subscribePwa, type PwaState } from '../pwa/register';

export function usePwa(): PwaState {
  const [state, setState] = useState(pwaState);
  useEffect(() => {
    setState(pwaState());
    return subscribePwa(() => setState(pwaState()));
  }, []);
  return state;
}
