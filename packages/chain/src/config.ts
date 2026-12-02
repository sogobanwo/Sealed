export interface NetworkConfig {
  /** QoreChain network name. Testnet is "qorechain-diana", mainnet "qorechain-vladi". */
  chainId: string;
  /** EVM chain id QoreX must be on: 9800 testnet, 9801 mainnet. */
  evmChainId: number;
  /** EVM JSON-RPC endpoint used to read seals back. Must allow browser (CORS) requests. */
  rpc: string;
  /** Address of the deployed SealedRegistry contract. Empty until it is deployed (see #/deploy). */
  registry: string;
  /** Block explorer base URL, for "View on explorer" links. */
  explorer: string;
}

export const TESTNET: NetworkConfig = {
  chainId: 'qorechain-diana',
  evmChainId: 9800,
  rpc: 'https://evm-testnet.qore.host',
  registry: '',
  explorer: 'https://explore.qore.network',
};

export const MAINNET: NetworkConfig = {
  ...TESTNET,
  chainId: 'qorechain-vladi',
  evmChainId: 9801,
  rpc: 'https://evm.qore.host',
};

/** The explorer defaults to mainnet; ?network= sets its qore-network cookie so the link opens on the right chain. */
export function explorerTxUrl(cfg: NetworkConfig, hash: string): string {
  const network = cfg.evmChainId === MAINNET.evmChainId ? 'mainnet' : 'testnet';
  return `${cfg.explorer.replace(/\/$/, '')}/tx/${hash}?network=${network}`;
}

export function isAddress(s: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(s);
}
