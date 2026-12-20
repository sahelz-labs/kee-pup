import { useEffect, useState } from 'react';

export interface ThemePalette {
  isDark: boolean;
  bg: string;
  card: string;
  cardBorder: string;
  text: string;
  textMuted: string;
  teal: string;
  tealSoft: string;
  tealText: string;
  navBg: string;
  inputBg: string;
}

export function isDaytimeNow(): boolean {
  const h = new Date().getHours();
  return h >= 6 && h < 19;
}

export function useAuroraTheme(override?: 'auto' | 'light' | 'dark'): {
  palette: ThemePalette;
  mode: 'auto' | 'light' | 'dark';
  setMode: (m: 'auto' | 'light' | 'dark') => void;
} {
  const [mode, setMode] = useState<'auto' | 'light' | 'dark'>(override || 'auto');
  const [isDay, setIsDay] = useState(isDaytimeNow);

  useEffect(() => {
    const id = setInterval(() => setIsDay(isDaytimeNow()), 60_000);
    return () => clearInterval(id);
  }, []);

  const isDark = mode === 'dark' || (mode === 'auto' && !isDay);

  const palette: ThemePalette = isDark
    ? {
        isDark: true,
        bg: '#040d11',
        card: '#091b22',
        cardBorder: 'rgba(20, 184, 166, 0.22)',
        text: '#f1f5f9',
        textMuted: '#94a3b8',
        teal: '#14b8a6',
        tealSoft: 'rgba(20, 184, 166, 0.16)',
        tealText: '#5eead4',
        navBg: '#07151a',
        inputBg: '#0d222a',
      }
    : {
        isDark: false,
        bg: '#f4f8f9',
        card: '#ffffff',
        cardBorder: '#e2e8f0',
        text: '#0f172a',
        textMuted: '#64748b',
        teal: '#0f766e',
        tealSoft: '#f0fdfa',
        tealText: '#0f766e',
        navBg: '#ffffff',
        inputBg: '#f8fafc',
      };

  return { palette, mode, setMode };
}
