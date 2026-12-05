import { useEffect, useState } from 'react';

function getInitialTheme(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    const saved = typeof window.localStorage !== 'undefined' ? window.localStorage.getItem('unipass_theme') : null;
    if (saved) return saved === 'dark';
    return typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false;
  } catch {
    return false;
  }
}

export function useTheme() {
  const [dark, setDark] = useState<boolean>(getInitialTheme);

  useEffect(() => {
    try {
      document.documentElement.classList.toggle('dark', dark);
      if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
        window.localStorage.setItem('unipass_theme', dark ? 'dark' : 'light');
      }
    } catch {
      // Ignore storage access errors
    }
  }, [dark]);

  return { dark, toggle: () => setDark((d) => !d) };
}
