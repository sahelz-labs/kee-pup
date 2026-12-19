import { useEffect, useState } from 'react';

export type ThemePreference = 'auto' | 'light' | 'dark';

const STORAGE_KEY = 'keepup_landing_theme';

export function isDaytimeNow(): boolean {
  const hour = new Date().getHours();
  return hour >= 6 && hour < 19;
}

export function useDynamicTheme() {
  const [themePref, setThemePref] = useState<ThemePreference>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'auto') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'auto';
  });

  const [isDaytime, setIsDaytime] = useState<boolean>(isDaytimeNow);
  const isDark = themePref === 'dark' || (themePref === 'auto' && !isDaytime);

  useEffect(() => {
    const id = setInterval(() => setIsDaytime(isDaytimeNow()), 60_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(STORAGE_KEY, themePref);
    } catch {
      // Ignore storage errors
    }
  }, [isDark, themePref]);

  const toggleTheme = () => {
    setThemePref((prev) => {
      if (prev === 'auto') return isDaytime ? 'dark' : 'light';
      return prev === 'light' ? 'dark' : 'light';
    });
  };

  const resetAutoTheme = () => setThemePref('auto');

  return { isDark, isDaytime, themePref, toggleTheme, resetAutoTheme };
}
