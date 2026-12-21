type Listener = () => void;

const listeners = new Set<Listener>();

export function subscribeVaultChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyVaultChanged(): void {
  for (const listener of listeners) {
    listener();
  }
}
