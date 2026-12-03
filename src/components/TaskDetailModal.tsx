import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, FileCheck2, Star, Users, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { apiRequest, ApiError } from '../services/api';
import type { TaskApplication, TaskItem, TaskSubmission } from '../types';
import { formatDate, formatInr } from '../utils/format';
import { useToast } from './Toast';

interface TaskDetailModalProps {
  taskId: string | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onApplied?: () => void;
}

export function TaskDetailModal({ taskId, onClose, onRequireAuth, onApplied }: TaskDetailModalProps) {
  const { user } = useAuth();
  const { t, trCategoryName, trStatus, trRole, trApiMessage } = useLanguage();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [task, setTask] = useState<TaskItem | null>(null);
  const [application, setApplication] = useState<TaskApplication | null>(null);
  const [submission, setSubmission] = useState<TaskSubmission | null>(null);
  const [coverNote, setCoverNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!taskId) return;
    setLoading(true);
    apiRequest<{ task: TaskItem; myApplication: TaskApplication | null; mySubmission: TaskSubmission | null }>(
      `/api/tasks/${taskId}`
    )
      .then((res) => {
        setTask(res.task);
        setApplication(res.myApplication);
        setSubmission(res.mySubmission);
      })
      .catch((err) => {
        showToast(
          err instanceof ApiError ? trApiMessage(err.message, t.messages.taskLoadError) : t.messages.taskLoadError,
          'error'
        );
        onClose();
      })
      .finally(() => setLoading(false));
  }, [taskId, onClose, showToast, t.messages.taskLoadError, trApiMessage]);

  if (!taskId) return null;

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!task) return;
    setSubmitting(true);
    try {
      const res = await apiRequest<{ application: TaskApplication }>(`/api/tasks/${task.id}/apply`, {
        method: 'POST',
        body: JSON.stringify({ coverNote }),
      });
      setApplication(res.application);
      showToast(t.messages.appSubmitted, 'success');
      onApplied?.();
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.appFailed) : t.messages.appFailed,
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {task
                ? `${task.id} · ${trCategoryName(task.category)} · ${trStatus(task.status)}`
                : t.taskModal.loadingTask}
            </p>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {task?.title || t.taskModal.defaultTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={t.legal.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading || !task ? (
          <div className="py-12 text-center text-sm text-slate-500">{t.taskModal.loadingSpecs}</div>
        ) : (
          <div className="py-5 space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.taskModal.payoutPerWorker}</p>
                <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {formatInr(task.payment_per_worker)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.taskModal.slotsRemaining}</p>
                <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  <Users className="w-4 h-4 inline mr-1 text-slate-400" />
                  {task.remaining_slots}/{task.total_slots}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.taskModal.deadline}</p>
                <p className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white mt-1">
                  <Calendar className="w-3.5 h-3.5 inline mr-1 text-slate-400" />
                  {formatDate(task.deadline)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.taskModal.client}</p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white mt-1 truncate">
                  {task.client_name}
                </p>
                {Number(task.client_rating || 0) > 0 && (
                  <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1">
                    <Star className="w-3 h-3 fill-current" />
                    {Number(task.client_rating).toFixed(1)} ({task.client_rating_count})
                  </p>
                )}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1.5">{t.taskModal.overview}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {task.description}
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1.5">
                {t.taskModal.instructions}
              </h3>
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {task.instructions}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1.5 flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                {t.taskModal.requiredProof}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{task.required_proof}</p>
            </div>

            {/* Application Action Area */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              {!user ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-sm text-slate-600 dark:text-slate-400">{t.taskModal.signInPrompt}</p>
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="px-5 py-2.5 text-sm font-medium rounded-lg bg-[#0F172A] text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 whitespace-nowrap"
                  >
                    {t.taskModal.signInToApply}
                  </button>
                </div>
              ) : user.role !== 'worker' ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {t.taskModal.signedInAsPrefix} <span className="font-semibold capitalize">{trRole(user.role)}</span>.{' '}
                  {t.taskModal.onlyWorkersApply}
                </p>
              ) : application ? (
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {t.taskModal.applicationStatus}: {trStatus(application.status)}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {submission
                          ? `${t.taskModal.proofSubmission}: ${trStatus(submission.status)}`
                          : application.status === 'Accepted'
                          ? t.taskModal.acceptedHint
                          : t.taskModal.waitingReviewHint}
                      </p>
                    </div>
                  </div>
                </div>
              ) : task.remaining_slots <= 0 || !['Active', 'Published'].includes(task.status) ? (
                <p className="text-sm text-amber-700 dark:text-amber-400">{t.taskModal.closedHint}</p>
              ) : (
                <form onSubmit={handleApply} className="space-y-3">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                    {t.taskModal.coverNoteLabel}
                  </label>
                  <textarea
                    rows={2}
                    value={coverNote}
                    onChange={(e) => setCoverNote(e.target.value)}
                    placeholder={t.taskModal.coverNotePlaceholder}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-2 focus:outline-blue-600"
                  />
                  <div className="flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                    >
                      {t.common.cancel}
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-5 py-2 text-sm font-medium rounded-lg bg-[#0F172A] text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50"
                    >
                      {submitting ? t.taskModal.submitting : t.taskModal.applyForTask}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
