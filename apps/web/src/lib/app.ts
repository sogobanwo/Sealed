import { loadConfig, type AppConfig } from './config.ts';

let config: AppConfig = loadConfig();

export function getConfig(): AppConfig {
  return config;
}

export function reloadConfig(): AppConfig {
  config = loadConfig();
  return config;
}
