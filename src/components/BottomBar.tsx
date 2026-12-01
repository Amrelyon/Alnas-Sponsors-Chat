import type { User } from 'firebase/auth';
import {
  ChevronDown,
  ChevronUp,
  FileText,
  Image as ImageIcon,
  Link2,
  Send,
  Upload,
  Video,
  Wallet,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { uploadMediaFile } from '../services/chatService';
import type {
  BlockedUser,
  ChatScope,
  PaymentCurrency,
  SystemConfig,
  SystemCounters,
  UserWallet,
} from '../types';
import {
  computeMessageDurationHours,
  formatDurationLabel,
  formatRemainingTime,
} from '../utils/sponsorship';

interface BottomBarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  user: User | null;
  wallet: UserWallet | null;
  blockedRecord: BlockedUser | null;
  counters: SystemCounters;
  config: SystemConfig;
  nowMs: number;
  onSignIn: () => void;
  onOpenWallet: () => void;
  onSendMessage: (payload: {
    scope: ChatScope;
    country: string;
    city: string;
    text: string;
    imageUrl: string;
    videoUrl: string;
    documentUrl: string;
    documentName: string;
    linkUrl: string;
    linkLabel: string;
    paymentCurrency: PaymentCurrency;
    amountPaid: number;
  }) => Promise<void>;
}

