import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ClipboardCheck,
  FolderKanban,
  LayoutDashboard,
  LifeBuoy,
  PlusCircle,
  Settings,
  Star,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  NotificationsPanel,
  ProfileSettingsPanel,
  SupportTicketsPanel,
} from '../../components/SharedDashboardModules';
import { EmptyState, TableSkeleton } from '../../components/Skeleton';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { DashboardLayout, type DashboardNavItem } from '../../layouts/DashboardLayout';
import { apiRequest, ApiError } from '../../services/api';
import type {
  CategoryItem,
  PlatformSettings,
  TaskApplication,
  TaskItem,
  TaskSubmission,
  TransactionRecord,
  WalletRecord,
} from '../../types';
import { formatDate, formatDateTime, formatInr, parseStringArray } from '../../utils/format';

export function ClientDashboard({ onGoHome }: { onGoHome: () => void }) {
  const { t, trCategoryName, trStatus, trApiMessage } = useLanguage();
  const { unreadCount, refreshNotifications } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [wallet, setWallet] = useState<WalletRecord | null>(null);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [applications, setApplications] = useState<TaskApplication[]>([]);
  const [submissions, setSubmissions] = useState<TaskSubmission[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);

  // Create / Edit Task Form
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Website Testing');
  const [instructions, setInstructions] = useState('');
  const [requiredProof, setRequiredProof] = useState('');
  const [paymentPerWorker, setPaymentPerWorker] = useState('250');
  const [totalSlots, setTotalSlots] = useState('5');
  const [deadline, setDeadline] = useState(() => {
    const d = new Date(Date.now() + 7 * 86400_000);
    return d.toISOString().slice(0, 10);
  });
  const [busy, setBusy] = useState(false);

  // Demo wallet top-up
  const [demoAmount, setDemoAmount] = useState('2000');

  // Review note / modal
  const [reviewSub, setReviewSub] = useState<TaskSubmission | null>(null);
  const [reviewerNote, setReviewerNote] = useState('');

  // Worker rating modal
  const [ratingSub, setRatingSub] = useState<TaskSubmission | null>(null);
  const [workerRating, setWorkerRating] = useState(5);
  const [workerReviewComment, setWorkerReviewComment] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [overviewRes, walletRes, catRes] = await Promise.all([
        apiRequest<{
          wallet: WalletRecord;
          tasks: TaskItem[];
          applications: TaskApplication[];
          submissions: TaskSubmission[];
        }>('/api/client/overview'),
        apiRequest<{
          wallet: WalletRecord;
          settings: PlatformSettings;
          transactions: TransactionRecord[];
        }>('/api/wallet'),
        apiRequest<{ categories: CategoryItem[] }>('/api/public/categories'),
      ]);
      setWallet(overviewRes.wallet || walletRes.wallet);
      setTasks(overviewRes.tasks);
      setApplications(overviewRes.applications);
      setSubmissions(overviewRes.submissions);
      setSettings(walletRes.settings);
      setTransactions(walletRes.transactions);
      setCategories(catRes.categories);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const resetTaskForm = () => {
    setEditingTaskId(null);
    setTitle('');
    setDescription('');
    setInstructions('');
    setRequiredProof('');
    setPaymentPerWorker('250');
    setTotalSlots('5');
  };

  const handleSaveTask = async (publishNow: boolean) => {
    setBusy(true);
    try {
      if (editingTaskId) {
        await apiRequest(`/api/tasks/${editingTaskId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            action: 'edit',
            title,
            description,
            instructions,
            requiredProof,
            deadline,
          }),
        });
        showToast(t.messages.taskUpdated, 'success');
      } else {
        await apiRequest('/api/tasks', {
          method: 'POST',
          body: JSON.stringify({
            title,
            description,
            category,
            instructions,
            requiredProof,
            paymentPerWorker: Number(paymentPerWorker),
            totalSlots: Number(totalSlots),
            deadline,
            publishNow,
          }),
        });
        showToast(publishNow ? t.messages.taskPublished : t.messages.taskDraftSaved, 'success');
      }
      resetTaskForm();
      setTab('tasks');
      await loadData();
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.taskSaveFailed) : t.messages.taskSaveFailed,
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleTaskAction = async (taskId: string, action: 'publish' | 'pause' | 'resume' | 'cancel') => {
    try {
      await apiRequest(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      showToast(t.messages.taskActionDone, 'success');
      await loadData();
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.actionFailed) : t.messages.actionFailed,
        'error'
      );
    }
  };

  const handleApplicationDecision = async (appId: string, status: 'Accepted' | 'Rejected') => {
    try {
      await apiRequest(`/api/applications/${appId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast(`${t.messages.appUpdated} (${trStatus(status)})`, 'success');
      await loadData();
      await refreshNotifications();
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.appUpdateFailed) : t.messages.appUpdateFailed,
        'error'
      );
    }
  };

  const handleReviewSubmission = async (status: 'Approved' | 'Rejected') => {
    if (!reviewSub) return;
    setBusy(true);
    try {
      await apiRequest(`/api/submissions/${reviewSub.id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ status, reviewerNote }),
      });
      setReviewSub(null);
      setReviewerNote('');
      showToast(
        status === 'Approved' ? t.messages.workApprovedToast : t.messages.workRejectedToast,
        'success'
      );
      await loadData();
      await refreshNotifications();
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.reviewActionFailed) : t.messages.reviewActionFailed,
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDemoTopup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/wallet/demo-topup', {
        method: 'POST',
        body: JSON.stringify({ amount: Number(demoAmount) }),
      });
      showToast(trApiMessage(res.message, res.message), 'success');
      await loadData();
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.demoTopupFailed) : t.messages.demoTopupFailed,
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRealGatewayTest = async () => {
    try {
      await apiRequest('/api/payments/initiate', {
        method: 'POST',
        body: JSON.stringify({ amount: 1000, provider: 'razorpay' }),
      });
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? trApiMessage(err.message, t.messages.realGatewayDisabled)
          : t.messages.realGatewayDisabled,
        'error'
      );
    }
  };

  const handleRateWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ratingSub) return;
    setBusy(true);
    try {
      await apiRequest('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          taskId: ratingSub.task_id,
          revieweeId: ratingSub.worker_id,
          rating: workerRating,
          comment: workerReviewComment,
        }),
      });
      setRatingSub(null);
      setWorkerReviewComment('');
      showToast(t.messages.workerReviewPublished, 'success');
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.reviewFailed) : t.messages.reviewFailed,
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const pendingApps = applications.filter((a) => a.status === 'Pending').length;
  const pendingReviews = submissions.filter((s) => s.status === 'Submitted').length;
  const estimatedBudget = (Number(paymentPerWorker) || 0) * (Number(totalSlots) || 0);

  const navItems: DashboardNavItem[] = [
    { id: 'overview', label: t.dashboard.overview, icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'create', label: t.dashboard.createTask, icon: <PlusCircle className="w-4 h-4" /> },
    { id: 'tasks', label: t.dashboard.myTasks, icon: <FolderKanban className="w-4 h-4" /> },
    { id: 'applicants', label: t.dashboard.applicants, icon: <Users className="w-4 h-4" />, badge: pendingApps },
    { id: 'reviews', label: t.dashboard.reviewWork, icon: <ClipboardCheck className="w-4 h-4" />, badge: pendingReviews },
    { id: 'wallet', label: t.dashboard.clientWallet, icon: <Wallet className="w-4 h-4" /> },
    { id: 'notifications', label: t.dashboard.notifications, icon: <Bell className="w-4 h-4" />, badge: unreadCount },
    { id: 'support', label: t.dashboard.support, icon: <LifeBuoy className="w-4 h-4" /> },
    { id: 'profile', label: t.dashboard.profile, icon: <Settings className="w-4 h-4" /> },
  ];

  const totalFinancialBase = Math.max(
    1,
    (wallet?.available_balance || 0) + (wallet?.reserved_budget || 0) + (wallet?.total_spending || 0)
  );

  return (
    <DashboardLayout
      title={t.dashboard.clientTitle}
      items={navItems}
      activeTab={tab}
      onSelectTab={setTab}
      onGoHome={onGoHome}
    >
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.clientDash.overviewTitle}</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t.clientDash.overviewSub}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTab('wallet')}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700"
              >
                {t.clientDash.addFundsBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  resetTaskForm();
                  setTab('create');
                }}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
              >
                {t.clientDash.createNewTaskBtn}
              </button>
            </div>
          </div>

          {loading ? (
            <TableSkeleton rows={4} />
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500">{t.clientDash.availableBalance}</p>
                  <p className="text-2xl font-bold font-mono tabular-nums mt-1">
                    {formatInr(wallet?.available_balance)}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500">{t.clientDash.reservedBudget}</p>
                  <p className="text-2xl font-bold font-mono tabular-nums mt-1">
                    {formatInr(wallet?.reserved_budget)}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500">{t.clientDash.totalAddedFunds}</p>
                  <p className="text-2xl font-bold font-mono tabular-nums mt-1">
                    {formatInr(wallet?.total_added_funds)}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500">{t.clientDash.totalSpending}</p>
                  <p className="text-2xl font-bold font-mono tabular-nums mt-1">
                    {formatInr(wallet?.total_spending)}
                  </p>
                </div>
              </div>

              {/* Clean Budget Allocation Visualization */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">{t.clientDash.budgetAllocationTitle}</h2>
                <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                  <div
                    className="bg-emerald-600 h-full"
                    style={{ width: `${((wallet?.available_balance || 0) / totalFinancialBase) * 100}%` }}
                  />
                  <div
                    className="bg-blue-600 h-full"
                    style={{ width: `${((wallet?.reserved_budget || 0) / totalFinancialBase) * 100}%` }}
                  />
                  <div
                    className="bg-slate-500 h-full"
                    style={{ width: `${((wallet?.total_spending || 0) / totalFinancialBase) * 100}%` }}
                  />
                </div>
                <div className="flex flex-wrap gap-6 text-xs text-slate-600 dark:text-slate-400">
                  <span>{t.clientDash.availableLegend} {formatInr(wallet?.available_balance)}</span>
                  <span>{t.clientDash.reservedLegend} {formatInr(wallet?.reserved_budget)}</span>
                  <span>{t.clientDash.releasedLegend} {formatInr(wallet?.total_spending)}</span>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'create' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 max-w-3xl space-y-5">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              {editingTaskId ? `${t.clientDash.editTaskTitle} ${editingTaskId}` : t.clientDash.publishTaskTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {t.clientDash.publishSub}
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1">{t.clientDash.taskTitleLabel}</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.clientDash.taskTitlePlaceholder}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">{t.clientDash.categoryLabel}</label>
                <select
                  value={category}
                  disabled={Boolean(editingTaskId)}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {trCategoryName(c.name)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t.clientDash.deadlineLabel}</label>
                <input
                  type="date"
                  required
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">{t.clientDash.summaryDescLabel}</label>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">{t.clientDash.instructionsLabel}</label>
              <textarea
                rows={4}
                required
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">{t.clientDash.requiredProofLabel}</label>
              <input
                type="text"
                required
                value={requiredProof}
                onChange={(e) => setRequiredProof(e.target.value)}
                placeholder={t.clientDash.requiredProofPlaceholder}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            {!editingTaskId && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.clientDash.payPerWorkerLabel}</label>
                  <input
                    type="number"
                    min={5}
                    value={paymentPerWorker}
                    onChange={(e) => setPaymentPerWorker(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.clientDash.requiredWorkersLabel}</label>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={totalSlots}
                    onChange={(e) => setTotalSlots(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  />
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-500">{t.clientDash.totalReserveBudgetLabel}</p>
                  <p className="text-xl font-bold font-mono tabular-nums mt-1.5">{formatInr(estimatedBudget)}</p>
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-3 pt-2">
              {editingTaskId ? (
                <>
                  <button
                    type="button"
                    onClick={resetTaskForm}
                    className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    {t.clientDash.cancelEditBtn}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSaveTask(false)}
                    className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
                  >
                    {t.clientDash.saveTaskChangesBtn}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSaveTask(false)}
                    className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700"
                  >
                    {t.clientDash.saveDraftBtn}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSaveTask(true)}
                    className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
                  >
                    {t.clientDash.publishReserveBtn}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'tasks' && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold">{t.clientDash.myTasksTitle}</h2>
          {tasks.length === 0 ? (
            <EmptyState
              title={t.clientDash.myTasksEmptyTitle}
              description={t.clientDash.myTasksEmptyDesc}
              actionLabel={t.clientDash.createTaskBtn}
              onAction={() => setTab('create')}
            />
          ) : (
            <div className="space-y-3">
              {tasks.map((task) => (
                <div
                  key={task.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-xs font-mono text-slate-500">
                      {task.id} · {trCategoryName(task.category)} · {t.workerDash.colStatus}: {trStatus(task.status)} · {t.sections.dueLabel} {formatDate(task.deadline)}
                    </p>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">{task.title}</h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 font-mono tabular-nums">
                      {formatInr(task.payment_per_worker)} · {task.remaining_slots}/{task.total_slots} {t.clientDash.slotsLeftLabel} · {t.clientDash.reservedWord} {formatInr(task.reserved_budget)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    {task.status === 'Draft' && (
                      <button
                        type="button"
                        onClick={() => void handleTaskAction(task.id, 'publish')}
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
                      >
                        {t.clientDash.publishBtn}
                      </button>
                    )}
                    {(task.status === 'Draft' || task.status === 'Paused') && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTaskId(task.id);
                          setTitle(task.title);
                          setDescription(task.description);
                          setCategory(task.category);
                          setInstructions(task.instructions);
                          setRequiredProof(task.required_proof);
                          setDeadline(task.deadline);
                          setTab('create');
                        }}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700"
                      >
                        {t.clientDash.editBtn}
                      </button>
                    )}
                    {['Active', 'Published'].includes(task.status) && (
                      <button
                        type="button"
                        onClick={() => void handleTaskAction(task.id, 'pause')}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700"
                      >
                        {t.clientDash.pauseBtn}
                      </button>
                    )}
                    {task.status === 'Paused' && (
                      <button
                        type="button"
                        onClick={() => void handleTaskAction(task.id, 'resume')}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700"
                      >
                        {t.clientDash.resumeBtn}
                      </button>
                    )}
                    {!['Completed', 'Cancelled'].includes(task.status) && (
                      <button
                        type="button"
                        onClick={() => void handleTaskAction(task.id, 'cancel')}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-rose-300 text-rose-700 dark:border-rose-800 dark:text-rose-400"
                      >
                        {t.clientDash.cancelRefundBtn}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'applicants' && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold">{t.clientDash.manageAppsTitle}</h2>
          {applications.length === 0 ? (
            <EmptyState
              title={t.clientDash.manageAppsEmptyTitle}
              description={t.clientDash.manageAppsEmptyDesc}
            />
          ) : (
            <div className="space-y-3">
              {applications.map((app) => (
                <div
                  key={app.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-xs font-mono text-slate-500">
                      {app.task_title} · {trStatus(app.status)}
                    </p>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                      {app.worker_name} · {app.worker_completed_tasks ?? 0} {t.clientDash.tasksCompletedSuffix}
                    </h3>
                    {app.cover_note && (
                      <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{app.cover_note}</p>
                    )}
                  </div>
                  {app.status === 'Pending' && (
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleApplicationDecision(app.id, 'Accepted')}
                        className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {t.clientDash.acceptBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleApplicationDecision(app.id, 'Rejected')}
                        className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold rounded-lg border border-rose-300 text-rose-700 dark:border-rose-800 dark:text-rose-400"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        {t.clientDash.rejectBtn}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'reviews' && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold">{t.clientDash.reviewProofTitle}</h2>
          {submissions.length === 0 ? (
            <EmptyState
              title={t.clientDash.reviewProofEmptyTitle}
              description={t.clientDash.reviewProofEmptyDesc}
            />
          ) : (
            <div className="space-y-4">
              {submissions.map((sub) => {
                const files = parseStringArray(sub.attachment_urls_json);
                return (
                  <div
                    key={sub.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-mono text-slate-500">
                          {sub.id} · {sub.task_title} · {t.workerDash.colStatus}: {trStatus(sub.status)}
                        </p>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                          {t.clientDash.submittedByPrefix} {sub.worker_name} · {formatDateTime(sub.created_at)}
                        </h3>
                      </div>
                      <p className="text-base font-bold font-mono tabular-nums">
                        {formatInr(sub.payment_per_worker)}
                      </p>
                    </div>

                    <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line">
                      {sub.proof_text}
                    </div>

                    {files.length > 0 && (
                      <div className="flex flex-wrap gap-3">
                        {files.map((url, idx) => (
                          <a
                            key={url}
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-medium text-blue-700 dark:text-blue-400 underline"
                          >
                            {t.clientDash.attachmentPrefix}{idx + 1}
                          </a>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {sub.status === 'Submitted' && (
                        <button
                          type="button"
                          onClick={() => {
                            setReviewSub(sub);
                            setReviewerNote('');
                          }}
                          className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
                        >
                          {t.clientDash.reviewApproveRejectBtn}
                        </button>
                      )}
                      {sub.status === 'Approved' && (
                        <button
                          type="button"
                          onClick={() => setRatingSub(sub)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700"
                        >
                          <Star className="w-3.5 h-3.5 text-amber-500" />
                          {t.clientDash.leaveVerifiedReviewBtn}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {reviewSub && (
            <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4">
                <h3 className="text-lg font-bold">{t.clientDash.reviewSubModalTitle} {reviewSub.id}</h3>
                <p className="text-xs text-slate-500">
                  {t.clientDash.reviewSubModalNote1} {formatInr(reviewSub.payment_per_worker)} {t.clientDash.reviewSubModalNote2}{settings?.commission_rate ?? 10}{t.clientDash.reviewSubModalNote3}
                </p>
                <textarea
                  rows={3}
                  value={reviewerNote}
                  onChange={(e) => setReviewerNote(e.target.value)}
                  placeholder={t.clientDash.reviewerNotePlaceholder}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReviewSub(null)}
                    className="px-3.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleReviewSubmission('Rejected')}
                    className="px-4 py-2 text-xs font-semibold rounded-lg border border-rose-300 text-rose-700 dark:border-rose-800 dark:text-rose-400"
                  >
                    {t.clientDash.rejectBtn}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleReviewSubmission('Approved')}
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800"
                  >
                    {t.clientDash.approvePayBtn}
                  </button>
                </div>
              </div>
            </div>
          )}

          {ratingSub && (
            <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
              <form
                onSubmit={handleRateWorker}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4"
              >
                <h3 className="text-lg font-bold">{t.clientDash.reviewWorkerModalTitle} — {ratingSub.worker_name}</h3>
                <select
                  value={workerRating}
                  onChange={(e) => setWorkerRating(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} {n > 1 ? t.workerDash.starPlural : t.workerDash.starSingular}
                    </option>
                  ))}
                </select>
                <textarea
                  rows={3}
                  required
                  value={workerReviewComment}
                  onChange={(e) => setWorkerReviewComment(e.target.value)}
                  placeholder={t.clientDash.workerReviewPlaceholder}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setRatingSub(null)}
                    className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
                  >
                    {t.clientDash.publishReviewBtn}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {tab === 'wallet' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleDemoTopup}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
            >
              <h2 className="text-base font-bold">{t.clientDash.demoTopupTitle}</h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {t.clientDash.demoTopupDesc}
              </p>
              <div className="flex gap-2">
                {[500, 1000, 5000, 10000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDemoAmount(String(preset))}
                    className="px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    +{formatInr(preset)}
                  </button>
                ))}
              </div>
              <div className="flex gap-3">
                <input
                  type="number"
                  min={100}
                  max={50000}
                  value={demoAmount}
                  onChange={(e) => setDemoAmount(e.target.value)}
                  className="flex-1 px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
                <button
                  type="submit"
                  disabled={busy || !settings?.demo_wallet_enabled}
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600 disabled:opacity-50"
                >
                  {t.clientDash.addDemoFundsBtn}
                </button>
              </div>
            </form>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
              <h2 className="text-base font-bold">{t.clientDash.liveGatewayTitle}</h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {t.clientDash.liveGatewayStatusLabel}{' '}
                <span className="font-semibold">
                  {settings?.real_payment_gateway_enabled ? t.clientDash.enabledStatus : t.clientDash.disabledStatus}
                </span>
                . {t.clientDash.liveGatewayDesc}
              </p>
              <button
                type="button"
                onClick={handleRealGatewayTest}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {t.clientDash.checkGatewayBtn}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-base font-bold">{t.clientDash.clientLedgerTitle}</h3>
            {transactions.length === 0 ? (
              <EmptyState title={t.clientDash.clientLedgerEmptyTitle} description={t.clientDash.clientLedgerEmptyDesc} />
            ) : (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold">{t.clientDash.colTimestamp}</th>
                      <th className="text-left px-4 py-3 font-semibold">{t.workerDash.colDesc}</th>
                      <th className="text-right px-4 py-3 font-semibold">{t.workerDash.colAmount}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="px-4 py-3 text-xs font-mono text-slate-500">{formatDateTime(tx.created_at)}</td>
                        <td className="px-4 py-3 text-sm">{tx.description}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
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
        </div>
      )}

      {tab === 'notifications' && <NotificationsPanel />}
      {tab === 'support' && <SupportTicketsPanel />}
      {tab === 'profile' && <ProfileSettingsPanel />}
    </DashboardLayout>
  );
}
