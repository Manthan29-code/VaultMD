import { useCallback, useEffect, useState } from 'react';

export type NoteDefaultMode = 'edit' | 'preview';

const ALLOW_REMOTE_IMAGES_KEY = 'vaultmd.allowRemoteImages';
const DEFAULT_NOTE_MODE_KEY = 'vaultmd.defaultNoteMode';

type Listener = (enabled: boolean) => void;
const listeners = new Set<Listener>();

type ModeListener = (mode: NoteDefaultMode) => void;
const modeListeners = new Set<ModeListener>();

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

export function getDefaultNoteMode(): NoteDefaultMode {
  try {
    const raw = globalThis.localStorage?.getItem(DEFAULT_NOTE_MODE_KEY);
    return raw === 'preview' ? 'preview' : 'edit';
  } catch {
    return 'edit';
  }
}

export function setDefaultNoteMode(mode: NoteDefaultMode): void {
  try {
    globalThis.localStorage?.setItem(DEFAULT_NOTE_MODE_KEY, mode);
  } catch {
    // Ignore persistence failure in restricted contexts
  }
  for (const listener of modeListeners) {
    listener(mode);
  }
}

export function subscribeDefaultNoteMode(listener: ModeListener): () => void {
  modeListeners.add(listener);
  return () => {
    modeListeners.delete(listener);
  };
}

export function useDefaultNoteMode(): [NoteDefaultMode, (mode: NoteDefaultMode) => void] {
  const [mode, setMode] = useState<NoteDefaultMode>(getDefaultNoteMode);

  useEffect(() => {
    return subscribeDefaultNoteMode(setMode);
  }, []);

  const update = useCallback((next: NoteDefaultMode) => {
    setDefaultNoteMode(next);
  }, []);

  return [mode, update];
}