export function BottomBar({
  collapsed,
  onToggleCollapse,
  user,
  wallet,
  blockedRecord,
  counters,
  config,
  nowMs,
  onSignIn,
  onOpenWallet,
  onSendMessage,
}: BottomBarProps) {
  const [scope, setScope] = useState<ChatScope>('global');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');

  const [text, setText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [documentUrl, setDocumentUrl] = useState('');
  const [documentName, setDocumentName] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkLabel, setLinkLabel] = useState('');

  const [showMediaPanel, setShowMediaPanel] = useState(false);
  const [paymentCurrency, setPaymentCurrency] = useState<PaymentCurrency>('free');
  const [aliradaSpend, setAliradaSpend] = useState(25);
  const [paypalSpend, setPaypalSpend] = useState(2);

  const [uploading, setUploading] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const activeAmount =
    paymentCurrency === 'alirada'
      ? aliradaSpend
      : paymentCurrency === 'paypal'
      ? paypalSpend
      : 0;

  const estimatedDurationHours = useMemo(
    () => computeMessageDurationHours(paymentCurrency, activeAmount, config),
    [paymentCurrency, activeAmount, config]
  );

  const aliradaExpiryLabel = wallet?.aliradaExpiresAt
    ? formatRemainingTime(wallet.aliradaExpiresAt.toMillis(), nowMs)
    : 'No active pack';
  const paypalExpiryLabel = wallet?.paypalExpiresAt
    ? formatRemainingTime(wallet.paypalExpiresAt.toMillis(), nowMs)
    : 'No active pack';

  const nextSlot = (counters.totalWrites % config.maxCapacity) + 1;

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'images' | 'videos' | 'documents'
  ) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploading(kind);
    setFeedback(null);
    try {
      const url = await uploadMediaFile(user.uid, file, kind);
      if (kind === 'images') setImageUrl(url);
      if (kind === 'videos') setVideoUrl(url);
      if (kind === 'documents') {
        setDocumentUrl(url);
        if (!documentName) setDocumentName(file.name);
      }
      setShowMediaPanel(true);
    } catch {
      setFeedback('Direct file upload requires Storage rules; you can paste any https:// media URL.');
    } finally {
      setUploading(null);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onSignIn();
      return;
    }
    if (blockedRecord) {
      setFeedback(
        `Your account is blocked until database capacity resets/recycles (Cycle ${
          blockedRecord.blockedUntilCycle + 1
        }).`
      );
      return;
    }

    setSending(true);
    setFeedback(null);
    try {
      await onSendMessage({
        scope,
        country,
        city,
        text,
        imageUrl,
        videoUrl,
        documentUrl,
        documentName,
        linkUrl,
        linkLabel,
        paymentCurrency,
        amountPaid: activeAmount,
      });
      setText('');
      setImageUrl('');
      setVideoUrl('');
      setDocumentUrl('');
      setDocumentName('');
      setLinkUrl('');
      setLinkLabel('');
      setShowMediaPanel(false);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to post message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <footer className="shrink-0 z-30 border-t border-neutral-200 dark:border-[#383B42] bg-white/95 dark:bg-[#232529]/95 backdrop-blur-md transition-colors">
      {/* Slim Always-Accessible Control Header */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs min-w-0">
          <span className="font-mono-num text-neutral-700 dark:text-neutral-200">
            DB {counters.storedCount}/{config.maxCapacity}
          </span>
          {wallet && (
            <>
              <span className="text-neutral-300 dark:text-neutral-600" aria-hidden="true">
                ·
              </span>
              <span className="font-mono-num text-[#9A6F00] dark:text-[#D4AF37]">
                Alirada: {wallet.aliradaBalance} pts ({wallet.aliradaMessageQuota} msgs)
              </span>
              <span className="text-neutral-300 dark:text-neutral-600 hidden sm:inline" aria-hidden="true">
                ·
              </span>
              <span className="font-mono-num text-[#9A6F00] dark:text-[#D4AF37] hidden sm:inline">
                PayPal: ${wallet.paypalBalance.toFixed(2)} ({wallet.paypalMessageQuota} msgs)
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenWallet}
            className="min-h-[34px] px-2.5 rounded-lg border border-[#D4AF37]/60 text-[#9A6F00] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>Buy Balance</span>
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand composer bar' : 'Collapse composer bar'}
            className="min-h-[34px] px-2.5 rounded-lg border border-neutral-300 dark:border-[#454850] text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#2E3137] text-xs font-medium flex items-center gap-1 whitespace-nowrap"
          >
            {collapsed ? (
              <>
                <ChevronUp className="w-4 h-4" />
                <span>Compose</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-4 h-4" />
                <span>Hide</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Full Composer & Sponsorship Controls */}
      {!collapsed && (
        <form
          onSubmit={handleSubmit}
          className="border-t border-neutral-200 dark:border-[#34373D] max-w-7xl mx-auto px-3 sm:px-6 py-3 space-y-2.5"
        >
          {blockedRecord && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              Account blocked ({blockedRecord.username}) until database capacity recycles past Cycle{' '}
              {blockedRecord.blockedUntilCycle}.
            </div>
          )}

          {feedback && (
            <div className="rounded-xl border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100">
              {feedback}
            </div>
          )}

          {/* Top Composer Row: Scope + Sponsorship Balance Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Scope Selector */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-neutral-100 dark:bg-[#1E2024] border border-neutral-200 dark:border-[#383B42]">
                {(['global', 'country', 'city'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setScope(s)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold capitalize transition-colors whitespace-nowrap ${
                      scope === s
                        ? 'bg-[#D4AF37] text-neutral-950'
                        : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>

              {(scope === 'country' || scope === 'city') && (
                <input
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="Country"
                  maxLength={80}
                  className="w-28 sm:w-36 px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#D4AF37]"
                />
              )}

              {scope === 'city' && (
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City"
                  maxLength={80}
                  className="w-28 sm:w-36 px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#D4AF37]"
                />
              )}
            </div>

            {/* Free vs Sponsored (Alirada / PayPal) Controls */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-neutral-100 dark:bg-[#1E2024] border border-neutral-200 dark:border-[#383B42]">
                <button
                  type="button"
                  onClick={() => setPaymentCurrency('free')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                    paymentCurrency === 'free'
                      ? 'bg-[#D4AF37] text-neutral-950'
                      : 'text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  Free ({wallet ? wallet.freeMessageQuotaRemaining : 5})
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentCurrency('alirada')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                    paymentCurrency === 'alirada'
                      ? 'bg-[#D4AF37] text-neutral-950'
                      : 'text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  Alirada (pts)
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentCurrency('paypal')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                    paymentCurrency === 'paypal'
                      ? 'bg-[#D4AF37] text-neutral-950'
                      : 'text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  PayPal (USD)
                </button>
              </div>

              {paymentCurrency === 'alirada' && (
                <label className="flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300">
                  <span>Spend:</span>
                  <input
                    type="number"
                    min={5}
                    max={10000}
                    step={5}
                    value={aliradaSpend}
                    onChange={(e) => setAliradaSpend(Math.max(1, Number(e.target.value)))}
                    className="w-16 px-2 py-1 rounded-lg font-mono-num text-xs bg-white dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#D4AF37]"
                  />
                  <span>pts</span>
                </label>
              )}

              {paymentCurrency === 'paypal' && (
                <label className="flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300">
                  <span>Spend: $</span>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    step={1}
                    value={paypalSpend}
                    onChange={(e) => setPaypalSpend(Math.max(1, Number(e.target.value)))}
                    className="w-16 px-2 py-1 rounded-lg font-mono-num text-xs bg-white dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#D4AF37]"
                  />
                  <span>USD</span>
                </label>
              )}

              <span className="font-mono-num text-[#9A6F00] dark:text-[#D4AF37] whitespace-nowrap">
                Active: {formatDurationLabel(estimatedDurationHours)}
              </span>
            </div>
          </div>

          {/* Wallet Expiry Summary */}
          {wallet && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-neutral-500 dark:text-neutral-400">
              <span>
                Alirada Validity: <strong className="font-mono-num">{aliradaExpiryLabel}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                PayPal Validity: <strong className="font-mono-num">{paypalExpiryLabel}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Next DB Counter:{' '}
                <strong className="font-mono-num">
                  #{nextSlot} / {config.maxCapacity}
                </strong>
              </span>
            </div>
          )}

          {/* Expandable 4-Attachment Media Drawer (Image, Video, Document, Link) */}
          {showMediaPanel && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-neutral-600 dark:text-neutral-300">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <ImageIcon className="w-3 h-3 text-[#D4AF37]" /> Image URL
                  </span>
                  {user && (
                    <label className="cursor-pointer text-[#9A6F00] dark:text-[#D4AF37] hover:underline inline-flex items-center gap-1">
                      <Upload className="w-3 h-3" />
                      <span>{uploading === 'images' ? 'Uploading...' : 'Upload'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleFileUpload(e, 'images')}
                      />
                    </label>
                  )}
                </div>
                <input
                  type="url"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://... image"
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-neutral-600 dark:text-neutral-300">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <Video className="w-3 h-3 text-[#D4AF37]" /> Video URL
                  </span>
                  {user && (
                    <label className="cursor-pointer text-[#9A6F00] dark:text-[#D4AF37] hover:underline inline-flex items-center gap-1">
                      <Upload className="w-3 h-3" />
                      <span>{uploading === 'videos' ? 'Uploading...' : 'Upload'}</span>
                      <input
                        type="file"
                        accept="video/*"
                        className="hidden"
                        onChange={(e) => handleFileUpload(e, 'videos')}
                      />
                    </label>
                  )}
                </div>
                <input
                  type="url"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="YouTube, Vimeo, or .mp4 URL"
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-neutral-600 dark:text-neutral-300">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <FileText className="w-3 h-3 text-[#D4AF37]" /> Document URL
                  </span>
                  {user && (
                    <label className="cursor-pointer text-[#9A6F00] dark:text-[#D4AF37] hover:underline inline-flex items-center gap-1">
                      <Upload className="w-3 h-3" />
                      <span>{uploading === 'documents' ? 'Uploading...' : 'Upload'}</span>
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx,.txt,.csv,.xlsx,.ppt,.pptx"
                        className="hidden"
                        onChange={(e) => handleFileUpload(e, 'documents')}
                      />
                    </label>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="url"
                    value={documentUrl}
                    onChange={(e) => setDocumentUrl(e.target.value)}
                    placeholder="https://... PDF/Doc"
                    className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#D4AF37]"
                  />
                  <input
                    type="text"
                    value={documentName}
                    onChange={(e) => setDocumentName(e.target.value)}
                    placeholder="Title"
                    className="w-20 px-2 py-1.5 rounded-lg text-xs bg-white dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-600 dark:text-neutral-300">
                  <Link2 className="w-3 h-3 text-[#D4AF37]" /> External Link
                </span>
                <div className="flex gap-1.5">
                  <input
                    type="url"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://... link"
                    className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#D4AF37]"
                  />
                  <input
                    type="text"
                    value={linkLabel}
                    onChange={(e) => setLinkLabel(e.target.value)}
                    placeholder="Label"
                    className="w-20 px-2 py-1.5 rounded-lg text-xs bg-white dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Main Text Input + Media Trigger + Golden Send CTA */}
          <div className="flex items-stretch gap-2">
            <button
              type="button"
              onClick={() => setShowMediaPanel((v) => !v)}
              className={`px-3 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                showMediaPanel || imageUrl || videoUrl || documentUrl || linkUrl
                  ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#9A6F00] dark:text-[#D4AF37]'
                  : 'border-neutral-300 dark:border-[#383B42] text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#2E3137]'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Media & Links</span>
              <span className="sm:hidden">+Media</span>
            </button>

            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={2000}
              placeholder={
                user
                  ? 'Write your message (combine text, image, video, document, and link in one card)...'
                  : 'Sign in with Google to post messages...'
              }
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl text-sm bg-neutral-50 dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42] text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:border-[#D4AF37]"
            />

            <button
              type="submit"
              disabled={sending || Boolean(blockedRecord)}
              className="px-4 sm:px-5 rounded-xl bg-[#D4AF37] hover:bg-[#C59B27] disabled:opacity-50 text-neutral-950 font-semibold text-xs sm:text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>{sending ? 'Sending...' : user ? 'Send' : 'Sign In'}</span>
            </button>
          </div>
        </form>
      )}
    </footer>
  );
}
