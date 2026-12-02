import { loadConfig, type AppConfig } from './config.ts';

let config: AppConfig = loadConfig();

export function getConfig(): AppConfig {
  return config;
}

export function reloadConfig(): AppConfig {
  config = loadConfig();
  return config;
}

/** Ask the server what it offers (AI parser, proxy). Silent when there is no server. */
export async function probeServer(): Promise<void> {
  try {
    const res = await fetch(`${config.apiBase}/api/health`, { headers: { accept: 'application/json' } });
    if (!res.ok) return;
    const h = (await res.json()) as { ok?: boolean; aiParser?: boolean; proxy?: boolean };
    if (h.ok) config = { ...config, aiParser: !!h.aiParser, useProxy: config.useProxy || !!h.proxy };
  } catch {
    /* static hosting: no server */
  }
}
