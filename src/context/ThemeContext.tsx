import { createContext, useContext, useEffect, type ReactNode } from 'react';

export type Theme = 'neo-brutal';

interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

const DEFAULT_VALUE: ThemeContextValue = {
  theme: 'neo-brutal',
  setTheme: () => {},
  toggleTheme: () => {},
};

const ThemeContext = createContext<ThemeContextValue>(DEFAULT_VALUE);

export function ThemeProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', 'neo-brutal');
    try {
      window.localStorage.removeItem('planmate-theme');
    } catch {
      // Ignore storage access errors in restricted contexts
    }
  }, []);

  return (
    <ThemeContext.Provider value={DEFAULT_VALUE}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
