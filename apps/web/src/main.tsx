import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from './components/toast.tsx';
import { useRoute } from './lib/router.ts';
import { useApplyTheme } from './lib/theme.ts';
import { LandingPage } from './pages/Landing.tsx';
import { ReceiptsPage } from './pages/Receipts.tsx';
import { SalePage } from './pages/Sale.tsx';
import { DeployPage } from './pages/Deploy.tsx';
import { ScanPage } from './pages/Scan.tsx';
import { SealedPage } from './pages/Sealed.tsx';
import { SettingsPage } from './pages/Settings.tsx';
import { VerifyPage } from './pages/Verify.tsx';

const TITLES: [RegExp, string][] = [
  [/^\/v\//, 'Check a receipt · Sealed'],
  [/^\/verify/, 'Verify a receipt · Sealed'],
  [/^\/app\/receipts/, 'Receipts · Sealed'],
  [/^\/app\/settings/, 'Settings · Sealed'],
  [/^\/deploy/, 'Deploy the contract · Sealed'],
  [/^\/r\//, 'Receipt sealed · Sealed'],
  [/^\/app/, 'New sale · Sealed'],
];

function App() {
  const path = useRoute();
  useApplyTheme();
  useEffect(() => {
    document.title = TITLES.find(([re]) => re.test(path))?.[1] ?? 'Sealed · Receipts nobody can fake';
  }, [path]);

  let page;
  if (path.startsWith('/v/')) page = <VerifyPage key={path} payload={path.slice(3)} />;
  else if (path.startsWith('/verify')) page = <ScanPage />;
  else if (path.startsWith('/r/')) page = <SealedPage key={path} id={path.slice(3)} />;
  else if (path.startsWith('/app/receipts')) page = <ReceiptsPage />;
  else if (path.startsWith('/app/settings')) page = <SettingsPage />;
  else if (path.startsWith('/deploy')) page = <DeployPage />;
  else if (path.startsWith('/app')) page = <SalePage />;
  else page = <LandingPage />;
  return (
    <>
      {page}
      <Toaster />
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
