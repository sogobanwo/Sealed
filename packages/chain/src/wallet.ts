export interface WalletAccount {
  /** 0x address, lowercase */
  address: string;
}

export interface SealResult {
  txHash: string;
  height?: number;
}

/** What gets written to the SealedRegistry contract. */
export interface SealInput {
  /** 64 hex chars, SHA-256 of the canonical receipt */
  fingerprint: string;
  /** receipt total in kobo */
  total: number;
}

export type WalletErrorKind =
  | 'not_installed'
  | 'rejected'
  | 'no_pqc_key'
  | 'wrong_network'
  | 'unsupported'
  | 'no_registry'
  | 'broadcast_failed'
  | 'unknown';

export class WalletError extends Error {
  readonly kind: WalletErrorKind;
  readonly code?: number;
  constructor(kind: WalletErrorKind, message: string, code?: number) {
    super(message);
    this.name = 'WalletError';
    this.kind = kind;
    this.code = code;
  }
}

export interface Wallet {
  readonly kind: 'qorex' | 'demo';
  readonly label: string;
  connect(): Promise<WalletAccount>;
  /** Call SealedRegistry.seal(fingerprint, total) from the seller's account. */
  seal(account: WalletAccount, input: SealInput): Promise<SealResult>;
}
