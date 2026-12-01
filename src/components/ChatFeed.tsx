import React, { useMemo, useState } from 'react';
import {
  ExternalLink,
  FileText,
  Flag,
  Globe,
  Link2,
  MapPin,
  Trash2,
} from 'lucide-react';
import type { ChatMessage, ChatScope } from '../types';
import { parseVideoEmbed, sanitizeHttpUrl } from '../utils/security';
import { formatDurationLabel, formatRemainingTime } from '../utils/sponsorship';

interface ChatFeedProps {
  messages: ChatMessage[];
  loading: boolean;
  nowMs: number;
  currentUid: string | null;
  isAdmin: boolean;
  highlightedCardId: string | null;
  scopeFilter: 'all' | ChatScope;
  onScopeFilterChange: (scope: 'all' | ChatScope) => void;
  countryFilter: string;
  onCountryFilterChange: (val: string) => void;
  cityFilter: string;
  onCityFilterChange: (val: string) => void;
  onReportCard: (message: ChatMessage) => void;
  onDeleteCard: (message: ChatMessage) => void;
}

const MediaImage = React.memo(function MediaImage({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="rounded-xl border border-neutral-200 dark:border-[#383B42] bg-neutral-100 dark:bg-[#1E2024] p-4 text-xs text-neutral-500 dark:text-neutral-400">
        Image unavailable from source URL.
      </div>
    );
  }
  return (
    <img
      src={src}
      alt="Chat attachment"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full max-h-96 object-cover rounded-xl border border-neutral-200 dark:border-[#383B42]"
      loading="lazy"
    />
  );
});

