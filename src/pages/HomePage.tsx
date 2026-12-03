import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Globe,
  Layers,
  Moon,
  ShieldCheck,
  Sun,
  Wallet,
} from 'lucide-react';
import type { AppRoute } from '../components/Navbar';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { apiRequest } from '../services/api';
import type { AnnouncementItem, CategoryItem, FaqItem, PlatformSettings, TaskItem } from '../types';
import { formatDate, formatInr } from '../utils/format';

interface HomePageProps {
  onNavigate: (route: AppRoute, authMode?: 'login' | 'register' | 'owner') => void;
  onSelectCategory: (category: string) => void;
  onSelectTask: (taskId: string) => void;
}

interface PublicStats {
  totalUsers: number;
  totalWorkers: number;
  totalClients: number;
  activeTasks: number;
  completedTasks: number;
  totalPaidOut: number;
}

export function HomePage({ onNavigate, onSelectCategory, onSelectTask }: HomePageProps) {
  const { t, language, toggleLanguage, trCategoryName, trCategoryDesc, trFaq } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [featuredTasks, setFeaturedTasks] = useState<TaskItem[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [openFaqId, setOpenFaqId] = useState<string | null>('FAQ-01');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiRequest<{ stats: PublicStats; settings: PlatformSettings }>('/api/public/stats'),
      apiRequest<{ categories: CategoryItem[] }>('/api/public/categories'),
      apiRequest<{ tasks: TaskItem[] }>('/api/tasks?sort=newest'),
      apiRequest<{ faqs: FaqItem[] }>('/api/public/faqs'),
      apiRequest<{ announcements: AnnouncementItem[] }>('/api/public/announcements'),
    ])
      .then(([sRes, cRes, tRes, fRes, aRes]) => {
        setStats(sRes.stats);
        setSettings(sRes.settings);
        setCategories(cRes.categories);
        setFeaturedTasks(tRes.tasks.slice(0, 6));
        setFaqs(fRes.faqs);
        setAnnouncements(aRes.announcements);
      })
      .finally(() => setLoading(false));
  }, []);

  const bannerText = settings?.announcement_banner || announcements[0]?.content || '';

  return (
    <div className="bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Utility Bar below Header (keeps Top Bar strictly 3-zone) */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
          <p className="truncate max-w-2xl">
            {bannerText || `${t.tagline} · ${t.hero.bannerSuffix} ${settings?.commission_rate ?? 10}%`}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? t.common.lightMode : t.common.darkMode}</span>
            </button>
            <button
              type="button"
              onClick={toggleLanguage}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{language === 'en' ? 'বাংলা' : 'English'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-sm font-medium text-blue-800 dark:text-blue-400">
              {t.tagline}
            </p>
            <h1
              className="font-display font-bold tracking-tight text-slate-900 dark:text-white leading-[1.12] max-w-2xl"
              style={{ fontSize: 'clamp(2.1rem, 4vw, 3.35rem)', textWrap: 'balance' }}
            >
              {t.hero.title}
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              {t.hero.subtitle}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('auth', 'register')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-lg bg-[#0F172A] text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 transition-colors whitespace-nowrap"
              >
                {t.hero.joinWorker}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('auth', 'register')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                {t.hero.hireWorkers}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="px-4 py-3 text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline underline-offset-4 whitespace-nowrap"
              >
                {t.hero.browseOpen}
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900">
              <img
                src="/src/assets/images/hero_taskearn_workspace_1796283871763.jpg"
                alt={t.hero.heroImgAlt}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-Width Real Database Statistics Row */}
        <div className="mt-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
            <div className="pt-2 sm:pt-0 sm:pl-4 first:pl-0">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.stats.totalUsers}</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {loading ? '—' : stats?.totalUsers ?? 0}
              </p>
            </div>
            <div className="pt-2 sm:pt-0 sm:pl-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.stats.totalWorkers}</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {loading ? '—' : stats?.totalWorkers ?? 0}
              </p>
            </div>
            <div className="pt-2 sm:pt-0 sm:pl-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.stats.totalClients}</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {loading ? '—' : stats?.totalClients ?? 0}
              </p>
            </div>
            <div className="pt-2 sm:pt-0 sm:pl-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.stats.activeTasks}</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {loading ? '—' : stats?.activeTasks ?? 0}
              </p>
            </div>
            <div className="pt-2 sm:pt-0 sm:pl-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.stats.completedTasks}</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {loading ? '—' : stats?.completedTasks ?? 0}
              </p>
            </div>
            <div className="pt-2 sm:pt-0 sm:pl-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.stats.totalPaidOut}</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {loading ? '—' : formatInr(stats?.totalPaidOut ?? 0)}
              </p>
            </div>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
            {t.stats.liveDatabaseNotice}
          </p>
        </div>
      </section>

      {/* Popular Categories */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 border-t border-slate-200 dark:border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t.sections.categoriesTitle}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t.sections.categoriesSub}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('tasks')}
            className="text-sm font-medium text-blue-800 dark:text-blue-400 hover:underline whitespace-nowrap"
          >
            {t.sections.viewAllTasks}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.name)}
              className="text-left p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600 transition-colors"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{trCategoryName(cat.name)}</h3>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {cat.active_task_count ?? 0} {t.sections.openCount}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                {trCategoryDesc(cat.name, cat.description)}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Featured Open Tasks from Database */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 border-t border-slate-200 dark:border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t.sections.featuredTitle}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t.sections.featuredSub}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('tasks')}
            className="text-sm font-medium text-blue-800 dark:text-blue-400 hover:underline whitespace-nowrap"
          >
            {t.sections.openMarketplace}
          </button>
        </div>

        {featuredTasks.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {t.sections.noPublishedTitle}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                {t.sections.noPublishedDesc}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('auth', 'register')}
              className="px-4 py-2.5 text-sm font-medium rounded-lg bg-[#0F172A] text-white dark:bg-blue-600 whitespace-nowrap"
            >
              {t.sections.publishFirstTask}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {featuredTasks.map((task) => (
              <div
                key={task.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                    <span>{trCategoryName(task.category)}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono tabular-nums">{task.remaining_slots}/{task.total_slots} {t.sections.slotsLabel}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{t.sections.dueLabel} {formatDate(task.deadline)}</span>
                  </p>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white leading-snug mb-2">
                    {task.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2">{task.description}</p>
                </div>
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t.sections.perWorkerLabel}</p>
                    <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatInr(task.payment_per_worker)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectTask(task.id)}
                    className="px-4 py-2 text-sm font-medium rounded-lg bg-[#0F172A] text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                  >
                    {t.sections.viewAndApply}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* How It Works & Role Benefits */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 border-t border-slate-200 dark:border-slate-800">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mb-8">
          {t.sections.howItWorksTitle}
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Worker Flow */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="aspect-[16/9] bg-slate-100 dark:bg-slate-800">
              <img
                src="/src/assets/images/showcase_worker_craft_1796283873507.jpg"
                alt={t.sections.workerImgAlt}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 space-y-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t.sections.workerBenefitsTitle}</h3>
              <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
                  <span>{t.sections.workerSteps[0]}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
                  <span>{t.sections.workerSteps[1]}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
                  <span>{t.sections.workerSteps[2]} ₹{settings?.min_withdrawal ?? 500}).</span>
                </li>
              </ul>
            </div>
          </div>

          {/* Client Flow */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="aspect-[16/9] bg-slate-100 dark:bg-slate-800">
              <img
                src="/src/assets/images/showcase_client_brief_1796283873110.jpg"
                alt={t.sections.clientImgAlt}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 space-y-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t.sections.clientBenefitsTitle}</h3>
              <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
                  <span>{t.sections.clientSteps[0]}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
                  <span>{t.sections.clientSteps[1]}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
                  <span>{t.sections.clientSteps[2]}</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Why Choose TaskEarn & Transparent Commission Model */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 border-t border-slate-200 dark:border-slate-800">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t.sections.whyChooseTitle}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                <ShieldCheck className="w-5 h-5 text-blue-700 dark:text-blue-400 mb-3" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">{t.sections.whyAtomicTitle}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t.sections.whyAtomicDesc}
                </p>
              </div>
              <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                <Layers className="w-5 h-5 text-blue-700 dark:text-blue-400 mb-3" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">{t.sections.whyDuplicateTitle}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t.sections.whyDuplicateDesc}
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center gap-2 mb-3">
              <Wallet className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {t.sections.commissionCardTitle}
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              {t.sections.commissionCardSub} {settings?.commission_rate ?? 10}% {t.sections.commissionCardSub2}
            </p>
            <div className="space-y-2.5 text-sm border-t border-slate-100 dark:border-slate-800 pt-3">
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">{t.sections.clientTaskPayout}</span>
                <span className="font-mono tabular-nums font-semibold">₹1,000.00</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">{t.sections.platformCommissionLabel} ({settings?.commission_rate ?? 10}%)</span>
                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  -₹{((1000 * (settings?.commission_rate ?? 10)) / 100).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800 font-bold text-slate-900 dark:text-white">
                <span>{t.sections.netWorkerEarning}</span>
                <span className="font-mono tabular-nums">
                  ₹{(1000 - (1000 * (settings?.commission_rate ?? 10)) / 100).toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 border-t border-slate-200 dark:border-slate-800">
        <div className="mb-8">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.sections.testimonialsTitle}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {t.sections.testimonialsSub}
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {t.sections.testimonials.map((item, idx) => {
            const imgs = [
              '/src/assets/images/avatar_worker_priya_1796283872037.jpg',
              '/src/assets/images/avatar_client_arjun_1796283873819.jpg',
              '/src/assets/images/avatar_worker_rahul_1796283874700.jpg',
            ];
            return (
              <div
                key={item.name}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-4"
              >
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">“{item.quote}”</p>
                <div className="flex items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <img
                    src={imgs[idx]}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover bg-slate-200 dark:bg-slate-800 shrink-0"
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{item.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {item.role} · {item.org}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* FAQ Section */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-12 border-t border-slate-200 dark:border-slate-800">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mb-6 text-center">
          {t.sections.faqTitle}
        </h2>
        <div className="space-y-3">
          {faqs.map((faq) => {
            const isOpen = openFaqId === faq.id;
            const localizedFaq = trFaq(faq.id, faq.question, faq.answer);
            return (
              <div
                key={faq.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left text-sm font-semibold text-slate-900 dark:text-white"
                >
                  <span>{localizedFaq.question}</span>
                  <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-100 dark:border-slate-800 pt-3">
                    {localizedFaq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Final Call to Action */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-[#0F172A] dark:bg-slate-900 border border-slate-800 rounded-2xl p-8 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 text-white">
          <div className="space-y-2 max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight">{t.sections.ctaTitle}</h2>
            <p className="text-sm text-slate-300">{t.sections.ctaSub}</p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('auth', 'register')}
              className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-white text-slate-900 hover:bg-slate-100 whitespace-nowrap"
            >
              {t.sections.createFreeAccount}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="px-5 py-2.5 text-sm font-semibold rounded-lg border border-slate-600 text-white hover:bg-slate-800 whitespace-nowrap"
            >
              {t.sections.exploreTasks}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
