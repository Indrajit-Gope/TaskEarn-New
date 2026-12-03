import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  Bell,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  LayoutDashboard,
  LifeBuoy,
  Paperclip,
  ReceiptText,
  Settings,
  Star,
  Users,
  Wallet,
} from 'lucide-react';
import {
  NotificationsPanel,
  ProfileSettingsPanel,
  ReferralsPanel,
  SupportTicketsPanel,
} from '../../components/SharedDashboardModules';
import { EmptyState, TableSkeleton } from '../../components/Skeleton';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { DashboardLayout, type DashboardNavItem } from '../../layouts/DashboardLayout';
import { BrowseTasksPage } from '../../pages/BrowseTasksPage';
import { apiRequest, ApiError, uploadFileToServer } from '../../services/api';
import type {
  PlatformSettings,
  TaskApplication,
  TransactionRecord,
  WalletRecord,
  WithdrawalRecord,
} from '../../types';
import { formatDate, formatDateTime, formatInr } from '../../utils/format';

interface WorkerDashboardProps {
  onGoHome: () => void;
  onSelectTask: (taskId: string) => void;
  refreshSignal: number;
}

export function WorkerDashboard({ onGoHome, onSelectTask, refreshSignal }: WorkerDashboardProps) {
  const { t, trCategoryName, trStatus, trApiMessage } = useLanguage();
  const { unreadCount, refreshNotifications } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [wallet, setWallet] = useState<WalletRecord | null>(null);
  const [stats, setStats] = useState({
    availableTasksCount: 0,
    completedCount: 0,
    pendingCount: 0,
    rejectedCount: 0,
  });
  const [applications, setApplications] = useState<TaskApplication[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRecord[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);

  // Proof submission state
  const [submittingForApp, setSubmittingForApp] = useState<TaskApplication | null>(null);
  const [proofText, setProofText] = useState('');
  const [proofAttachments, setProofAttachments] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  // Withdrawal form state
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [payoutMethod, setPayoutMethod] = useState<'UPI' | 'Bank Transfer'>('UPI');
  const [upiId, setUpiId] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');

  // Client review form
  const [reviewingApp, setReviewingApp] = useState<TaskApplication | null>(null);
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [overviewRes, walletRes, withdrawRes] = await Promise.all([
        apiRequest<{
          wallet: WalletRecord;
          stats: typeof stats;
          applications: TaskApplication[];
        }>('/api/worker/overview'),
        apiRequest<{
          wallet: WalletRecord;
          settings: PlatformSettings;
          transactions: TransactionRecord[];
        }>('/api/wallet'),
        apiRequest<{ withdrawals: WithdrawalRecord[] }>('/api/withdrawals'),
      ]);
      setWallet(overviewRes.wallet || walletRes.wallet);
      setStats(overviewRes.stats);
      setApplications(overviewRes.applications);
      setTransactions(walletRes.transactions);
      setSettings(walletRes.settings);
      setWithdrawals(withdrawRes.withdrawals);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshSignal]);

  const handleUploadProofFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await uploadFileToServer(file);
      setProofAttachments((prev) => [...prev, res.url]);
      showToast(`${t.messages.uploadedPrefix} ${res.originalName}`, 'success');
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.uploadFailed) : t.messages.uploadFailed,
        'error'
      );
    }
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submittingForApp) return;
    setBusy(true);
    try {
      await apiRequest(`/api/tasks/${submittingForApp.task_id}/submit`, {
        method: 'POST',
        body: JSON.stringify({ proofText, attachments: proofAttachments }),
      });
      setSubmittingForApp(null);
      setProofText('');
      setProofAttachments([]);
      showToast(t.messages.proofSubmitted, 'success');
      await loadData();
      await refreshNotifications();
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.proofFailed) : t.messages.proofFailed,
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRequestWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/withdrawals', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(withdrawAmount),
          payoutMethod,
          upiId,
          accountHolder,
          bankName,
          accountNumber,
          ifscCode,
        }),
      });
      setWithdrawAmount('');
      showToast(t.messages.withdrawalSubmitted, 'success');
      await loadData();
      await refreshNotifications();
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.withdrawalFailed) : t.messages.withdrawalFailed,
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingApp || !reviewingApp.client_id) return;
    setBusy(true);
    try {
      await apiRequest('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          taskId: reviewingApp.task_id,
          revieweeId: reviewingApp.client_id,
          rating,
          comment: reviewComment,
        }),
      });
      setReviewingApp(null);
      setReviewComment('');
      showToast(t.messages.reviewPublished, 'success');
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.reviewFailed) : t.messages.reviewFailed,
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const navItems: DashboardNavItem[] = [
    { id: 'overview', label: t.dashboard.overview, icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'marketplace', label: t.dashboard.marketplace, icon: <Briefcase className="w-4 h-4" /> },
    {
      id: 'applications',
      label: t.dashboard.myApplications,
      icon: <ClipboardList className="w-4 h-4" />,
      badge: applications.filter((a) => a.status === 'Accepted' && !a.submission_id).length,
    },
    { id: 'wallet', label: t.dashboard.wallet, icon: <Wallet className="w-4 h-4" /> },
    { id: 'transactions', label: t.dashboard.transactions, icon: <ReceiptText className="w-4 h-4" /> },
    { id: 'referrals', label: t.dashboard.referrals, icon: <Users className="w-4 h-4" /> },
    { id: 'notifications', label: t.dashboard.notifications, icon: <Bell className="w-4 h-4" />, badge: unreadCount },
    { id: 'support', label: t.dashboard.support, icon: <LifeBuoy className="w-4 h-4" /> },
    { id: 'profile', label: t.dashboard.profile, icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <DashboardLayout
      title={t.dashboard.workerTitle}
      items={navItems}
      activeTab={tab}
      onSelectTab={setTab}
      onGoHome={onGoHome}
    >
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.workerDash.overviewTitle}</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t.workerDash.overviewSub}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTab('marketplace')}
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
            >
              {t.workerDash.browseOpenBtn}
            </button>
          </div>

          {loading ? (
            <TableSkeleton rows={4} />
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.workerDash.totalEarnings}</p>
                  <p className="text-2xl font-bold font-mono tabular-nums mt-1">
                    {formatInr(wallet?.total_earnings)}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.workerDash.availableBalance}</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                    {formatInr(wallet?.available_balance)}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.workerDash.pendingWithdrawals}</p>
                  <p className="text-2xl font-bold font-mono tabular-nums mt-1">
                    {formatInr(wallet?.pending_balance)}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.workerDash.availableTasks}</p>
                  <p className="text-2xl font-bold font-mono tabular-nums mt-1">{stats.availableTasksCount}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.workerDash.completedTasks}</p>
                  <p className="text-xl font-bold font-mono tabular-nums mt-1">{stats.completedCount}</p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.workerDash.pendingReview}</p>
                  <p className="text-xl font-bold font-mono tabular-nums mt-1">{stats.pendingCount}</p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.workerDash.rejectedSubmissions}</p>
                  <p className="text-xl font-bold font-mono tabular-nums mt-1">{stats.rejectedCount}</p>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'marketplace' && (
        <div className="-mx-4 sm:-mx-6 lg:-mx-8 -my-6">
          <BrowseTasksPage onSelectTask={onSelectTask} />
        </div>
      )}

      {tab === 'applications' && (
        <div className="space-y-6">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">{t.workerDash.appsTitle}</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {t.workerDash.appsSub}
            </p>
          </div>

          {applications.length === 0 ? (
            <EmptyState
              title={t.workerDash.appsEmptyTitle}
              description={t.workerDash.appsEmptyDesc}
              actionLabel={t.workerDash.browseMarketplaceBtn}
              onAction={() => setTab('marketplace')}
            />
          ) : (
            <div className="space-y-4">
              {applications.map((app) => (
                <div
                  key={app.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {app.task_id} · {trCategoryName(app.category || '')} · {t.marketplace.clientLabel}: {app.client_name} · {t.sections.dueLabel} {formatDate(app.deadline)}
                      </p>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                        {app.task_title}
                      </h3>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-bold font-mono tabular-nums">
                        {formatInr(app.payment_per_worker)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {t.taskModal.applicationStatus}: <span className="font-semibold text-slate-800 dark:text-slate-200">{trStatus(app.status)}</span>
                      </p>
                    </div>
                  </div>

                  {app.status === 'Accepted' && !app.submission_id && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {t.workerDash.requiredProofLabel} {app.required_proof}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSubmittingForApp(app);
                          setProofText('');
                          setProofAttachments([]);
                        }}
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
                      >
                        {t.workerDash.submitWorkProofBtn}
                      </button>
                    </div>
                  )}

                  {app.submission_id && (
                    <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                          {t.workerDash.submissionLabel} {app.submission_id} · {t.workerDash.colStatus}: {trStatus(app.submission_status || '')}
                        </p>
                        {app.reviewer_note && (
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                            {t.workerDash.reviewerNoteLabel} {app.reviewer_note}
                          </p>
                        )}
                      </div>
                      {app.submission_status === 'Approved' && (
                        <button
                          type="button"
                          onClick={() => setReviewingApp(app)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800"
                        >
                          <Star className="w-3.5 h-3.5 text-amber-500" />
                          {t.workerDash.rateClientBtn}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Proof Submission Modal */}
          {submittingForApp && (
            <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
              <form
                onSubmit={handleSubmitProof}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 space-y-4"
              >
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {t.workerDash.submitProofTitle} — {submittingForApp.task_title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.workerDash.requiredPrefix} {submittingForApp.required_proof}
                </p>
                <textarea
                  rows={4}
                  required
                  value={proofText}
                  onChange={(e) => setProofText(e.target.value)}
                  placeholder={t.workerDash.proofPlaceholder}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <div className="space-y-2">
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                    <Paperclip className="w-4 h-4" />
                    <span>{t.workerDash.uploadAttachmentBtn}</span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.pdf,.txt"
                      className="hidden"
                      onChange={handleUploadProofFile}
                    />
                  </label>
                  {proofAttachments.length > 0 && (
                    <p className="text-xs text-emerald-700 dark:text-emerald-400">
                      {proofAttachments.length} {t.workerDash.attachmentsUploadedSuffix}
                    </p>
                  )}
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSubmittingForApp(null)}
                    className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
                  >
                    {busy ? t.taskModal.submitting : t.common.submitWork}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Review Client Modal */}
          {reviewingApp && (
            <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
              <form
                onSubmit={handleLeaveReview}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4"
              >
                <h3 className="text-lg font-bold">{t.workerDash.rateClientTitle} — {reviewingApp.client_name}</h3>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.workerDash.ratingLabel}</label>
                  <select
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} {n > 1 ? t.workerDash.starPlural : t.workerDash.starSingular}
                      </option>
                    ))}
                  </select>
                </div>
                <textarea
                  rows={3}
                  required
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder={t.workerDash.reviewPlaceholder}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReviewingApp(null)}
                    className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
                  >
                    {t.workerDash.submitReviewBtn}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {tab === 'wallet' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-500">{t.workerDash.availableBalance}</p>
              <p className="text-2xl font-bold font-mono tabular-nums mt-1">{formatInr(wallet?.available_balance)}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-500">{t.workerDash.pendingWithdrawals}</p>
              <p className="text-2xl font-bold font-mono tabular-nums mt-1">{formatInr(wallet?.pending_balance)}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-500">{t.workerDash.totalLifetimeEarnings}</p>
              <p className="text-2xl font-bold font-mono tabular-nums mt-1">{formatInr(wallet?.total_earnings)}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-500">{t.workerDash.totalWithdrawn}</p>
              <p className="text-2xl font-bold font-mono tabular-nums mt-1">{formatInr(wallet?.withdrawn_amount)}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleRequestWithdrawal}
              className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 h-fit"
            >
              <div className="flex items-center gap-2">
                <ArrowDownToLine className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <h3 className="text-base font-bold">{t.workerDash.requestWithdrawalTitle}</h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.workerDash.minWithdrawalNotice} {formatInr(settings?.min_withdrawal ?? 500)}.
              </p>

              <div>
                <label className="block text-xs font-semibold mb-1">{t.workerDash.amountLabel}</label>
                <input
                  type="number"
                  required
                  min={settings?.min_withdrawal ?? 500}
                  step="0.01"
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">{t.workerDash.payoutMethodLabel}</label>
                <select
                  value={payoutMethod}
                  onChange={(e) => setPayoutMethod(e.target.value === 'Bank Transfer' ? 'Bank Transfer' : 'UPI')}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="UPI">{t.workerDash.upiOption}</option>
                  <option value="Bank Transfer">{t.workerDash.bankOption}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">{t.workerDash.accountHolderLabel}</label>
                <input
                  type="text"
                  required
                  value={accountHolder}
                  onChange={(e) => setAccountHolder(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              {payoutMethod === 'UPI' ? (
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.workerDash.upiIdLabel}</label>
                  <input
                    type="text"
                    required
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder={t.workerDash.upiPlaceholder}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <input
                    type="text"
                    required
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder={t.workerDash.bankNamePlaceholder}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <input
                    type="text"
                    required
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder={t.workerDash.accountNumberPlaceholder}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                  />
                  <input
                    type="text"
                    required
                    value={ifscCode}
                    onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                    placeholder={t.workerDash.ifscPlaceholder}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
              >
                {busy ? t.workerDash.processing : t.workerDash.submitWithdrawalBtn}
              </button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              <h3 className="text-base font-bold">{t.workerDash.withdrawalHistoryTitle}</h3>
              {withdrawals.length === 0 ? (
                <EmptyState
                  title={t.workerDash.withdrawalEmptyTitle}
                  description={t.workerDash.withdrawalEmptyDesc}
                />
              ) : (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                      <tr>
                        <th className="text-left px-4 py-3 font-semibold">{t.workerDash.colIdDest}</th>
                        <th className="text-left px-4 py-3 font-semibold">{t.workerDash.colStatus}</th>
                        <th className="text-right px-4 py-3 font-semibold">{t.workerDash.colAmount}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {withdrawals.map((w) => (
                        <tr key={w.id}>
                          <td className="px-4 py-3">
                            <p className="font-mono text-xs font-semibold">{w.id}</p>
                            <p className="text-xs text-slate-500">
                              {w.payout_method === 'UPI' ? t.workerDash.upiOption : t.workerDash.bankOption} · {w.payout_details_masked}
                            </p>
                            {w.payment_reference && (
                              <p className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                                {t.workerDash.refPrefix} {w.payment_reference}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold">{trStatus(w.status)}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums font-bold">
                            {formatInr(w.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'transactions' && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold">{t.workerDash.txHistoryTitle}</h2>
          {transactions.length === 0 ? (
            <EmptyState
              title={t.workerDash.txEmptyTitle}
              description={t.workerDash.txEmptyDesc}
            />
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold">{t.workerDash.colDateRef}</th>
                    <th className="text-left px-4 py-3 font-semibold">{t.workerDash.colDesc}</th>
                    <th className="text-right px-4 py-3 font-semibold">{t.workerDash.colAmount}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-4 py-3 text-xs font-mono text-slate-500">
                        <div>{formatDateTime(tx.created_at)}</div>
                        <div>{tx.id}</div>
                      </td>
                      <td className="px-4 py-3 text-sm">{tx.description}</td>
                      <td
                        className={`px-4 py-3 text-right font-mono tabular-nums font-semibold ${
                          tx.direction === 'credit'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {tx.direction === 'credit' ? '+' : '-'}
                        {formatInr(tx.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'referrals' && <ReferralsPanel />}
      {tab === 'notifications' && <NotificationsPanel />}
      {tab === 'support' && <SupportTicketsPanel />}
      {tab === 'profile' && <ProfileSettingsPanel />}
    </DashboardLayout>
  );
}
