import type { User } from 'firebase/auth';
import { Lock, Save, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import {
  recordBalancePurchase,
  updateUserProfile,
} from '../services/chatService';
import {
  ALIRADA_UNIT_PTS,
  type BalancePurchase,
  type SystemConfig,
  type SystemCounters,
  type UserWallet,
} from '../types';
import { formatRemainingTime } from '../utils/sponsorship';

const ALIRADA_PREVIEW_TOKEN =
  'eyJyZWZfY29kZSI6IkMyUC1PWFJaLTI2ODUiLCJ3aWRnZXRfbmFtZSI6IkFsbmFzIFNwb25zZXJlZCBDaGF0IEJhbGFuY2UiLCJkZXNjcmlwdGlvbiI6IkFsbmFzIFNwb25zZXJlZCBDaGF0IEJhbGFuY2UgaW4gYWxuYXMub3JnIiwicG9pbnRzX2Ftb3VudCI6MjUsInBheW1lbnRfbW9kZWwiOiJPbmUtVGltZSIsImlzc3Vlcl91aWQiOiJVSUQtMSIsInRyaWdnZXJfdHlwZSI6Ik9yZGVyIENyZWF0aW9uIiwibGlua2VkX2xpc3RpbmdfY29kZSI6IkxTVC1TRVJWLTEyIiwibGlzdGluZ190eXBlIjoiU2VydmljZSIsImNhdGVnb3J5IjoiQWR2ZXJ0aXNlbWVudCIsImltYWdlX3VybCI6Imh0dHBzOi8vaS5pbWd1ci5jb20vNnFOaHZiTy5wbmciLCJsb2NhdGlvbiI6Ik9ubGluZSAifQ';

interface SponsorshipModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  wallet: UserWallet | null;
  purchases: BalancePurchase[];
  counters: SystemCounters;
  config: SystemConfig;
  nowMs: number;
  onSignIn: () => void;
}

