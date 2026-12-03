import React, { useCallback, useEffect, useState } from 'react';
import { Filter, Search } from 'lucide-react';
import { CardGridSkeleton, EmptyState } from '../components/Skeleton';
import { useLanguage } from '../contexts/LanguageContext';
import { apiRequest } from '../services/api';
import type { CategoryItem, TaskItem } from '../types';
import { formatDate, formatInr } from '../utils/format';

interface BrowseTasksPageProps {
  initialCategory?: string;
  onSelectTask: (taskId: string) => void;
}

export function BrowseTasksPage({ initialCategory = 'All', onSelectTask }: BrowseTasksPageProps) {
  const { t, trCategoryName, trStatus } = useLanguage();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState('');
  const [category, setCategory] = useState(initialCategory);
  const [status, setStatus] = useState('All');
  const [minPay, setMinPay] = useState('');
  const [maxPay, setMaxPay] = useState('');
  const [deadlineBefore, setDeadlineBefore] = useState('');
  const [sort, setSort] = useState('newest');

  useEffect(() => {
    setCategory(initialCategory || 'All');
  }, [initialCategory]);

  useEffect(() => {
    apiRequest<{ categories: CategoryItem[] }>('/api/public/categories').then((r) => setCategories(r.categories));
  }, []);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (category !== 'All') params.set('category', category);
    if (status !== 'All') params.set('status', status);
    if (minPay) params.set('minPay', minPay);
    if (maxPay) params.set('maxPay', maxPay);
    if (deadlineBefore) params.set('deadlineBefore', deadlineBefore);
    params.set('sort', sort);

    try {
      const res = await apiRequest<{ tasks: TaskItem[] }>(`/api/tasks?${params.toString()}`);
      setTasks(res.tasks);
    } finally {
      setLoading(false);
    }
  }, [q, category, status, minPay, maxPay, deadlineBefore, sort]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadTasks();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [loadTasks]);

  const resetFilters = () => {
    setQ('');
    setCategory('All');
    setStatus('All');
    setMinPay('');
    setMaxPay('');
    setDeadlineBefore('');
    setSort('newest');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.marketplace.title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {t.marketplace.subtitle}
          </p>
        </div>
        <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {tasks.length} {t.marketplace.tasksListed}
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t.common.searchPlaceholder}
              className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-2 focus:outline-blue-600"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label={t.common.allCategories}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="All">{t.common.allCategories}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {trCategoryName(c.name)}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              aria-label={t.marketplace.allStatuses}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="All">{t.marketplace.allStatuses}</option>
              <option value="Active">{trStatus('Active')}</option>
              <option value="Published">{trStatus('Published')}</option>
              <option value="Completed">{trStatus('Completed')}</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              aria-label={t.marketplace.sortNewest}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="newest">{t.marketplace.sortNewest}</option>
              <option value="oldest">{t.marketplace.sortOldest}</option>
              <option value="highest">{t.marketplace.sortHighest}</option>
              <option value="lowest">{t.marketplace.sortLowest}</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 items-center">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
            <Filter className="w-3.5 h-3.5" />
            <span>{t.marketplace.additionalFilters}</span>
          </div>
          <input
            type="number"
            min={0}
            value={minPay}
            onChange={(e) => setMinPay(e.target.value)}
            placeholder={t.marketplace.minPayout}
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white tabular-nums"
          />
          <input
            type="number"
            min={0}
            value={maxPay}
            onChange={(e) => setMaxPay(e.target.value)}
            placeholder={t.marketplace.maxPayout}
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white tabular-nums"
          />
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={deadlineBefore}
              onChange={(e) => setDeadlineBefore(e.target.value)}
              aria-label={t.marketplace.deadlineBefore}
              className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={resetFilters}
              className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline whitespace-nowrap"
            >
              {t.marketplace.reset}
            </button>
          </div>
        </div>
      </div>

      {/* Results Grid */}
      {loading ? (
        <CardGridSkeleton count={6} />
      ) : tasks.length === 0 ? (
        <EmptyState
          title={t.marketplace.emptyTitle}
          description={t.marketplace.emptyDesc}
          actionLabel={t.marketplace.clearFilters}
          onAction={resetFilters}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {tasks.map((task) => (
            <div
              key={task.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-400 dark:hover:border-slate-600 transition-colors"
            >
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                  <span className="font-mono">{task.id}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{trCategoryName(task.category)}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{trStatus(task.status)}</span>
                </p>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white leading-snug mb-2">
                  {task.title}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2 mb-3">
                  {task.description}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.marketplace.clientLabel}: {task.client_name} · {task.remaining_slots}/{task.total_slots} {t.sections.slotsLabel} · {t.sections.dueLabel} {formatDate(task.deadline)}
                </p>
              </div>
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.marketplace.rewardLabel}</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {formatInr(task.payment_per_worker)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectTask(task.id)}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-[#0F172A] text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 whitespace-nowrap"
                >
                  {t.marketplace.inspectTask}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
