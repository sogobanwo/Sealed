import { TESTNET, type NetworkConfig } from '@sealed/chain';

/**
 * Runtime configuration. The Sealed server writes /config.js with
 * window.__SEALED__ = {...}; a static host can ship its own config.js.
 * The seller can override the network in Settings (stored in this browser).
 */
export interface AppConfig {
  network: NetworkConfig;
  /** Public base URL used inside QR links. Empty = this page's own address. */
  publicUrl: string;
  /** Read QoreChain through the Sealed server's /api/qore proxy (avoids browser CORS limits). */
  useProxy: boolean;
  /** Base URL of the Sealed server API. Empty = same origin. */
  apiBase: string;
  /** Whether the server offers the AI sale-parser endpoint. */
  aiParser: boolean;
}

declare global {
  interface Window {
    __SEALED__?: Partial<AppConfig> & { network?: Partial<NetworkConfig> };
  }
}

const OVERRIDE_KEY = 'sealed.network.override';

export function loadConfig(): AppConfig {
  const injected = window.__SEALED__ ?? {};
  let override: Partial<NetworkConfig> = {};
  try {
    override = JSON.parse(localStorage.getItem(OVERRIDE_KEY) ?? '{}');
  } catch {
    override = {};
  }
  return {
    network: { ...TESTNET, ...(injected.network ?? {}), ...override },
    publicUrl: injected.publicUrl ?? '',
    useProxy: injected.useProxy ?? false,
    apiBase: injected.apiBase ?? '',
    aiParser: injected.aiParser ?? false,
  };
}

export function saveNetworkOverride(o: Partial<NetworkConfig>): void {
  localStorage.setItem(OVERRIDE_KEY, JSON.stringify(o));
}

export function clearNetworkOverride(): void {
  localStorage.removeItem(OVERRIDE_KEY);
}

export function appBaseUrl(cfg: AppConfig): string {
  if (cfg.publicUrl) return cfg.publicUrl.replace(/\/$/, '');
  return `${location.origin}${location.pathname}`.replace(/\/$/, '').replace(/\/index\.html$/, '');
}
