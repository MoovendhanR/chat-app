import { useEffect } from 'react';
import { applyTheme } from '@/lib/theme';
import { useThemeStore } from '@/stores/theme';

/** Applies the theme on mount and follows OS changes until the user picks one explicitly. */
export function ThemeSync() {
  useEffect(() => {
    applyTheme(useThemeStore.getState().theme);
    if (!window.matchMedia) return;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => useThemeStore.getState().syncWithSystem(mql.matches ? 'dark' : 'light');
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  return null;
}
