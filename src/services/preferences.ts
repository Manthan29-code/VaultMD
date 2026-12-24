import { useCallback, useEffect, useState } from 'react';

const ALLOW_REMOTE_IMAGES_KEY = 'vaultmd.allowRemoteImages';

type Listener = (enabled: boolean) => void;
const listeners = new Set<Listener>();

export function getAllowRemoteImages(): boolean {
  try {
    return globalThis.localStorage?.getItem(ALLOW_REMOTE_IMAGES_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setAllowRemoteImages(enabled: boolean): void {
  try {
    globalThis.localStorage?.setItem(ALLOW_REMOTE_IMAGES_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore persistence failure in restricted contexts
  }
  for (const listener of listeners) {
    listener(enabled);
  }
}

export function subscribeAllowRemoteImages(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAllowRemoteImages(): [boolean, (enabled: boolean) => void] {
  const [enabled, setEnabled] = useState<boolean>(getAllowRemoteImages);

  useEffect(() => {
    return subscribeAllowRemoteImages(setEnabled);
  }, []);

  const update = useCallback((next: boolean) => {
    setAllowRemoteImages(next);
  }, []);

  return [enabled, update];
}
