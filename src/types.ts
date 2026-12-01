import type { Timestamp } from 'firebase/firestore';

export type ChatScope = 'global' | 'country' | 'city';
export type PaymentCurrency = 'free' | 'alirada' | 'paypal';
export type ThemeMode = 'dark' | 'light';

export const PRIMARY_ADMIN_EMAIL = 'amrelyon@gmail.com';
export const DEFAULT_PAYPAL_HOSTED_BUTTON_ID = '5QJY2M4FWS52W';
export const ALIRADA_UNIT_PTS = 25;

// Blueprint-synchronized volumetric limits
export const MAX_LENGTHS = {
  authorName: 60,
  authorAvatarUrl: 500,
  country: 80,
  city: 80,
  text: 2000,
  imageUrl: 1000,
  videoUrl: 1000,
  documentUrl: 1000,
  documentName: 120,
  linkUrl: 1000,
  linkLabel: 120,
  reportReason: 300,
  email: 160,
} as const;

export interface SystemConfig {
  maxCapacity: number;
  freeDurationMinutes: number;
  aliradaPtsPerPack: number;
  aliradaHoursPer25Pts: number;
  paypalHoursPerUsd: number;
  paypalHostedButtonId: string;
  updatedAt?: Timestamp | null;
}

export const DEFAULT_SYSTEM_CONFIG: SystemConfig = {
  maxCapacity: 200,
  freeDurationMinutes: 60,
  aliradaPtsPerPack: 25,
  aliradaHoursPer25Pts: 24,
  paypalHoursPerUsd: 24,
  paypalHostedButtonId: DEFAULT_PAYPAL_HOSTED_BUTTON_ID,
};

export interface SystemCounters {
  storedCount: number;
  totalWrites: number;
  totalPurchases: number;
  recycleCycle: number;
  totalAliradaBought: number;
  totalPaypalBought: number;
  lastMessageId?: string;
  updatedAt?: Timestamp | null;
}

export const DEFAULT_SYSTEM_COUNTERS: SystemCounters = {
  storedCount: 0,
  totalWrites: 0,
  totalPurchases: 0,
  recycleCycle: 1,
  totalAliradaBought: 0,
  totalPaypalBought: 0,
};

export interface ChatMessage {
  id: string;
  authorUid: string;
  authorName: string;
  authorAvatarUrl?: string;
  scope: ChatScope;
  country?: string;
  city?: string;
  text?: string;
  imageUrl?: string;
  videoUrl?: string;
  documentUrl?: string;
  documentName?: string;
  linkUrl?: string;
  linkLabel?: string;
  isSponsored: boolean;
  paymentCurrency: PaymentCurrency;
  amountPaid: number;
  durationHours: number;
  capacitySlot: number;
  capacityLimit: number;
  cycleNumber: number;
  expiresAt: Timestamp;
  createdAt: Timestamp;
}

export interface UserWallet {
  uid: string;
  username: string;
  avatarUrl?: string;
  aliradaBalance: number;
  aliradaTotalBought: number;
  aliradaMessageQuota: number;
  aliradaExpiresAt?: Timestamp | null;
  paypalBalance: number;
  paypalTotalBought: number;
  paypalMessageQuota: number;
  paypalExpiresAt?: Timestamp | null;
  freeMessageQuotaRemaining: number;
  freeQuotaResetAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BalancePurchase {
  id: string;
  uid: string;
  provider: 'alirada' | 'paypal';
  currency: 'PTS' | 'USD';
  amount: number;
  quantity: number;
  messageQuotaGranted: number;
  orderId: string;
  capacityIndex: number;
  capacityLimit: number;
  cycleNumber: number;
  expiresAt: Timestamp;
  createdAt: Timestamp;
}

export interface CardReport {
  id: string;
  messageId: string;
  cardLink: string;
  messagePreview: string;
  reportedAuthorName: string;
  reporterUid: string;
  reason: string;
  status: 'pending' | 'deleted' | 'kept';
  reviewedBy?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface BlockedUser {
  id: string;
  email: string;
  username: string;
  imageUrl: string;
  reason?: string;
  blockedUntilCycle: number;
  blockedBy: string;
  createdAt: Timestamp;
}

export interface AdminDelegate {
  id: string;
  email: string;
  addedBy: string;
  createdAt: Timestamp;
}

export interface AdminSettings {
  passwordHash?: string;
  resetTokenHash?: string;
  resetExpiresAt?: Timestamp | null;
  adminEmail?: string;
  paypalClientId?: string;
  paypalHostedButtonId?: string;
  emailWebhookUrl?: string;
  updatedAt?: Timestamp | null;
}

export interface AliradaReceipt {
  ref_code: string;
  order_id: string;
  order_number?: string;
  points_amount: number;
  payer_uid?: string;
  issuer_uid?: string;
  external_order_id?: string;
  paid_at?: string;
}

declare global {
  interface Window {
    AliradaC2P?: {
      pay: (options: {
        refCode: string;
        previewToken: string;
        quantity: number;
        externalOrderId: string;
        note?: string;
        returnUrl?: string;
      }) => Promise<AliradaReceipt>;
    };
    paypal?: {
      HostedButtons: (options: { hostedButtonId: string }) => {
        render: (selector: string) => Promise<void> | void;
      };
    };
    googleTranslateElementInit?: () => void;
    google?: {
      translate?: {
        TranslateElement: unknown;
      };
    };
  }
}
