import { useEffect, useState } from 'react';

/**
 * Hash routing keeps the app a static site and keeps receipt data in the URL
 * fragment, which browsers never send to any server.
 *   #/                landing
 *   #/app             new sale
 *   #/app/receipts    receipt history
 *   #/app/settings    shop, wallet, network
 *   #/r/<id>          a sealed receipt (seller view, with QR)
 *   #/verify          scan or paste a receipt link
 *   #/v/<payload>.<hash>  buyer verification
 */
export function currentPath(): string {
  const h = location.hash.replace(/^#/, '');
  return h.startsWith('/') ? h : `/${h}`;
}

export function useRoute(): string {
  const [path, setPath] = useState(currentPath);
  useEffect(() => {
    const on = () => {
      setPath(currentPath());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return path;
}

export function navigate(path: string): void {
  location.hash = path;
}

export const href = (path: string) => `#${path}`;
