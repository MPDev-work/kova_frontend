import { useCallback, useLayoutEffect, useState } from 'react';
import '../styles/dashboard.css';

export type DashboardTheme = 'light' | 'dark';

const ROOT_DARK_CLASS = 'kova-dashboard-dark';
const ROOT_LIGHT_CLASS = 'kova-dashboard-light';

export type DashboardThemeScope = 'seller' | 'admin' | 'customer';

function readStoredTheme(scope: DashboardThemeScope): DashboardTheme {
  try {
    const saved = window.localStorage.getItem(`kova_dashboard_theme_${scope}`);
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
  } catch {
  }
  return 'light';
}

export interface UseDashboardThemeOptions {
  allowDark?: boolean;
}

export function useDashboardTheme(
  scope: DashboardThemeScope,
  options?: UseDashboardThemeOptions,
) {
  const allowDark = options?.allowDark ?? true;
  const [theme, setTheme] = useState<DashboardTheme>(() =>
    allowDark ? readStoredTheme(scope) : 'light',
  );
  const effectiveTheme: DashboardTheme = allowDark ? theme : 'light';

  useLayoutEffect(() => {
    const root = document.documentElement;
    if (effectiveTheme === 'dark') {
      root.classList.add(ROOT_DARK_CLASS);
      root.classList.remove(ROOT_LIGHT_CLASS);
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove(ROOT_DARK_CLASS);
      root.classList.add(ROOT_LIGHT_CLASS);
      root.style.colorScheme = 'light';
    }
    try {
      if (allowDark) {
        window.localStorage.setItem(`kova_dashboard_theme_${scope}`, effectiveTheme);
      } else {
        window.localStorage.removeItem(`kova_dashboard_theme_${scope}`);
      }
    } catch {
    }
  }, [scope, effectiveTheme, allowDark]);

  useLayoutEffect(() => {
    return () => {
      const root = document.documentElement;
      root.classList.remove(ROOT_DARK_CLASS);
      root.classList.remove(ROOT_LIGHT_CLASS);
      root.style.colorScheme = '';
    };
  }, []);

  const toggleTheme = useCallback(() => {
    if (!allowDark) return;
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, [allowDark]);

  return {
    theme: effectiveTheme,
    isDark: effectiveTheme === 'dark',
    setTheme,
    toggleTheme,
  };
}