export function SponsorshipModal({
  open,
  onClose,
  user,
  wallet,
  purchases,
  counters,
  config,
  nowMs,
  onSignIn,
}: SponsorshipModalProps) {
  const [aliradaQuantity, setAliradaQuantity] = useState(1);
  const [paypalOrderId, setPaypalOrderId] = useState('');
  const [paypalAmountUsd, setPaypalAmountUsd] = useState(5);

  const [usernameInput, setUsernameInput] = useState('');
  const [avatarInput, setAvatarInput] = useState('');

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const paypalRenderedRef = useRef<string | null>(null);

  useEffect(() => {
    if (wallet) {
      setUsernameInput(wallet.username || '');
      setAvatarInput(wallet.avatarUrl || '');
    }
  }, [wallet]);

  useEffect(() => {
    if (!open) {
      paypalRenderedRef.current = null;
      return;
    }

    const buttonId = config.paypalHostedButtonId || '5QJY2M4FWS52W';
    const containerId = 'paypal-container-5QJY2M4FWS52W';

    const tryRender = () => {
      const container = document.getElementById(containerId);
      if (!container || !window.paypal?.HostedButtons) return false;
      if (paypalRenderedRef.current === buttonId) return true;
      container.innerHTML = '';
      paypalRenderedRef.current = buttonId;
      try {
        window.paypal
          .HostedButtons({ hostedButtonId: buttonId })
          .render(`#${containerId}`);
      } catch {
        paypalRenderedRef.current = null;
      }
      return true;
    };

    if (!tryRender()) {
      const timer = setInterval(() => {
        if (tryRender()) clearInterval(timer);
      }, 400);
      return () => clearInterval(timer);
    }
  }, [open, config.paypalHostedButtonId]);

  if (!open) return null;

  const handleAliradaPay = async () => {
    if (!user) {
      onSignIn();
      return;
    }
    if (!window.AliradaC2P?.pay) {
      setStatusMsg('Alirada C2P SDK is still loading. Please try again in a moment.');
      return;
    }
    const qty = Math.max(1, Math.round(aliradaQuantity));
    setBusy(true);
    setStatusMsg(null);
    try {
      const receipt = await window.AliradaC2P.pay({
        refCode: 'C2P-OXRZ-2685',
        previewToken: ALIRADA_PREVIEW_TOKEN,
        quantity: qty,
        externalOrderId: 'EXT-ORD-' + Date.now(),
        note: 'Checkout from external service',
        returnUrl: window.location.href,
      });

      const creditedPts =
        typeof receipt?.points_amount === 'number' && receipt.points_amount > 0
          ? receipt.points_amount
          : qty * ALIRADA_UNIT_PTS;

      const recorded = await recordBalancePurchase({
        uid: user.uid,
        provider: 'alirada',
        amount: creditedPts,
        quantity: qty,
        orderId: receipt?.order_id || receipt?.order_number || 'ALR-' + Date.now(),
      });

      setStatusMsg(
        `Alirada purchase credited: +${recorded.amount} pts (+${recorded.messageQuotaGranted} msgs · DB Record #${recorded.capacityIndex}/${recorded.capacityLimit}).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Payment cancelled or incomplete.';
      setStatusMsg(`Alirada checkout: ${msg}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCreditPaypal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onSignIn();
      return;
    }
    if (!paypalOrderId.trim()) {
      setStatusMsg('Enter your PayPal Order / Transaction ID from your PayPal receipt.');
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      const recorded = await recordBalancePurchase({
        uid: user.uid,
        provider: 'paypal',
        amount: Math.max(1, Number(paypalAmountUsd)),
        quantity: 1,
        orderId: paypalOrderId.trim(),
      });
      setPaypalOrderId('');
      setStatusMsg(
        `PayPal purchase recorded: +$${recorded.amount.toFixed(2)} USD (+${recorded.messageQuotaGranted} msgs · DB Record #${recorded.capacityIndex}/${recorded.capacityLimit}).`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to record PayPal purchase.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      await updateUserProfile(user.uid, usernameInput, avatarInput);
      setStatusMsg('Chat profile updated.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Sponsorship Balances and Checkout"
    >
      <div className="w-full max-w-4xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-neutral-200 dark:border-[#383B42] bg-white dark:bg-[#232529] text-neutral-900 dark:text-neutral-100 p-5 sm:p-6 space-y-6">
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-neutral-200 dark:border-[#34373D]">
          <div>
            <h2 className="font-cinzel text-lg sm:text-xl font-bold text-[#9A6F00] dark:text-[#D4AF37]">
              Sponsorship Balances & Checkout
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Separate Alirada (pts) and PayPal (USD) currencies · 30-day balance validity
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close balances modal"
            className="min-h-[38px] min-w-[38px] rounded-lg border border-neutral-300 dark:border-[#454850] flex items-center justify-center hover:bg-neutral-100 dark:hover:bg-[#2E3137]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Pinned / Locked Separate Currency Totals */}
        <section className="rounded-xl border border-[#D4AF37]/50 bg-[#D4AF37]/5 p-4 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#9A6F00] dark:text-[#D4AF37]">
            <Lock className="w-3.5 h-3.5" />
            <span>Pinned Totals — Separate Currencies</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-lg border border-neutral-200 dark:border-[#383B42] bg-white dark:bg-[#1E2024] p-3">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Total Balance Bought in Alirada
              </p>
              <p className="font-mono-num text-xl font-bold text-[#9A6F00] dark:text-[#D4AF37] mt-0.5">
                {counters.totalAliradaBought.toLocaleString()} pts
              </p>
              {wallet && (
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1 font-mono-num">
                  Your Alirada Bought: {wallet.aliradaTotalBought.toLocaleString()} pts
                </p>
              )}
            </div>

            <div className="rounded-lg border border-neutral-200 dark:border-[#383B42] bg-white dark:bg-[#1E2024] p-3">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Total Balance Bought in PayPal
              </p>
              <p className="font-mono-num text-xl font-bold text-[#9A6F00] dark:text-[#D4AF37] mt-0.5">
                ${counters.totalPaypalBought.toFixed(2)} USD
              </p>
              {wallet && (
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1 font-mono-num">
                  Your PayPal Bought: ${wallet.paypalTotalBought.toFixed(2)} USD
                </p>
              )}
            </div>
          </div>
        </section>

        {statusMsg && (
          <div className="rounded-xl border border-[#D4AF37]/60 bg-[#D4AF37]/10 px-4 py-2.5 text-xs text-neutral-900 dark:text-neutral-100">
            {statusMsg}
          </div>
        )}

        {/* Active User Wallet Summary */}
        {user && wallet ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-neutral-200 dark:border-[#383B42] bg-neutral-50 dark:bg-[#1E2024] p-4 space-y-1">
              <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
                Your Alirada Wallet (PTS)
              </p>
              <p className="font-mono-num text-2xl font-bold text-[#9A6F00] dark:text-[#D4AF37]">
                {wallet.aliradaBalance} pts
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono-num">
                Quota: {wallet.aliradaMessageQuota} msgs · Expires:{' '}
                {wallet.aliradaExpiresAt
                  ? formatRemainingTime(wallet.aliradaExpiresAt.toMillis(), nowMs)
                  : 'None'}
              </p>
            </div>

            <div className="rounded-xl border border-neutral-200 dark:border-[#383B42] bg-neutral-50 dark:bg-[#1E2024] p-4 space-y-1">
              <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
                Your PayPal Wallet (USD)
              </p>
              <p className="font-mono-num text-2xl font-bold text-[#9A6F00] dark:text-[#D4AF37]">
                ${wallet.paypalBalance.toFixed(2)} USD
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono-num">
                Quota: {wallet.paypalMessageQuota} msgs · Expires:{' '}
                {wallet.paypalExpiresAt
                  ? formatRemainingTime(wallet.paypalExpiresAt.toMillis(), nowMs)
                  : 'None'}
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-neutral-200 dark:border-[#383B42] bg-neutral-50 dark:bg-[#1E2024] p-4 flex items-center justify-between gap-4">
            <p className="text-xs text-neutral-600 dark:text-neutral-300">
              Sign in with Google to purchase and spend Alirada or PayPal sponsorship balances.
            </p>
            <button
              type="button"
              onClick={onSignIn}
              className="px-4 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#C59B27] text-neutral-950 font-semibold text-xs whitespace-nowrap"
            >
              Sign In
            </button>
          </div>
        )}

        {/* Dual Payment Providers: Alirada + PayPal */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Alirada Payment */}
          <div className="rounded-xl border border-neutral-200 dark:border-[#383B42] bg-neutral-50 dark:bg-[#1E2024] p-4 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                Buy Balance via Alirada (25 pts / unit)
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Specify quantity · Grants 25 pts + 5 sponsored messages per unit
              </p>
            </div>

            <div className="flex items-center gap-3">
              <label className="text-xs text-neutral-600 dark:text-neutral-300 space-y-1 flex-1">
                <span>Quantity</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={aliradaQuantity}
                  onChange={(e) => setAliradaQuantity(Math.max(1, Number(e.target.value)))}
                  className="w-full px-3 py-2 rounded-lg font-mono-num text-sm bg-white dark:bg-[#26282D] border border-neutral-300 dark:border-[#383B42] focus:outline-none focus:border-[#D4AF37]"
                />
              </label>
              <div className="text-right text-xs pt-4">
                <p className="font-mono-num font-bold text-[#9A6F00] dark:text-[#D4AF37]">
                  {(Math.max(1, Math.round(aliradaQuantity)) * ALIRADA_UNIT_PTS).toLocaleString()}{' '}
                  pts
                </p>
                <p className="text-neutral-500 dark:text-neutral-400 font-mono-num">
                  +{Math.max(1, Math.round(aliradaQuantity)) * 5} msgs
                </p>
              </div>
            </div>

            <button
              type="button"
              id="alirada-pay-btn-c2p-oxrz-2685"
              disabled={busy}
              onClick={handleAliradaPay}
              className="w-full py-2.5 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#C59B27] disabled:opacity-50 text-neutral-950 font-semibold text-sm transition-colors"
            >
              Pay {Math.max(1, Math.round(aliradaQuantity)) * ALIRADA_UNIT_PTS} pts via Alirada (25
              pts × {Math.max(1, Math.round(aliradaQuantity))})
            </button>
          </div>

          {/* PayPal Payment */}
          <div className="rounded-xl border border-neutral-200 dark:border-[#383B42] bg-neutral-50 dark:bg-[#1E2024] p-4 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                Buy Balance via PayPal (USD)
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Complete checkout below, then record your PayPal Order ID to credit your USD balance
              </p>
            </div>

            <div
              id="paypal-container-5QJY2M4FWS52W"
              className="min-h-[48px] rounded-lg bg-white p-2 border border-neutral-200"
            />

            <form onSubmit={handleCreditPaypal} className="space-y-2 pt-1 border-t border-neutral-200 dark:border-[#34373D]">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={paypalOrderId}
                  onChange={(e) => setPaypalOrderId(e.target.value)}
                  placeholder="PayPal Order / Tx ID"
                  className="px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-[#26282D] border border-neutral-300 dark:border-[#383B42] focus:outline-none focus:border-[#D4AF37]"
                />
                <input
                  type="number"
                  min={1}
                  max={10000}
                  step="0.01"
                  value={paypalAmountUsd}
                  onChange={(e) => setPaypalAmountUsd(Math.max(1, Number(e.target.value)))}
                  placeholder="USD Amount"
                  className="px-2.5 py-1.5 rounded-lg font-mono-num text-xs bg-white dark:bg-[#26282D] border border-neutral-300 dark:border-[#383B42] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2 px-3 rounded-lg border border-[#D4AF37] text-[#9A6F00] dark:text-[#D4AF37] hover:bg-[#D4AF37]/15 font-semibold text-xs transition-colors"
              >
                Credit PayPal Balance (${Number(paypalAmountUsd || 0).toFixed(2)} USD)
              </button>
            </form>
          </div>
        </div>

        {/* Profile & Purchase History with DB Capacity Counters */}
        {user && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-neutral-200 dark:border-[#34373D]">
            <form onSubmit={handleSaveProfile} className="space-y-2.5">
              <h3 className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
                Your Chat Identity ({user.email})
              </h3>
              <input
                type="text"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="Display Username"
                maxLength={60}
                className="w-full px-3 py-2 rounded-lg text-xs bg-neutral-50 dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42] focus:outline-none focus:border-[#D4AF37]"
              />
              <input
                type="url"
                value={avatarInput}
                onChange={(e) => setAvatarInput(e.target.value)}
                placeholder="Avatar Image URL (https://...)"
                maxLength={500}
                className="w-full px-3 py-2 rounded-lg text-xs bg-neutral-50 dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42] focus:outline-none focus:border-[#D4AF37]"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#C59B27] text-neutral-950 font-semibold text-xs inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Profile</span>
              </button>
            </form>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
                Recent Balance Purchases (with Database Capacity Counter)
              </h3>
              {purchases.length === 0 ? (
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  No balance purchases recorded yet.
                </p>
              ) : (
                <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                  {purchases.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-lg border border-neutral-200 dark:border-[#383B42] bg-neutral-50 dark:bg-[#1E2024] px-3 py-2 text-xs flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-neutral-900 dark:text-neutral-100">
                          {p.provider === 'alirada'
                            ? `${p.amount} pts (Alirada)`
                            : `$${p.amount.toFixed(2)} USD (PayPal)`}
                        </p>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono-num truncate">
                          Order: {p.orderId} · +{p.messageQuotaGranted} msgs
                        </p>
                      </div>
                      <span className="font-mono-num text-[11px] text-[#9A6F00] dark:text-[#D4AF37] whitespace-nowrap shrink-0">
                        DB #{p.capacityIndex}/{p.capacityLimit} (C{p.cycleNumber})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
