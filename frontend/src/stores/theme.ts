import { create } from 'zustand';
import { applyTheme, readStoredTheme, storeTheme, systemTheme, type Theme } from '@/lib/theme';

type ThemeState = {
  theme: Theme;
  /** True once the user picked a theme explicitly; until then we follow the OS. */
  explicit: boolean;
  setTheme: (t: Theme) => void;
  toggle: () => void;
  syncWithSystem: (t: Theme) => void;
};

const stored = readStoredTheme();

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: stored ?? systemTheme(),
  explicit: stored !== null,
  setTheme: (theme) => {
    storeTheme(theme);
    applyTheme(theme);
    set({ theme, explicit: true });
  },
  toggle: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),
  syncWithSystem: (theme) => {
    if (get().explicit) return;
    applyTheme(theme);
    set({ theme });
  },
}));