const MediaVideo = React.memo(function MediaVideo({ url }: { url: string }) {
  const [videoFailed, setVideoFailed] = useState(false);
  const parsed = useMemo(() => parseVideoEmbed(url), [url]);
  if (!parsed) return null;

  if (parsed.kind === 'youtube' || parsed.kind === 'vimeo') {
    return (
      <div className="aspect-video w-full overflow-hidden rounded-xl border border-neutral-200 dark:border-[#383B42] bg-black">
        <iframe
          src={parsed.embedUrl}
          title="Embedded video"
          className="w-full h-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }

  if (videoFailed) {
    return (
      <a
        href={parsed.embedUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#D4AF37]/40 bg-neutral-50 dark:bg-[#1E2024] text-xs font-medium text-[#9A6F00] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 transition-colors"
      >
        <span className="truncate">Open Video Stream: {parsed.embedUrl}</span>
        <ExternalLink className="w-4 h-4 shrink-0" />
      </a>
    );
  }

  return (
    <video
      src={parsed.embedUrl}
      controls
      playsInline
      preload="metadata"
      onError={() => setVideoFailed(true)}
      className="w-full max-h-96 rounded-xl border border-neutral-200 dark:border-[#383B42] bg-black"
    />
  );
});

const MessageCard = React.memo(function MessageCard({
  msg,
  nowMs,
  canDelete,
  canReport,
  isHighlighted,
  onReport,
  onDelete,
}: {
  msg: ChatMessage;
  nowMs: number;
  canDelete: boolean;
  canReport: boolean;
  isHighlighted: boolean;
  onReport: (m: ChatMessage) => void;
  onDelete: (m: ChatMessage) => void;
}) {
  const [copied, setCopied] = useState(false);
  const safeImage = sanitizeHttpUrl(msg.imageUrl);
  const safeDoc = sanitizeHttpUrl(msg.documentUrl);
  const safeLink = sanitizeHttpUrl(msg.linkUrl);
  const safeAvatar = sanitizeHttpUrl(msg.authorAvatarUrl);

  const expiresMs = msg.expiresAt?.toMillis?.() || 0;
  const remaining = formatRemainingTime(expiresMs, nowMs);

  const scopeLabel =
    msg.scope === 'global'
      ? 'Global'
      : msg.scope === 'country'
      ? `Country: ${msg.country || 'Unspecified'}`
      : `City: ${msg.city || 'Unspecified'}${msg.country ? `, ${msg.country}` : ''}`;

  const tierLabel = msg.isSponsored
    ? msg.paymentCurrency === 'alirada'
      ? `Sponsored · ${msg.amountPaid} pts (${formatDurationLabel(msg.durationHours)})`
      : `Sponsored · $${msg.amountPaid.toFixed(2)} USD (${formatDurationLabel(msg.durationHours)})`
    : `Free · ${formatDurationLabel(msg.durationHours)}`;

  const handleCopyLink = () => {
    const url = `${window.location.origin}${window.location.pathname}?card=${encodeURIComponent(msg.id)}`;
    void navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <article
      id={`card-${msg.id}`}
      className={`rounded-2xl p-4 sm:p-5 transition-colors border ${
        isHighlighted
          ? 'border-[#D4AF37] ring-2 ring-[#D4AF37]/40 bg-amber-50/40 dark:bg-[#2B2922]'
          : msg.isSponsored
          ? 'border-[#D4AF37]/55 bg-white dark:bg-[#26282D]'
          : 'border-neutral-200 dark:border-[#383B42] bg-white dark:bg-[#26282D]'
      }`}
    >
      {/* Header Metadata Row (Zero-pill clean text with · separators) */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {safeAvatar ? (
            <img
              src={safeAvatar}
              alt={msg.authorName}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-neutral-200 dark:border-[#383B42] shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-neutral-200 dark:bg-[#32353B] text-neutral-800 dark:text-neutral-200 font-semibold text-sm flex items-center justify-center shrink-0">
              {msg.authorName.slice(0, 1).toUpperCase()}
            </div>
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-semibold text-sm text-neutral-900 dark:text-neutral-100 truncate">
                {msg.authorName}
              </span>
              <span className="text-neutral-300 dark:text-neutral-600" aria-hidden="true">
                ·
              </span>
              <span
                className={`text-xs font-medium ${
                  msg.isSponsored
                    ? 'text-[#9A6F00] dark:text-[#D4AF37]'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                {tierLabel}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              <span className="inline-flex items-center gap-1">
                {msg.scope === 'global' ? (
                  <Globe className="w-3 h-3 text-[#9A6F00] dark:text-[#D4AF37]" />
                ) : (
                  <MapPin className="w-3 h-3 text-[#9A6F00] dark:text-[#D4AF37]" />
                )}
                <span>{scopeLabel}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">Active: {remaining}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                DB Slot {msg.capacitySlot}/{msg.capacityLimit} (Cycle {msg.cycleNumber})
              </span>
            </div>
          </div>
        </div>

        {/* Card Actions */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleCopyLink}
            title="Copy direct link to this card"
            className="min-h-[34px] px-2 rounded-lg text-xs text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-[#32353B] transition-colors flex items-center gap-1 whitespace-nowrap"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{copied ? 'Copied' : 'Link'}</span>
          </button>

          {canReport && (
            <button
              type="button"
              onClick={() => onReport(msg)}
              title="Report card to admin"
              className="min-h-[34px] px-2 rounded-lg text-xs text-neutral-500 dark:text-neutral-400 hover:text-amber-700 dark:hover:text-[#D4AF37] hover:bg-neutral-100 dark:hover:bg-[#32353B] transition-colors flex items-center gap-1 whitespace-nowrap"
            >
              <Flag className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Report</span>
            </button>
          )}

          {canDelete && (
            <button
              type="button"
              onClick={() => onDelete(msg)}
              title="Delete card"
              className="min-h-[34px] px-2 rounded-lg text-xs text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors flex items-center gap-1 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Multi-Media Content Stack (Supports all 5 types in 1 card) */}
      <div className="mt-3.5 space-y-3">
        {msg.text && (
          <p className="text-[15px] leading-relaxed text-neutral-800 dark:text-neutral-100 whitespace-pre-wrap break-words">
            {msg.text}
          </p>
        )}

        {msg.videoUrl && <MediaVideo url={msg.videoUrl} />}

        {safeImage && <MediaImage src={safeImage} />}

        {safeDoc && (
          <a
            href={safeDoc}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-3 p-3 rounded-xl border border-neutral-200 dark:border-[#383B42] bg-neutral-50 dark:bg-[#1E2024] hover:border-[#D4AF37]/60 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <FileText className="w-4 h-4 text-[#9A6F00] dark:text-[#D4AF37] shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                  {msg.documentName || 'Attached Document'}
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                  {safeDoc}
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-[#9A6F00] dark:text-[#D4AF37] whitespace-nowrap shrink-0">
              Open
            </span>
          </a>
        )}

        {safeLink && (
          <a
            href={safeLink}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/5 hover:bg-[#D4AF37]/10 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ExternalLink className="w-4 h-4 text-[#9A6F00] dark:text-[#D4AF37] shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                  {msg.linkLabel || 'Shared Link'}
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                  {safeLink}
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-[#9A6F00] dark:text-[#D4AF37] whitespace-nowrap shrink-0">
              Visit
            </span>
          </a>
        )}
      </div>
    </article>
  );
});

export function ChatFeed({
  messages,
  loading,
  nowMs,
  currentUid,
  isAdmin,
  highlightedCardId,
  scopeFilter,
  onScopeFilterChange,
  countryFilter,
  onCountryFilterChange,
  cityFilter,
  onCityFilterChange,
  onReportCard,
  onDeleteCard,
}: ChatFeedProps) {
  const activeMessages = useMemo(() => {
    const cFilter = countryFilter.trim().toLowerCase();
    const tFilter = cityFilter.trim().toLowerCase();

    return messages
      .filter((m) => {
        const expiresMs = m.expiresAt?.toMillis?.() || 0;
        if (expiresMs <= nowMs) return false;
        if (scopeFilter !== 'all' && m.scope !== scopeFilter) return false;
        if (cFilter && !(m.country || '').toLowerCase().includes(cFilter)) return false;
        if (tFilter && !(m.city || '').toLowerCase().includes(tFilter)) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.isSponsored !== b.isSponsored) return a.isSponsored ? -1 : 1;
        return (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0);
      });
  }, [messages, nowMs, scopeFilter, countryFilter, cityFilter]);

  return (
    <main className="flex-1 overflow-y-auto bg-neutral-50 dark:bg-[#1E2024] transition-colors">
      <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 space-y-4">
        {/* Interactive Scope Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-[#34373D]">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-200/70 dark:bg-[#26282D] border border-neutral-200 dark:border-[#383B42]">
            {(['all', 'global', 'country', 'city'] as const).map((tab) => {
              const active = scopeFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => onScopeFilterChange(tab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#D4AF37] text-neutral-950'
                      : 'text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  {tab === 'all' ? 'All Scopes' : tab}
                </button>
              );
            })}
          </div>

          {(scopeFilter === 'country' || scopeFilter === 'city') && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={countryFilter}
                onChange={(e) => onCountryFilterChange(e.target.value)}
                placeholder="Filter country..."
                className="px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-[#26282D] border border-neutral-300 dark:border-[#383B42] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#D4AF37]"
              />
              {scopeFilter === 'city' && (
                <input
                  type="text"
                  value={cityFilter}
                  onChange={(e) => onCityFilterChange(e.target.value)}
                  placeholder="Filter city..."
                  className="px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-[#26282D] border border-neutral-300 dark:border-[#383B42] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#D4AF37]"
                />
              )}
            </div>
          )}
        </div>

        {/* Feed States */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-36 rounded-2xl border border-neutral-200 dark:border-[#383B42] bg-white dark:bg-[#26282D] animate-pulse"
              />
            ))}
          </div>
        ) : activeMessages.length === 0 ? (
          <div className="rounded-2xl border border-neutral-200 dark:border-[#383B42] bg-white dark:bg-[#26282D] p-10 text-center space-y-2">
            <p className="font-cinzel text-lg font-semibold text-[#9A6F00] dark:text-[#D4AF37]">
              No Active Messages in This Scope
            </p>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Send a free or sponsored multi-media message below to start the conversation.
            </p>
          </div>
        ) : (
          <div className="space-y-3 pb-4">
            {activeMessages.map((msg) => (
              <MessageCard
                key={msg.id}
                msg={msg}
                nowMs={nowMs}
                canDelete={Boolean(isAdmin || (currentUid && msg.authorUid === currentUid))}
                canReport={Boolean(currentUid)}
                isHighlighted={highlightedCardId === msg.id}
                onReport={onReportCard}
                onDelete={onDeleteCard}
              />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
