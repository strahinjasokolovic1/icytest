import { useEffect, useState } from 'react';

const AUTO_JUMP_KEY = 'icy_autojump';

let autoJump = readAutoJump();
const listeners = new Set<(value: boolean) => void>();

function readAutoJump(): boolean {
  try {
    return localStorage.getItem(AUTO_JUMP_KEY) !== '0';
  } catch {
    return true;
  }
}

export function getAutoJump(): boolean {
  return autoJump;
}

export function setAutoJump(value: boolean) {
  autoJump = value;
  try {
    localStorage.setItem(AUTO_JUMP_KEY, value ? '1' : '0');
  } catch {
    // Storage unavailable (private mode) — keep in-memory value only.
  }
  listeners.forEach((listener) => listener(value));
}

export function useAutoJump(): [boolean, (value: boolean) => void] {
  const [value, setValue] = useState(autoJump);
  useEffect(() => {
    listeners.add(setValue);
    setValue(autoJump);
    return () => {
      listeners.delete(setValue);
    };
  }, []);
  return [value, setAutoJump];
}
