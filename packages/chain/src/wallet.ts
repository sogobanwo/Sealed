export interface WalletAccount {
  address: string;
  algo?: string;
}

export interface SealResult {
  txHash: string;
  height?: number;
  /** QoreX's view of post-quantum protection: shielded | downgraded | pending | classical */
  shield?: string;
}

export type WalletErrorKind =
  | 'not_installed'
  | 'rejected'
  | 'no_pqc_key'
  | 'wrong_network'
  | 'unsupported'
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
  /** Send the seal transaction (a tiny transfer to yourself carrying the memo). */
  seal(account: WalletAccount, memo: string): Promise<SealResult>;
}
