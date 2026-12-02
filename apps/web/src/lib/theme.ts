import { useEffect } from 'react';
import { setState, useStore } from './store.ts';

export function useApplyTheme(): void {
  const theme = useStore((s) => s.theme);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches);
      document.documentElement.classList.toggle('dk', dark);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0A0E0C' : '#F3F4F1');
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
}

export function toggleTheme(): void {
  const dark = document.documentElement.classList.contains('dk');
  setState({ theme: dark ? 'light' : 'dark' });
}
