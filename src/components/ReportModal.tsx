import { Flag, Mail, X } from 'lucide-react';
import React, { useState } from 'react';
import { submitCardReport } from '../services/chatService';
import { PRIMARY_ADMIN_EMAIL, type ChatMessage } from '../types';

interface ReportModalProps {
  message: ChatMessage | null;
  reporterUid: string | null;
  onClose: () => void;
}

export function ReportModal({ message, reporterUid, onClose }: ReportModalProps) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedLink, setSubmittedLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!message) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reporterUid) return;
    if (reason.trim().length < 2) {
      setError('Please enter a brief reason for reporting this card.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await submitCardReport(message, reporterUid, reason.trim());
      setSubmittedLink(res.cardLink);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  const mailtoHref = submittedLink
    ? `mailto:${PRIMARY_ADMIN_EMAIL}?subject=${encodeURIComponent(
        'Alnas Sponsored Chat — Card Report'
      )}&body=${encodeURIComponent(
        `Reported Card Link: ${submittedLink}\nAuthor: ${message.authorName}\nReason: ${reason}`
      )}`
    : '#';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Report Card"
    >
      <div className="w-full max-w-md rounded-2xl border border-neutral-200 dark:border-[#383B42] bg-white dark:bg-[#232529] text-neutral-900 dark:text-neutral-100 p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-cinzel text-base font-bold text-[#9A6F00] dark:text-[#D4AF37] flex items-center gap-2">
            <Flag className="w-4 h-4" />
            <span>Report Card</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[34px] min-w-[34px] rounded-lg border border-neutral-300 dark:border-[#454850] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submittedLink ? (
          <div className="space-y-3 text-xs">
            <p className="text-neutral-700 dark:text-neutral-200">
              Report queued for admin review ({PRIMARY_ADMIN_EMAIL}).
            </p>
            <div className="rounded-lg border border-neutral-200 dark:border-[#383B42] bg-neutral-50 dark:bg-[#1E2024] p-2.5 break-all font-mono-num text-[11px]">
              {submittedLink}
            </div>
            <div className="flex items-center gap-2">
              <a
                href={mailtoHref}
                className="flex-1 py-2 px-3 rounded-lg bg-[#D4AF37] hover:bg-[#C59B27] text-neutral-950 font-semibold text-xs flex items-center justify-center gap-1.5"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Send Email Notice</span>
              </a>
              <button
                type="button"
                onClick={onClose}
                className="py-2 px-3 rounded-lg border border-neutral-300 dark:border-[#454850] text-xs font-medium"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Reporting card by <strong>{message.authorName}</strong>. A direct card link will be
              sent to the admin so they can delete or keep it as-is.
            </p>

            {error && (
              <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
            )}

            <textarea
              rows={3}
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why this card should be reviewed..."
              className="w-full px-3 py-2 rounded-xl text-xs bg-neutral-50 dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42] focus:outline-none focus:border-[#D4AF37]"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg border border-neutral-300 dark:border-[#454850] text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#C59B27] text-neutral-950 font-semibold text-xs"
              >
                {submitting ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
