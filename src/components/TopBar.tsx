import type { User } from 'firebase/auth';
import {
  ChevronDown,
  ChevronUp,
  Languages,
  LogIn,
  LogOut,
  Moon,
  Shield,
  Sun,
  Wallet,
} from 'lucide-react';
import { useEffect } from 'react';
import type { SystemConfig, SystemCounters, ThemeMode } from '../types';

interface TopBarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  user: User | null;
  isAdmin: boolean;
  counters: SystemCounters;
  config: SystemConfig;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenWallet: () => void;
  onOpenAdmin: () => void;
}

export function TopBar({
  collapsed,
  onToggleCollapse,
  theme,
  onToggleTheme,
  user,
  isAdmin,
  counters,
  config,
  onSignIn,
  onSignOut,
  onOpenWallet,
  onOpenAdmin,
}: TopBarProps) {
  useEffect(() => {
    const tryInit = () => {
      const target = document.getElementById('google_translate_element');
      if (!target || target.querySelector('.goog-te-combo')) return Boolean(target?.querySelector('.goog-te-combo'));
      if (window.googleTranslateElementInit) {
        window.googleTranslateElementInit();
      }
      return Boolean(target.querySelector('.goog-te-combo'));
    };

    if (!tryInit()) {
      const interval = setInterval(() => {
        if (tryInit()) clearInterval(interval);
      }, 400);
      const timeout = setTimeout(() => clearInterval(interval), 15000);
      return () => {
        clearInterval(interval);
        clearTimeout(timeout);
      };
    }
  }, []);

  // Keep Google Translate top banner hidden and body offset at 0 whenever language changes
  useEffect(() => {
    const suppressBanner = () => {
      if (document.body.style.top && document.body.style.top !== '0px') {
        document.body.style.top = '0px';
      }
      if (document.documentElement.style.marginTop && document.documentElement.style.marginTop !== '0px') {
        document.documentElement.style.marginTop = '0px';
      }
      const banners = document.querySelectorAll(
        'body > .skiptranslate, iframe.goog-te-banner-frame, .VIpgJd-ZVi9od-ORHb-OEVmcd'
      );
      banners.forEach((el) => {
        if (el instanceof HTMLElement && el.style.display !== 'none') {
          el.style.display = 'none';
        }
      });
    };

    suppressBanner();
    const observer = new MutationObserver(suppressBanner);
    observer.observe(document.body, {
      childList: true,
      attributes: true,
      attributeFilter: ['style', 'class'],
    });
    return () => observer.disconnect();
  }, []);

  return (
    <header className="shrink-0 z-30 border-b border-neutral-200 dark:border-[#383B42] bg-white/95 dark:bg-[#232529]/95 backdrop-blur-md transition-colors">
      {/* Primary Single-Row Header */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
        {/* Title in Cinzel with NO logo */}
        <h1 className="font-cinzel text-base sm:text-xl font-bold tracking-wide text-neutral-900 dark:text-neutral-100 whitespace-nowrap truncate">
          Alnas Sponsored Chat
        </h1>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to White Theme' : 'Switch to Dark Natural Gray Theme'}
            aria-label="Toggle theme"
            className="min-h-[36px] min-w-[36px] px-2 sm:px-2.5 rounded-lg border border-[#D4AF37]/50 text-[#9A6F00] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 flex items-center justify-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span className="hidden lg:inline">
              {theme === 'dark' ? 'White' : 'Dark Gray'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenWallet}
            className="min-h-[36px] px-2.5 sm:px-3 rounded-lg bg-[#D4AF37] hover:bg-[#C59B27] text-neutral-950 font-semibold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Wallet className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Balances</span>
          </button>

          {/* Admin Panel button strictly visible ONLY to verified admins */}
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="min-h-[36px] px-2.5 sm:px-3 rounded-lg bg-[#D4AF37]/20 border border-[#D4AF37] text-[#9A6F00] dark:text-[#D4AF37] hover:bg-[#D4AF37]/30 font-semibold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Admin</span>
            </button>
          )}

          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              title={`Signed in as ${user.email || 'Participant'}`}
              className="min-h-[36px] px-2 sm:px-2.5 rounded-lg border border-neutral-300 dark:border-[#454850] text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#2E3137] text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="min-h-[36px] px-2.5 sm:px-3 rounded-lg bg-[#D4AF37] hover:bg-[#C59B27] text-neutral-950 font-semibold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand header info' : 'Collapse header info'}
            title={collapsed ? 'Expand header info' : 'Collapse header info'}
            className="min-h-[36px] min-w-[36px] rounded-lg border border-neutral-300 dark:border-[#454850] text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#2E3137] flex items-center justify-center transition-colors shrink-0"
          >
            {collapsed ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronUp className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Info, Translator & Pinned Currency Totals Strip (stays mounted to preserve Google Translate state) */}
      <div
        className={`${
          collapsed ? 'hidden' : 'block'
        } border-t border-neutral-200 dark:border-[#34373D] bg-neutral-50 dark:bg-[#1E2024]`}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs">
          {/* Pinned / Locked Separate Currency Totals */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <div className="flex items-center gap-1.5">
              <span className="text-neutral-500 dark:text-neutral-400">
                Pinned Total Bought (Alirada):
              </span>
              <span className="font-mono-num font-semibold text-[#9A6F00] dark:text-[#D4AF37]">
                {counters.totalAliradaBought.toLocaleString()} pts
              </span>
            </div>
            <span className="text-neutral-300 dark:text-neutral-600" aria-hidden="true">
              ·
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-neutral-500 dark:text-neutral-400">
                Pinned Total Bought (PayPal):
              </span>
              <span className="font-mono-num font-semibold text-[#9A6F00] dark:text-[#D4AF37]">
                ${counters.totalPaypalBought.toFixed(2)} USD
              </span>
            </div>
          </div>

          {/* Live Database Capacity, Signed-in Account, & Google Page Translator */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-neutral-600 dark:text-neutral-300">
            <span>
              DB Capacity:{' '}
              <strong className="font-mono-num text-neutral-900 dark:text-neutral-100">
                {counters.storedCount} / {config.maxCapacity}
              </strong>
            </span>
            <span className="text-neutral-300 dark:text-neutral-600" aria-hidden="true">
              ·
            </span>
            <span>
              Cycle{' '}
              <strong className="font-mono-num text-neutral-900 dark:text-neutral-100">
                {counters.recycleCycle}
              </strong>
            </span>
            {user?.email && (
              <>
                <span className="text-neutral-300 dark:text-neutral-600" aria-hidden="true">
                  ·
                </span>
                <span className="text-neutral-500 dark:text-neutral-400 truncate max-w-[200px]">
                  {user.email}
                </span>
              </>
            )}
            <div className="flex items-center gap-1.5" aria-label="Page translator">
              <Languages className="w-3.5 h-3.5 text-[#9A6F00] dark:text-[#D4AF37] shrink-0" />
              <div id="google_translate_element" className="min-w-[120px]" />
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
