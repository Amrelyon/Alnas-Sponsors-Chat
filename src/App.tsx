import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { deleteDoc, doc } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';
import { AdminModal } from './components/AdminModal';
import { BottomBar } from './components/BottomBar';
import { ChatFeed } from './components/ChatFeed';
import { ReportModal } from './components/ReportModal';
import { SponsorshipModal } from './components/SponsorshipModal';
import { TopBar } from './components/TopBar';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import {
  checkIsAdminUser,
  checkMyBlockStatus,
  ensureUserWallet,
  postChatMessage,
  subscribeMessages,
  subscribeSystemConfig,
  subscribeSystemCounters,
  subscribeUserPurchases,
  subscribeWallet,
} from './services/chatService';
import {
  DEFAULT_SYSTEM_CONFIG,
  DEFAULT_SYSTEM_COUNTERS,
  type BalancePurchase,
  type BlockedUser,
  type ChatMessage,
  type ChatScope,
  type SystemConfig,
  type SystemCounters,
  type ThemeMode,
  type UserWallet,
} from './types';

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('alnas_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  const [topCollapsed, setTopCollapsed] = useState(false);
  const [bottomCollapsed, setBottomCollapsed] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [config, setConfig] = useState<SystemConfig>(DEFAULT_SYSTEM_CONFIG);
  const [counters, setCounters] = useState<SystemCounters>(DEFAULT_SYSTEM_COUNTERS);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [feedLoading, setFeedLoading] = useState(true);

  const [wallet, setWallet] = useState<UserWallet | null>(null);
  const [purchases, setPurchases] = useState<BalancePurchase[]>([]);
  const [blockedRecord, setBlockedRecord] = useState<BlockedUser | null>(null);

  const [scopeFilter, setScopeFilter] = useState<'all' | ChatScope>('all');
  const [countryFilter, setCountryFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');

  const [walletOpen, setWalletOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<ChatMessage | null>(null);

  const [highlightedCardId, setHighlightedCardId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('card');
  });

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [authError, setAuthError] = useState<string | null>(null);

  // Sync theme class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('alnas_theme', theme);
  }, [theme]);

  // 1-second timer for live expiry countdowns
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        const emailLower = (nextUser.email || '').trim().toLowerCase();
        if (nextUser.emailVerified && emailLower === 'amrelyon@gmail.com') {
          setIsAdmin(true);
        } else if (nextUser.emailVerified) {
          checkIsAdminUser(nextUser.email)
            .then(setIsAdmin)
            .catch(() => setIsAdmin(false));
        } else {
          setIsAdmin(false);
        }

        if (nextUser.emailVerified) {
          ensureUserWallet(nextUser).catch((err) => {
            console.error('Wallet initialization error:', err);
          });
        }
      } else {
        setIsAdmin(false);
        setWallet(null);
        setPurchases([]);
        setBlockedRecord(null);
        setAdminOpen(false);
      }
    });
    return () => unsub();
  }, []);

  // Public real-time Firestore listeners
  useEffect(() => {
    const unsubConfig = subscribeSystemConfig(setConfig);
    const unsubCounters = subscribeSystemCounters(setCounters);
    const unsubMessages = subscribeMessages((list) => {
      setMessages(list);
      setFeedLoading(false);
    });
    return () => {
      unsubConfig();
      unsubCounters();
      unsubMessages();
    };
  }, []);

  // User-scoped real-time listeners
  useEffect(() => {
    if (!authReady || !user) return;
    const unsubWallet = subscribeWallet(user.uid, setWallet);
    const unsubPurchases = subscribeUserPurchases(user.uid, setPurchases);
    return () => {
      unsubWallet();
      unsubPurchases();
    };
  }, [authReady, user]);

  // Check if signed-in user is blocked in the current cycle
  useEffect(() => {
    if (!user?.email) {
      setBlockedRecord(null);
      return;
    }
    void checkMyBlockStatus(user.email, counters.recycleCycle).then(setBlockedRecord);
  }, [user?.email, counters.recycleCycle]);

  // Scroll to deep-linked card when loaded
  const jumpToCard = useCallback((cardId: string) => {
    setHighlightedCardId(cardId);
    setTimeout(() => {
      const el = document.getElementById(`card-${cardId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 100);
  }, []);

  useEffect(() => {
    if (highlightedCardId && !feedLoading) {
      jumpToCard(highlightedCardId);
    }
  }, [highlightedCardId, feedLoading, jumpToCard]);

  const handleSignIn = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled or failed.');
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOut(auth);
  }, []);

  const handleDeleteCard = useCallback(async (message: ChatMessage) => {
    try {
      await deleteDoc(doc(db, 'messages', message.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `messages/${message.id}`);
    }
  }, []);

  const handleSendMessage = useCallback(
    async (payload: Parameters<typeof postChatMessage>[0] extends infer T
      ? Omit<T, 'user' | 'wallet'>
      : never) => {
      if (!user || !wallet) {
        throw new Error('Please sign in and wait for your wallet to finish loading.');
      }
      await postChatMessage({
        ...payload,
        user,
        wallet,
      });
    },
    [user, wallet]
  );

  return (
    <div className="h-dvh flex flex-col overflow-hidden bg-white dark:bg-[#1E2024] text-neutral-900 dark:text-neutral-100">
      <TopBar
        collapsed={topCollapsed}
        onToggleCollapse={() => setTopCollapsed((v) => !v)}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        user={user}
        isAdmin={isAdmin}
        counters={counters}
        config={config}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onOpenWallet={() => setWalletOpen(true)}
        onOpenAdmin={() => {
          if (isAdmin) setAdminOpen(true);
        }}
      />

      {authError && (
        <div className="shrink-0 bg-red-500/10 border-b border-red-500/30 px-4 py-2 text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
          <span>{authError}</span>
          <button
            type="button"
            onClick={() => setAuthError(null)}
            className="font-semibold underline ml-3"
          >
            Dismiss
          </button>
        </div>
      )}

      <ChatFeed
        messages={messages}
        loading={feedLoading}
        nowMs={nowMs}
        currentUid={user?.uid || null}
        isAdmin={isAdmin}
        highlightedCardId={highlightedCardId}
        scopeFilter={scopeFilter}
        onScopeFilterChange={setScopeFilter}
        countryFilter={countryFilter}
        onCountryFilterChange={setCountryFilter}
        cityFilter={cityFilter}
        onCityFilterChange={setCityFilter}
        onReportCard={setReportTarget}
        onDeleteCard={handleDeleteCard}
      />

      <BottomBar
        collapsed={bottomCollapsed}
        onToggleCollapse={() => setBottomCollapsed((v) => !v)}
        user={user}
        wallet={wallet}
        blockedRecord={blockedRecord}
        counters={counters}
        config={config}
        nowMs={nowMs}
        onSignIn={handleSignIn}
        onOpenWallet={() => setWalletOpen(true)}
        onSendMessage={handleSendMessage}
      />

      <SponsorshipModal
        open={walletOpen}
        onClose={() => setWalletOpen(false)}
        user={user}
        wallet={wallet}
        purchases={purchases}
        counters={counters}
        config={config}
        nowMs={nowMs}
        onSignIn={handleSignIn}
      />

      <ReportModal
        message={reportTarget}
        reporterUid={user?.uid || null}
        onClose={() => setReportTarget(null)}
      />

      {/* Admin Console strictly rendered ONLY for authenticated/verified admins */}
      {isAdmin && user?.email && (
        <AdminModal
          open={adminOpen}
          onClose={() => setAdminOpen(false)}
          adminEmail={user.email}
          config={config}
          counters={counters}
          onJumpToCard={jumpToCard}
        />
      )}
    </div>
  );
}
