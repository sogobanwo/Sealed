export interface NetworkConfig {
  /** QoreChain native chain id. Testnet is "qorechain-diana", mainnet "qorechain-vladi". */
  chainId: string;
  /** Cosmos REST (LCD) base URL used to read transactions back. */
  rest: string;
  /** Block explorer base URL, for "View on explorer" links. */
  explorer: string;
  /** Base denom. */
  denom: string;
  /** Amount sent to yourself to carry the seal, in base units (uqor). */
  sealAmount: string;
  /** Gas limit passed to QoreX (100,000 to 5,000,000). */
  gasLimit: number;
}

export const TESTNET: NetworkConfig = {
  chainId: 'qorechain-diana',
  rest: 'https://api-testnet.qore.host',
  explorer: 'https://explore.qore.network',
  denom: 'uqor',
  sealAmount: '1000',
  gasLimit: 200_000,
};

export const MAINNET: NetworkConfig = {
  ...TESTNET,
  chainId: 'qorechain-vladi',
  rest: 'https://api.qore.host',
};

export function explorerTxUrl(cfg: NetworkConfig, hash: string): string {
  return `${cfg.explorer.replace(/\/$/, '')}/tx/${hash}`;
}
