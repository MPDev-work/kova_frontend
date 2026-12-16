import { useCallback, useLayoutEffect, useState } from 'react';
import '../styles/dashboard.css';

export type DashboardTheme = 'light' | 'dark';

const ROOT_DARK_CLASS = 'kova-dashboard-dark';
const ROOT_LIGHT_CLASS = 'kova-dashboard-light';

function readStoredTheme(scope: 'seller' | 'admin'): DashboardTheme {
  try {
    const saved = window.localStorage.getItem(`kova_dashboard_theme_${scope}`);
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
  } catch {
  }
  return 'light';
}

export function useDashboardTheme(scope: 'seller' | 'admin') {
  const [theme, setTheme] = useState<DashboardTheme>(() =>
    readStoredTheme(scope),
  );

  useLayoutEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add(ROOT_DARK_CLASS);
      root.classList.remove(ROOT_LIGHT_CLASS);
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove(ROOT_DARK_CLASS);
      root.classList.add(ROOT_LIGHT_CLASS);
      root.style.colorScheme = 'light';
    }
    try {
      window.localStorage.setItem(`kova_dashboard_theme_${scope}`, theme);
    } catch {
    }
  }, [scope, theme]);

  useLayoutEffect(() => {
    return () => {
      const root = document.documentElement;
      root.classList.remove(ROOT_DARK_CLASS);
      root.classList.remove(ROOT_LIGHT_CLASS);
      root.style.colorScheme = '';
    };
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return {
    theme,
    isDark: theme === 'dark',
    setTheme,
    toggleTheme,
  };
}
