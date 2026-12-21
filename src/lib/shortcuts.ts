import { useSyncExternalStore } from 'react';

/**
 * Letter and number shortcuts can be switched off (WCAG 2.1.4): they get in the
 * way of people who control the computer by voice. Arrows and Space stay.
 */
const KEY = 'character-keys';
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}
let enabled = read();

export const characterKeysEnabled = () => enabled;

export function setCharacterKeys(on: boolean) {
  enabled = on;
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // Storage can be blocked. The choice then lasts until the page is closed.
  }
  listeners.forEach((l) => l());
}

export const useCharacterKeys = () =>
  useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, characterKeysEnabled);
