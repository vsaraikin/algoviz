import { useEffect, useRef } from 'react';
import { characterKeysEnabled } from './shortcuts';

export type Hotkeys = Record<string, () => void>;

/** Page-wide shortcuts. They stay out of the way of fields and of focused widgets. */
export function useHotkeys(keys: Hotkeys) {
  const latest = useRef(keys);
  useEffect(() => {
    latest.current = keys;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey) return;
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest('input, textarea, select, [contenteditable]')) return;
      const isPress = e.key === ' ' || e.key === 'Enter';
      if (isPress && el?.closest('button, a, [role="button"]')) return;
      const mod = e.metaKey || e.ctrlKey;
      if (!mod && e.key.length === 1 && e.key !== ' ' && !characterKeysEnabled()) return;
      const name = `${mod ? 'mod+' : ''}${mod && e.shiftKey ? 'shift+' : ''}${e.key.length === 1 ? e.key.toLowerCase() : e.key}`;
      const run = latest.current[name];
      if (!run) return;
      e.preventDefault();
      run();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
