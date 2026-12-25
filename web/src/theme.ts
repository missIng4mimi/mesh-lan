import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'aurora' | 'obsidian';

const THEME_STORAGE_KEY = 'mesh_lan_theme';

function readInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'obsidian' || saved === 'aurora') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'aurora';
}

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage access errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'aurora' ? 'obsidian' : 'aurora'));
  }, []);

  return { theme, setTheme, toggleTheme };
}
