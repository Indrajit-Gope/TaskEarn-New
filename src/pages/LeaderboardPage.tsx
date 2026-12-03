import React, { useEffect, useState } from 'react';
import { Award, Star } from 'lucide-react';
import { EmptyState, TableSkeleton } from '../components/Skeleton';
import { useLanguage } from '../contexts/LanguageContext';
import { apiRequest } from '../services/api';
import type { ReviewRecord } from '../types';
import { formatDate, formatInr } from '../utils/format';

interface TopWorker {
  id: string;
  full_name: string;
  bio: string;
  rating_avg: number;
  rating_count: number;
  completed_tasks_count: number;
  verified_earnings: number;
}

export function LeaderboardPage() {
  const { t, trRole } = useLanguage();
  const [workers, setWorkers] = useState<TopWorker[]>([]);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ topWorkers: TopWorker[]; recentReviews: ReviewRecord[] }>('/api/public/leaderboard')
      .then((res) => {
        setWorkers(res.topWorkers);
        setReviews(res.recentReviews);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t.leaderboard.title}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          {t.leaderboard.subtitle}
        </p>
      </div>

      {loading ? (
        <TableSkeleton rows={6} />
      ) : workers.length === 0 ? (
        <EmptyState
          title={t.leaderboard.emptyTitle}
          description={t.leaderboard.emptyDesc}
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="text-left px-5 py-3.5 font-semibold">{t.leaderboard.colRank}</th>
                  <th className="text-left px-5 py-3.5 font-semibold">{t.leaderboard.colWorker}</th>
                  <th className="text-right px-5 py-3.5 font-semibold">{t.leaderboard.colCompleted}</th>
                  <th className="text-right px-5 py-3.5 font-semibold">{t.leaderboard.colEarnings}</th>
                  <th className="text-right px-5 py-3.5 font-semibold">{t.leaderboard.colRating}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {workers.map((w, idx) => (
                  <tr key={w.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3.5 font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                      #{idx + 1}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <Award className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">{w.full_name}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">{w.id}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums">
                      {w.completed_tasks_count}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums font-semibold">
                      {formatInr(w.verified_earnings)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums">
                      {w.rating_count > 0 ? (
                        <span className="inline-flex items-center gap-1">
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-current" />
                          {Number(w.rating_avg).toFixed(1)} ({w.rating_count})
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Verified Task Reviews */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">{t.leaderboard.recentReviewsTitle}</h2>
        {reviews.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t.leaderboard.noReviews}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2"
              >
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>{rev.task_title}</span>
                  <span className="font-mono">{formatDate(rev.created_at)}</span>
                </div>
                <div className="flex items-center gap-1 text-amber-500">
                  {Array.from({ length: rev.rating }).map((_, i) => (
                    <Star key={i} className="w-3.5 h-3.5 fill-current" />
                  ))}
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300">{rev.comment}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.leaderboard.reviewByPrefix} {rev.reviewer_name} ({trRole(rev.reviewer_role)}) {t.leaderboard.reviewForPrefix} {rev.reviewee_name}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
