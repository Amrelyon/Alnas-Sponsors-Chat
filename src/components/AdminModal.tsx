import {
  Ban,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Mail,
  RefreshCw,
  Shield,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  addAdminDelegate,
  blockUserForCycle,
  confirmAdminPasswordReset,
  deleteReportedCard,
  getAdminSettings,
  hasAdminPasscodeConfigured,
  initializeAdminPasscode,
  keepReportedCard,
  removeAdminDelegate,
  requestAdminPasswordReset,
  resetDatabaseCapacityCycle,
  saveAdminConfigAndNotifications,
  subscribeAdminDelegates,
  subscribeAdminReports,
  subscribeBlockedUsers,
  unblockUser,
  verifyAdminPasscode,
} from '../services/chatService';
import {
  PRIMARY_ADMIN_EMAIL,
  type AdminDelegate,
  type BlockedUser,
  type CardReport,
  type SystemConfig,
  type SystemCounters,
} from '../types';

interface AdminModalProps {
  open: boolean;
  onClose: () => void;
  adminEmail: string;
  config: SystemConfig;
  counters: SystemCounters;
  onJumpToCard: (cardId: string) => void;
}

export function AdminModal({
  open,
  onClose,
  adminEmail,
  config,
  counters,
  onJumpToCard,
}: AdminModalProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [passcodeConfigured, setPasscodeConfigured] = useState<boolean | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [setupConfirmInput, setSetupConfirmInput] = useState('');
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmailSent, setResetEmailSent] = useState<{
    mailtoUrl: string;
    webhookSent: boolean;
  } | null>(null);
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [tab, setTab] = useState<'reports' | 'blocks' | 'delegates' | 'settings'>('reports');

  const [reports, setReports] = useState<CardReport[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [delegates, setDelegates] = useState<AdminDelegate[]>([]);

  // Block form state
  const [blockEmail, setBlockEmail] = useState('');
  const [blockUsername, setBlockUsername] = useState('');
  const [blockImageUrl, setBlockImageUrl] = useState('');
  const [blockReason, setBlockReason] = useState('');

  // Delegate form state
  const [delegateEmail, setDelegateEmail] = useState('');

  // Config & payment settings
  const [draftConfig, setDraftConfig] = useState<SystemConfig>(config);
  const [paypalClientId, setPaypalClientId] = useState('');
  const [emailWebhookUrl, setEmailWebhookUrl] = useState('');

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraftConfig(config);
  }, [config]);

  useEffect(() => {
    if (!open || unlocked) return;
    setPasscodeConfigured(null);
    hasAdminPasscodeConfigured()
      .then(setPasscodeConfigured)
      .catch((err) => {
        setNotice(err instanceof Error ? err.message : 'Unable to load admin security status.');
        setPasscodeConfigured(false);
      });
  }, [open, unlocked]);

  useEffect(() => {
    if (!open || !unlocked) return;
    const unsubReports = subscribeAdminReports(setReports);
    const unsubBlocks = subscribeBlockedUsers(setBlockedUsers);
    const unsubDelegates = subscribeAdminDelegates(setDelegates);

    void getAdminSettings().then((s) => {
      if (s) {
        setPaypalClientId(s.paypalClientId || '');
        setEmailWebhookUrl(s.emailWebhookUrl || '');
      }
    });

    return () => {
      unsubReports();
      unsubBlocks();
      unsubDelegates();
    };
  }, [open, unlocked]);

  if (!open) return null;

  const handleInitialSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput !== setupConfirmInput) {
      setNotice('Passwords do not match.');
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await initializeAdminPasscode(passwordInput, adminEmail);
      setPasscodeConfigured(true);
      setUnlocked(true);
      setPasswordInput('');
      setSetupConfirmInput('');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to save admin password.');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const ok = await verifyAdminPasscode(passwordInput);
      if (ok) {
        setUnlocked(true);
        setPasswordInput('');
      } else {
        setNotice('Incorrect admin password.');
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to verify password.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendResetEmail = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await requestAdminPasswordReset(adminEmail || PRIMARY_ADMIN_EMAIL);
      setResetEmailSent(res);
      setNotice(
        res.webhookSent
          ? `Reset code dispatched to ${adminEmail || PRIMARY_ADMIN_EMAIL}.`
          : `Reset code generated. Open your email client below to send/receive the reset message for ${
              adminEmail || PRIMARY_ADMIN_EMAIL
            }.`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to initiate password reset.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      await confirmAdminPasswordReset(resetCode, newPassword);
      setForgotMode(false);
      setResetEmailSent(null);
      setResetCode('');
      setNewPassword('');
      setNotice('Admin password updated successfully. Sign in with your new password.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to reset password.');
    } finally {
      setBusy(false);
    }
  };

  const handleBlockUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      await blockUserForCycle({
        email: blockEmail,
        username: blockUsername,
        imageUrl: blockImageUrl,
        reason: blockReason,
        currentCycle: counters.recycleCycle,
        adminEmail,
      });
      setBlockEmail('');
      setBlockUsername('');
      setBlockImageUrl('');
      setBlockReason('');
      setNotice(`User blocked for Cycle ${counters.recycleCycle} until capacity resets/recycles.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to block user.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddDelegate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      await addAdminDelegate(delegateEmail, adminEmail);
      setDelegateEmail('');
      setNotice('Delegated admin added.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to add delegate.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      await saveAdminConfigAndNotifications({
        config: draftConfig,
        paypalClientId,
        emailWebhookUrl,
      });
      setNotice('Platform capacity, PayPal, and email settings saved.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetCapacity = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await resetDatabaseCapacityCycle();
      setNotice('Database capacity reset & recycled. All previous cycle blocks are now lifted.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to reset database capacity.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Admin Console"
    >
      <div className="w-full max-w-4xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-[#D4AF37]/60 bg-white dark:bg-[#232529] text-neutral-900 dark:text-neutral-100 p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-neutral-200 dark:border-[#34373D]">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-[#9A6F00] dark:text-[#D4AF37]" />
            <div>
              <h2 className="font-cinzel text-lg font-bold text-[#9A6F00] dark:text-[#D4AF37]">
                Admin Console
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Verified Admin: {adminEmail}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] rounded-lg border border-neutral-300 dark:border-[#454850] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {notice && (
          <div className="rounded-xl border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-3.5 py-2.5 text-xs">
            {notice}
          </div>
        )}

        {!unlocked ? (
          <div className="max-w-md mx-auto py-4 space-y-4">
            {passcodeConfigured === null ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 text-center py-4">
                Checking admin security settings...
              </p>
            ) : passcodeConfigured === false ? (
              <form onSubmit={handleInitialSetup} className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <KeyRound className="w-4 h-4 text-[#D4AF37]" />
                  <span>Set Initial Admin Panel Password</span>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  No password is stored in the public repository. Choose your Admin Panel
                  password now to store a salted hash securely in Firestore.
                </p>
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Choose admin password (min 6 chars)"
                  minLength={6}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-neutral-50 dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42] focus:outline-none focus:border-[#D4AF37]"
                />
                <input
                  type="password"
                  value={setupConfirmInput}
                  onChange={(e) => setSetupConfirmInput(e.target.value)}
                  placeholder="Confirm admin password"
                  minLength={6}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-neutral-50 dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42] focus:outline-none focus:border-[#D4AF37]"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#C59B27] text-neutral-950 font-semibold text-xs"
                  >
                    {busy ? 'Saving...' : 'Save & Unlock Admin Panel'}
                  </button>
                </div>
              </form>
            ) : !forgotMode ? (
              <form onSubmit={handleUnlock} className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <KeyRound className="w-4 h-4 text-[#D4AF37]" />
                  <span>Enter Admin Panel Password</span>
                </div>
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Admin password"
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-neutral-50 dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42] focus:outline-none focus:border-[#D4AF37]"
                />
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setForgotMode(true)}
                    className="text-xs text-[#9A6F00] dark:text-[#D4AF37] hover:underline"
                  >
                    Forgot Password?
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#C59B27] text-neutral-950 font-semibold text-xs"
                  >
                    {busy ? 'Verifying...' : 'Unlock Admin Panel'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <h3 className="text-sm font-semibold">Reset Admin Password</h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  Send a reset verification code to <strong>{adminEmail || PRIMARY_ADMIN_EMAIL}</strong>{' '}
                  to set a new admin password.
                </p>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSendResetEmail}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#C59B27] text-neutral-950 font-semibold text-xs inline-flex items-center justify-center gap-2"
                >
                  <Mail className="w-4 h-4" />
                  <span>Send Reset Email</span>
                </button>

                {resetEmailSent && (
                  <a
                    href={resetEmailSent.mailtoUrl}
                    className="block text-center text-xs text-[#9A6F00] dark:text-[#D4AF37] underline"
                  >
                    Open Email Client with Reset Code
                  </a>
                )}

                <form onSubmit={handleConfirmReset} className="space-y-2.5 pt-2 border-t border-neutral-200 dark:border-[#34373D]">
                  <input
                    type="text"
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                    placeholder="6-digit reset code"
                    required
                    className="w-full px-3 py-2 rounded-lg text-xs font-mono-num bg-neutral-50 dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42]"
                  />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New admin password (min 6 chars)"
                    required
                    minLength={6}
                    className="w-full px-3 py-2 rounded-lg text-xs bg-neutral-50 dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42]"
                  />
                  <div className="flex justify-between">
                    <button
                      type="button"
                      onClick={() => setForgotMode(false)}
                      className="text-xs text-neutral-500 hover:underline"
                    >
                      Back to Login
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-2 rounded-lg bg-[#D4AF37] text-neutral-950 font-semibold text-xs"
                    >
                      Set New Password
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Admin Tabs */}
            <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-neutral-100 dark:bg-[#1E2024] border border-neutral-200 dark:border-[#383B42]">
              {(
                [
                  ['reports', `Reports (${reports.filter((r) => r.status === 'pending').length})`],
                  ['blocks', `Block Users (${blockedUsers.length})`],
                  ['delegates', `Admin Delegates (${delegates.length})`],
                  ['settings', 'Capacity & PayPal'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    tab === key
                      ? 'bg-[#D4AF37] text-neutral-950'
                      : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Tab 1: Reported Cards */}
            {tab === 'reports' && (
              <div className="space-y-2.5">
                {reports.length === 0 ? (
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 py-6 text-center">
                    No reported cards in the queue.
                  </p>
                ) : (
                  reports.map((rep) => (
                    <div
                      key={rep.id}
                      className="rounded-xl border border-neutral-200 dark:border-[#383B42] bg-neutral-50 dark:bg-[#1E2024] p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold">
                          Author: {rep.reportedAuthorName} · Status:{' '}
                          <span className="text-[#9A6F00] dark:text-[#D4AF37] uppercase">
                            {rep.status}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToCard(rep.messageId);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 text-[#9A6F00] dark:text-[#D4AF37] hover:underline font-medium"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>View Card in Chat</span>
                        </button>
                      </div>
                      <p className="text-xs text-neutral-600 dark:text-neutral-300">
                        Reason: {rep.reason}
                      </p>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                        Link: {rep.cardLink}
                      </p>
                      {rep.status === 'pending' && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => deleteReportedCard(rep, adminEmail)}
                            className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete Card</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => keepReportedCard(rep, adminEmail)}
                            className="px-3 py-1.5 rounded-lg border border-[#D4AF37] text-[#9A6F00] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Keep As-Is</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Tab 2: Admin-Only User Blocking */}
            {tab === 'blocks' && (
              <div className="space-y-4">
                <form
                  onSubmit={handleBlockUser}
                  className="rounded-xl border border-neutral-200 dark:border-[#383B42] bg-neutral-50 dark:bg-[#1E2024] p-4 space-y-3"
                >
                  <h3 className="text-xs font-semibold">
                    Block User Until Database Capacity Resets / Recycles (Current Cycle{' '}
                    {counters.recycleCycle})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="email"
                      required
                      value={blockEmail}
                      onChange={(e) => setBlockEmail(e.target.value)}
                      placeholder="User Email"
                      className="px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#26282D] border border-neutral-300 dark:border-[#383B42]"
                    />
                    <input
                      type="text"
                      required
                      value={blockUsername}
                      onChange={(e) => setBlockUsername(e.target.value)}
                      placeholder="Username"
                      className="px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#26282D] border border-neutral-300 dark:border-[#383B42]"
                    />
                    <input
                      type="url"
                      value={blockImageUrl}
                      onChange={(e) => setBlockImageUrl(e.target.value)}
                      placeholder="User Image URL (https://...)"
                      className="px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#26282D] border border-neutral-300 dark:border-[#383B42]"
                    />
                    <input
                      type="text"
                      value={blockReason}
                      onChange={(e) => setBlockReason(e.target.value)}
                      placeholder="Reason (optional)"
                      className="px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#26282D] border border-neutral-300 dark:border-[#383B42]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#C59B27] text-neutral-950 font-semibold text-xs inline-flex items-center gap-1.5"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>Block User for Cycle {counters.recycleCycle}</span>
                  </button>
                </form>

                <div className="space-y-2">
                  {blockedUsers.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-xl border border-neutral-200 dark:border-[#383B42] bg-neutral-50 dark:bg-[#1E2024] p-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {b.imageUrl ? (
                          <img
                            src={b.imageUrl}
                            alt={b.username}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-neutral-300 dark:bg-[#32353B] flex items-center justify-center font-semibold shrink-0">
                            {b.username.slice(0, 1).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold truncate">
                            {b.username} · {b.email}
                          </p>
                          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            Blocked through Cycle {b.blockedUntilCycle} (
                            {b.blockedUntilCycle >= counters.recycleCycle ? 'Active' : 'Lifted'})
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => unblockUser(b.id)}
                        className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-[#454850] text-xs hover:bg-neutral-200/50 dark:hover:bg-[#2E3137]"
                      >
                        Unblock
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tab 3: Admin Delegation */}
            {tab === 'delegates' && (
              <div className="space-y-4">
                <form onSubmit={handleAddDelegate} className="flex gap-2">
                  <input
                    type="email"
                    required
                    value={delegateEmail}
                    onChange={(e) => setDelegateEmail(e.target.value)}
                    placeholder="Delegate admin email (e.g. colleague@gmail.com)"
                    className="flex-1 px-3 py-2 rounded-lg text-xs bg-neutral-50 dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42]"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#C59B27] text-neutral-950 font-semibold text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add Admin</span>
                  </button>
                </form>

                <div className="space-y-2 text-xs">
                  <div className="rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/5 px-3 py-2">
                    Primary Admin: <strong>{PRIMARY_ADMIN_EMAIL}</strong>
                  </div>
                  {delegates.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-lg border border-neutral-200 dark:border-[#383B42] bg-neutral-50 dark:bg-[#1E2024] px-3 py-2 flex items-center justify-between gap-3"
                    >
                      <span>
                        <strong>{d.email}</strong> (Added by {d.addedBy})
                      </span>
                      <button
                        type="button"
                        onClick={() => removeAdminDelegate(d.id)}
                        className="text-red-600 dark:text-red-400 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tab 4: Capacity, PayPal & Notification Settings */}
            {tab === 'settings' && (
              <form onSubmit={handleSaveSettings} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="font-medium">Database Capacity Limit (Records)</span>
                    <input
                      type="number"
                      min={10}
                      max={5000}
                      value={draftConfig.maxCapacity}
                      onChange={(e) =>
                        setDraftConfig({ ...draftConfig, maxCapacity: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 rounded-lg font-mono-num bg-neutral-50 dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium">Free Message Duration (Minutes)</span>
                    <input
                      type="number"
                      min={5}
                      max={1440}
                      value={draftConfig.freeDurationMinutes}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          freeDurationMinutes: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg font-mono-num bg-neutral-50 dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium">Alirada Hours per 25 pts</span>
                    <input
                      type="number"
                      min={1}
                      max={720}
                      value={draftConfig.aliradaHoursPer25Pts}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          aliradaHoursPer25Pts: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg font-mono-num bg-neutral-50 dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium">PayPal Hours per $1 USD</span>
                    <input
                      type="number"
                      min={1}
                      max={720}
                      value={draftConfig.paypalHoursPerUsd}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          paypalHoursPerUsd: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg font-mono-num bg-neutral-50 dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium">PayPal Hosted Button ID</span>
                    <input
                      type="text"
                      value={draftConfig.paypalHostedButtonId}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          paypalHostedButtonId: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg font-mono-num bg-neutral-50 dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium">PayPal Client ID (Reference)</span>
                    <input
                      type="text"
                      value={paypalClientId}
                      onChange={(e) => setPaypalClientId(e.target.value)}
                      placeholder="PayPal Client ID"
                      className="w-full px-3 py-2 rounded-lg font-mono-num bg-neutral-50 dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42]"
                    />
                  </label>
                </div>

                <label className="block space-y-1 text-xs">
                  <span className="font-medium">Admin Email Notification Webhook URL (Optional)</span>
                  <input
                    type="url"
                    value={emailWebhookUrl}
                    onChange={(e) => setEmailWebhookUrl(e.target.value)}
                    placeholder="https://... webhook for automated report & reset emails"
                    className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-[#1E2024] border border-neutral-300 dark:border-[#383B42]"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-neutral-200 dark:border-[#34373D]">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleResetCapacity}
                    className="px-4 py-2 rounded-lg border border-red-500/60 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Reset / Recycle Capacity Now (Cycle {counters.recycleCycle})</span>
                  </button>

                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#C59B27] text-neutral-950 font-semibold text-xs"
                  >
                    Save Settings
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
