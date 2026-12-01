import type { PaymentCurrency, SystemConfig } from '../types';

export function computeMessageDurationHours(
  currency: PaymentCurrency,
  amountPaid: number,
  config: SystemConfig
): number {
  const freeHours = Math.max(0.1, config.freeDurationMinutes / 60);
  if (currency === 'free' || amountPaid <= 0) {
    return Number(freeHours.toFixed(2));
  }
  if (currency === 'alirada') {
    const baseSponsoredHours = Math.max(freeHours + 1, 2);
    const scaled = (amountPaid / Math.max(1, config.aliradaPtsPerPack)) * config.aliradaHoursPer25Pts;
    return Number(Math.min(8760, baseSponsoredHours + scaled).toFixed(2));
  }
  // paypal (USD)
  const baseSponsoredHours = Math.max(freeHours + 1, 2);
  const scaled = amountPaid * config.paypalHoursPerUsd;
  return Number(Math.min(8760, baseSponsoredHours + scaled).toFixed(2));
}

export function formatDurationLabel(hours: number): string {
  if (hours < 1) {
    const mins = Math.round(hours * 60);
    return `${mins}m`;
  }
  if (hours < 24) {
    return `${Number(hours.toFixed(1))}h`;
  }
  const days = Math.floor(hours / 24);
  const remHours = Math.round(hours % 24);
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}

export function formatRemainingTime(expiresAtMs: number, nowMs: number): string {
  const diff = expiresAtMs - nowMs;
  if (diff <= 0) return 'Expired';
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

export function isTimestampValid(
  ts: { toMillis: () => number } | null | undefined,
  nowMs: number
): boolean {
  if (!ts) return false;
  return ts.toMillis() > nowMs;
}
