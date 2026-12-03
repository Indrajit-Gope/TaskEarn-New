import React from 'react';
import { Globe, Moon, Sun } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import type { AppRoute } from './Navbar';
import { TaskEarnLogo } from './Navbar';

export type LegalDocType = 'privacy' | 'terms' | 'refund';

interface FooterProps {
  onNavigate: (route: AppRoute, authMode?: 'login' | 'register' | 'owner') => void;
  onOpenLegal: (doc: LegalDocType) => void;
}

export function Footer({ onNavigate, onOpenLegal }: FooterProps) {
  const { theme, toggleTheme } = useTheme();
  const { language, toggleLanguage, t } = useLanguage();

  return (
    <footer className="bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="space-y-3">
            <TaskEarnLogo />
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-xs">
              {t.tagline}. {t.footer.blurb}
            </p>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {theme === 'dark' ? t.common.lightMode : t.common.darkMode}
              </button>
              <button
                type="button"
                onClick={toggleLanguage}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900"
              >
                <Globe className="w-3.5 h-3.5" />
                {language === 'en' ? 'বাংলা' : 'English'}
              </button>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              {t.footer.marketplaceHeading}
            </h3>
            <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <button type="button" onClick={() => onNavigate('tasks')} className="hover:text-slate-900 dark:hover:text-white">
                  {t.footer.browseTasks}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('how-it-works')} className="hover:text-slate-900 dark:hover:text-white">
                  {t.footer.howItWorks}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('leaderboard')} className="hover:text-slate-900 dark:hover:text-white">
                  {t.footer.workerLeaderboard}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('auth', 'register')} className="hover:text-slate-900 dark:hover:text-white">
                  {t.footer.joinTaskEarn}
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              {t.footer.supportHeading}
            </h3>
            <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <button type="button" onClick={() => onNavigate('about')} className="hover:text-slate-900 dark:hover:text-white">
                  {t.footer.aboutTaskEarn}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('about')} className="hover:text-slate-900 dark:hover:text-white">
                  {t.footer.contactHelpDesk}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('auth', 'owner')} className="hover:text-slate-900 dark:hover:text-white">
                  {t.footer.ownerControlAccess}
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              {t.footer.legalHeading}
            </h3>
            <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <button type="button" onClick={() => onOpenLegal('privacy')} className="hover:text-slate-900 dark:hover:text-white">
                  {t.footer.privacyPolicy}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenLegal('terms')} className="hover:text-slate-900 dark:hover:text-white">
                  {t.footer.termsConditions}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenLegal('refund')} className="hover:text-slate-900 dark:hover:text-white">
                  {t.footer.refundPolicy}
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>© {new Date().getFullYear()} {t.footer.copyright}</span>
          <div className="flex items-center gap-4">
            <a href="/sitemap.xml" className="hover:text-slate-900 dark:hover:text-white">
              {t.footer.sitemap}
            </a>
            <span aria-hidden="true">·</span>
            <a href="/robots.txt" className="hover:text-slate-900 dark:hover:text-white">
              {t.footer.robots}
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
