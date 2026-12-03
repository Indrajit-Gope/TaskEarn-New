import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Download,
  FileText,
  FolderKanban,
  LayoutDashboard,
  LifeBuoy,
  Settings,
  ShieldCheck,
  Sliders,
  Users,
  Wallet,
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
import { apiRequest, ApiError, downloadOwnerCsvReport } from '../../services/api';
import type {
  AnnouncementItem,
  AuditLogItem,
  CategoryItem,
  FaqItem,
  PaymentRecord,
  PlatformSettings,
  TaskItem,
  TransactionRecord,
  UserProfile,
  WithdrawalRecord,
} from '../../types';
import { formatDateTime, formatInr } from '../../utils/format';

interface OwnerOverviewStats {
  totalUsers: number;
  totalWorkers: number;
  totalClients: number;
  totalTasks: number;
  activeTasks: number;
  completedTasks: number;
  totalTransactions: number;
  platformCommission: number;
  totalWithdrawals: number;
  pendingWithdrawals: number;
  pendingWithdrawalsAmount: number;
  platformRevenue: number;
}

interface RevenueDay {
  day: string;
  commission: number;
  worker_payouts: number;
}

interface OwnerUserRow extends UserProfile {
  available_balance: number;
  total_earnings: number;
  total_spending: number;
}

export function OwnerDashboard({ onGoHome }: { onGoHome: () => void }) {
  const { user, unreadCount } = useAuth();
  const { t, trCategoryName, trStatus, trRole, trApiMessage } = useLanguage();
  const { showToast } = useToast();
  const isOwner = user?.role === 'owner';

  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<OwnerOverviewStats | null>(null);
  const [revenueSeries, setRevenueSeries] = useState<RevenueDay[]>([]);
  const [users, setUsers] = useState<OwnerUserRow[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRecord[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [paymentRecords, setPaymentRecords] = useState<PaymentRecord[]>([]);

  // Search filter for users
  const [userQuery, setUserQuery] = useState('');

  // Withdrawal processing modal
  const [selectedWithdrawal, setSelectedWithdrawal] = useState<WithdrawalRecord | null>(null);
  const [wdStatus, setWdStatus] = useState('Paid');
  const [wdReference, setWdReference] = useState('');
  const [wdNote, setWdNote] = useState('');

  // Settings form state
  const [commissionRate, setCommissionRate] = useState('10');
  const [minWithdrawal, setMinWithdrawal] = useState('500');
  const [referralReward, setReferralReward] = useState('50');
  const [requireApproval, setRequireApproval] = useState(false);
  const [demoWalletEnabled, setDemoWalletEnabled] = useState(true);
  const [realGatewayEnabled, setRealGatewayEnabled] = useState(false);
  const [siteTagline, setSiteTagline] = useState('');
  const [banner, setBanner] = useState('');

  // CMS forms
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newAnnTitle, setNewAnnTitle] = useState('');
  const [newAnnContent, setNewAnnContent] = useState('');
  const [newFaqQ, setNewFaqQ] = useState('');
  const [newFaqA, setNewFaqA] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, usr, tsk, wd, stg, cat, ann, fq, lg, rpt] = await Promise.all([
        apiRequest<{ stats: OwnerOverviewStats; revenueSeries: RevenueDay[] }>('/api/owner/overview'),
        apiRequest<{ users: OwnerUserRow[] }>('/api/owner/users'),
        apiRequest<{ tasks: TaskItem[] }>('/api/owner/tasks'),
        apiRequest<{ withdrawals: WithdrawalRecord[] }>('/api/withdrawals'),
        apiRequest<{ settings: PlatformSettings }>('/api/owner/settings'),
        apiRequest<{ categories: CategoryItem[] }>('/api/owner/categories'),
        apiRequest<{ announcements: AnnouncementItem[] }>('/api/owner/announcements'),
        apiRequest<{ faqs: FaqItem[] }>('/api/owner/faqs'),
        apiRequest<{ logs: AuditLogItem[] }>('/api/owner/logs'),
        apiRequest<{ transactions: TransactionRecord[]; paymentRecords: PaymentRecord[] }>('/api/owner/reports'),
      ]);
      setStats(ov.stats);
      setRevenueSeries(ov.revenueSeries);
      setUsers(usr.users);
      setTasks(tsk.tasks);
      setWithdrawals(wd.withdrawals);
      setSettings(stg.settings);
      setCommissionRate(String(stg.settings.commission_rate));
      setMinWithdrawal(String(stg.settings.min_withdrawal));
      setReferralReward(String(stg.settings.referral_reward));
      setRequireApproval(Boolean(stg.settings.require_task_approval));
      setDemoWalletEnabled(Boolean(stg.settings.demo_wallet_enabled));
      setRealGatewayEnabled(Boolean(stg.settings.real_payment_gateway_enabled));
      setSiteTagline(stg.settings.site_tagline);
      setBanner(stg.settings.announcement_banner || '');
      setCategories(cat.categories);
      setAnnouncements(ann.announcements);
      setFaqs(fq.faqs);
      setLogs(lg.logs);
      setTransactions(rpt.transactions);
      setPaymentRecords(rpt.paymentRecords);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const updateUser = async (id: string, body: Record<string, unknown>) => {
    try {
      await apiRequest(`/api/owner/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
      showToast(t.messages.userUpdated, 'success');
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.updateFailed) : t.messages.updateFailed,
        'error'
      );
    }
  };

  const moderateTask = async (taskId: string, status: string) => {
    try {
      await apiRequest(`/api/owner/tasks/${taskId}/moderate`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast(`${t.messages.taskModerated} (${trStatus(status)})`, 'success');
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.moderationFailed) : t.messages.moderationFailed,
        'error'
      );
    }
  };

  const processWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWithdrawal) return;
    try {
      await apiRequest(`/api/withdrawals/${selectedWithdrawal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: wdStatus,
          paymentReference: wdReference,
          adminNote: wdNote,
        }),
      });
      setSelectedWithdrawal(null);
      setWdReference('');
      setWdNote('');
      showToast(`${t.messages.wdUpdated} (${trStatus(wdStatus)})`, 'success');
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.wdUpdateFailed) : t.messages.wdUpdateFailed,
        'error'
      );
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/owner/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          commissionRate: Number(commissionRate),
          minWithdrawal: Number(minWithdrawal),
          referralReward: Number(referralReward),
          requireTaskApproval: requireApproval,
          demoWalletEnabled,
          realPaymentGatewayEnabled: realGatewayEnabled,
          siteTagline,
          announcementBanner: banner,
        }),
      });
      showToast(t.messages.settingsSaved, 'success');
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.settingsSaveFailed) : t.messages.settingsSaveFailed,
        'error'
      );
    }
  };

  const addCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/owner/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCatName, description: newCatDesc }),
      });
      setNewCatName('');
      setNewCatDesc('');
      showToast(t.messages.catAdded, 'success');
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.catAddFailed) : t.messages.catAddFailed,
        'error'
      );
    }
  };

  const addAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/owner/announcements', {
        method: 'POST',
        body: JSON.stringify({ title: newAnnTitle, content: newAnnContent, audience: 'all' }),
      });
      setNewAnnTitle('');
      setNewAnnContent('');
      showToast(t.messages.annPublished, 'success');
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.annFailed) : t.messages.annFailed,
        'error'
      );
    }
  };

  const addFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/owner/faqs', {
        method: 'POST',
        body: JSON.stringify({ question: newFaqQ, answer: newFaqA }),
      });
      setNewFaqQ('');
      setNewFaqA('');
      showToast(t.messages.faqAdded, 'success');
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.faqFailed) : t.messages.faqFailed,
        'error'
      );
    }
  };

  const navItems: DashboardNavItem[] = [
    { id: 'overview', label: t.dashboard.overview, icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'users', label: t.dashboard.ownerUsers, icon: <Users className="w-4 h-4" /> },
    { id: 'tasks', label: t.dashboard.ownerTasks, icon: <FolderKanban className="w-4 h-4" /> },
    {
      id: 'withdrawals',
      label: t.dashboard.ownerWithdrawals,
      icon: <Wallet className="w-4 h-4" />,
      badge: stats?.pendingWithdrawals,
    },
    ...(isOwner ? [{ id: 'settings', label: t.dashboard.ownerSettings, icon: <Sliders className="w-4 h-4" /> }] : []),
    { id: 'content', label: t.dashboard.ownerContent, icon: <FileText className="w-4 h-4" /> },
    { id: 'reports', label: t.dashboard.ownerReports, icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'logs', label: t.dashboard.ownerLogs, icon: <Activity className="w-4 h-4" /> },
    { id: 'support', label: t.dashboard.support, icon: <LifeBuoy className="w-4 h-4" /> },
    { id: 'notifications', label: t.dashboard.notifications, icon: <Bell className="w-4 h-4" />, badge: unreadCount },
    { id: 'profile', label: t.dashboard.profile, icon: <Settings className="w-4 h-4" /> },
  ];

  const filteredUsers = users.filter(
    (u) =>
      u.full_name.toLowerCase().includes(userQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(userQuery.toLowerCase()) ||
      u.id.toLowerCase().includes(userQuery.toLowerCase())
  );

  const maxChartVal = Math.max(
    100,
    ...revenueSeries.map((r) => Math.max(r.commission || 0, r.worker_payouts || 0))
  );

  return (
    <DashboardLayout
      title={isOwner ? t.dashboard.ownerTitle : t.dashboard.adminTitle}
      items={navItems}
      activeTab={tab}
      onSelectTab={setTab}
      onGoHome={onGoHome}
    >
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-6 h-6 text-blue-700 dark:text-blue-400" />
                {isOwner ? t.ownerDash.ownerControlHeading : t.ownerDash.adminControlHeading}
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t.ownerDash.controlSub}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void downloadOwnerCsvReport()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="w-4 h-4" />
              {t.ownerDash.exportCsvBtn}
            </button>
          </div>

          {loading ? (
            <TableSkeleton rows={5} />
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {[
                  [t.ownerDash.kpiTotalUsers, stats?.totalUsers ?? 0],
                  [t.ownerDash.kpiWorkers, stats?.totalWorkers ?? 0],
                  [t.ownerDash.kpiClients, stats?.totalClients ?? 0],
                  [t.ownerDash.kpiTotalTasks, stats?.totalTasks ?? 0],
                  [t.ownerDash.kpiActiveTasks, stats?.activeTasks ?? 0],
                  [t.ownerDash.kpiCompletedTasks, stats?.completedTasks ?? 0],
                  [t.ownerDash.kpiTotalTx, stats?.totalTransactions ?? 0],
                  [t.ownerDash.kpiPendingWd, `${stats?.pendingWithdrawals ?? 0} (${formatInr(stats?.pendingWithdrawalsAmount)})`],
                  [t.ownerDash.kpiPlatformCommission, formatInr(stats?.platformCommission)],
                  [t.ownerDash.kpiPlatformRevenue, formatInr(stats?.platformRevenue)],
                  [t.ownerDash.kpiTotalWdPaid, formatInr(stats?.totalWithdrawals)],
                  [t.ownerDash.kpiCommissionRate, `${settings?.commission_rate ?? 10}%`],
                ].map(([label, val]) => (
                  <div
                    key={String(label)}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
                  >
                    <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
                    <p className="text-xl font-bold font-mono tabular-nums mt-1">{val}</p>
                  </div>
                ))}
              </div>

              {/* Revenue & Payouts SVG Chart */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold">{t.ownerDash.chartTitle}</h2>
                  <span className="text-xs text-slate-500">{t.ownerDash.chartSub}</span>
                </div>
                {revenueSeries.length === 0 ? (
                  <p className="text-sm text-slate-500 py-8 text-center">
                    {t.ownerDash.chartEmpty}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <div className="flex items-end gap-4 h-44 pt-4 min-w-[420px]">
                      {revenueSeries.map((d) => (
                        <div key={d.day} className="flex-1 flex flex-col items-center gap-1.5">
                          <div className="w-full flex items-end justify-center gap-1 h-32">
                            <div
                              title={`${t.ownerDash.kpiWorkers}: ${formatInr(d.worker_payouts)}`}
                              className="w-4 bg-[#0F172A] dark:bg-blue-500 rounded-t"
                              style={{ height: `${Math.max(4, (d.worker_payouts / maxChartVal) * 100)}%` }}
                            />
                            <div
                              title={`${t.ownerDash.kpiPlatformCommission}: ${formatInr(d.commission)}`}
                              className="w-4 bg-emerald-600 rounded-t"
                              style={{ height: `${Math.max(4, (d.commission / maxChartVal) * 100)}%` }}
                            />
                          </div>
                          <span className="text-[10px] font-mono text-slate-500">{d.day.slice(5)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold">{t.ownerDash.usersTitle}</h2>
            <input
              type="text"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder={t.ownerDash.usersSearchPlaceholder}
              className="px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 w-full sm:w-72"
            />
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">{t.ownerDash.colUser}</th>
                  <th className="text-left px-4 py-3 font-semibold">{t.ownerDash.colRole}</th>
                  <th className="text-left px-4 py-3 font-semibold">{t.ownerDash.colStatusVerify}</th>
                  <th className="text-right px-4 py-3 font-semibold">{t.ownerDash.colBalance}</th>
                  <th className="text-right px-4 py-3 font-semibold">{t.ownerDash.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{u.full_name}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        {u.id} · {u.email}
                      </p>
                    </td>
                    <td className="px-4 py-3 capitalize font-medium">{trRole(u.role)}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className={u.status === 'suspended' ? 'text-rose-600 font-semibold' : 'text-emerald-700 dark:text-emerald-400 font-semibold'}>
                        {trStatus(u.status)}
                      </span>
                      <span> · {t.ownerDash.emailWord} {u.email_verified ? t.ownerDash.verifiedWord : t.ownerDash.unverifiedWord}</span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatInr(u.available_balance)}</td>
                    <td className="px-4 py-3 text-right">
                      {u.role === 'owner' ? (
                        <span className="text-xs text-slate-400">{t.ownerDash.protectedOwner}</span>
                      ) : (
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void updateUser(u.id, { emailVerified: !u.email_verified })}
                            className="px-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-700"
                          >
                            {u.email_verified ? t.ownerDash.unverifyBtn : t.ownerDash.verifyBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void updateUser(u.id, { status: u.status === 'active' ? 'suspended' : 'active' })
                            }
                            className="px-2.5 py-1 text-xs rounded border border-rose-300 text-rose-700 dark:border-rose-800 dark:text-rose-400"
                          >
                            {u.status === 'active' ? t.ownerDash.suspendBtn : t.ownerDash.reactivateBtn}
                          </button>
                          {isOwner && (
                            <select
                              value={u.role}
                              onChange={(e) => void updateUser(u.id, { role: e.target.value })}
                              aria-label={t.ownerDash.colRole}
                              className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                            >
                              <option value="worker">{trRole('worker')}</option>
                              <option value="client">{trRole('client')}</option>
                              <option value="admin">{trRole('admin')}</option>
                            </select>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'tasks' && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold">{t.ownerDash.allTasksTitle}</h2>
          {tasks.length === 0 ? (
            <EmptyState title={t.ownerDash.allTasksEmptyTitle} description={t.ownerDash.allTasksEmptyDesc} />
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold">{t.ownerDash.colTask}</th>
                    <th className="text-left px-4 py-3 font-semibold">{t.ownerDash.colClient}</th>
                    <th className="text-left px-4 py-3 font-semibold">{t.workerDash.colStatus}</th>
                    <th className="text-right px-4 py-3 font-semibold">{t.ownerDash.colPayoutSlots}</th>
                    <th className="text-right px-4 py-3 font-semibold">{t.ownerDash.colModeration}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {tasks.map((tItem) => (
                    <tr key={tItem.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{tItem.title}</p>
                        <p className="text-xs font-mono text-slate-500">
                          {tItem.id} · {trCategoryName(tItem.category)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">{tItem.client_name}</td>
                      <td className="px-4 py-3 text-xs font-semibold">{trStatus(tItem.status)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">
                        {formatInr(tItem.payment_per_worker)} ({tItem.remaining_slots}/{tItem.total_slots})
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5">
                        {tItem.status !== 'Active' && tItem.status !== 'Completed' && tItem.status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() => void moderateTask(tItem.id, 'Active')}
                            className="px-2.5 py-1 text-xs rounded bg-emerald-700 text-white"
                          >
                            {t.ownerDash.approveBtn}
                          </button>
                        )}
                        {tItem.status === 'Active' && (
                          <button
                            type="button"
                            onClick={() => void moderateTask(tItem.id, 'Paused')}
                            className="px-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-700"
                          >
                            {t.clientDash.pauseBtn}
                          </button>
                        )}
                        {tItem.status !== 'Completed' && tItem.status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() => void moderateTask(tItem.id, 'Rejected')}
                            className="px-2.5 py-1 text-xs rounded border border-rose-300 text-rose-700 dark:border-rose-800 dark:text-rose-400"
                          >
                            {t.clientDash.rejectBtn}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'withdrawals' && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold">{t.ownerDash.wdTitle}</h2>
          {withdrawals.length === 0 ? (
            <EmptyState title={t.ownerDash.wdEmptyTitle} description={t.ownerDash.wdEmptyDesc} />
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold">{t.ownerDash.colRequest}</th>
                    <th className="text-left px-4 py-3 font-semibold">{t.ownerDash.colWorkerDest}</th>
                    <th className="text-left px-4 py-3 font-semibold">{t.workerDash.colStatus}</th>
                    <th className="text-right px-4 py-3 font-semibold">{t.workerDash.colAmount}</th>
                    <th className="text-right px-4 py-3 font-semibold">{t.ownerDash.colActions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {withdrawals.map((w) => (
                    <tr key={w.id}>
                      <td className="px-4 py-3 text-xs font-mono">
                        <div>{w.id}</div>
                        <div className="text-slate-500">{formatDateTime(w.created_at)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{w.worker_name}</p>
                        <p className="text-xs text-slate-500">
                          {w.payout_method === 'UPI' ? t.workerDash.upiOption : t.workerDash.bankOption} · {w.payout_details_masked}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">{trStatus(w.status)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold">{formatInr(w.amount)}</td>
                      <td className="px-4 py-3 text-right">
                        {w.status !== 'Paid' && w.status !== 'Rejected' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedWithdrawal(w);
                              setWdStatus('Paid');
                            }}
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
                          >
                            {t.ownerDash.processPayoutBtn}
                          </button>
                        ) : (
                          <span className="text-xs font-mono text-slate-500">{w.payment_reference || trStatus(w.status)}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {selectedWithdrawal && (
            <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
              <form
                onSubmit={processWithdrawal}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4"
              >
                <h3 className="text-lg font-bold">{t.ownerDash.processWdModalTitle} {selectedWithdrawal.id}</h3>
                <p className="text-xs font-mono text-slate-500">
                  {t.workerDash.colAmount}: {formatInr(selectedWithdrawal.amount)} · {selectedWithdrawal.payout_method === 'UPI' ? t.workerDash.upiOption : t.workerDash.bankOption} (
                  {selectedWithdrawal.payout_details_masked})
                </p>
                {selectedWithdrawal.payout_details_json && (
                  <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 text-xs font-mono overflow-x-auto">
                    {selectedWithdrawal.payout_details_json}
                  </pre>
                )}
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.ownerDash.nextStatusLabel}</label>
                  <select
                    value={wdStatus}
                    onChange={(e) => setWdStatus(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Under Review">{t.ownerDash.statusUnderReview}</option>
                    <option value="Approved">{t.ownerDash.statusApproved}</option>
                    <option value="Processing">{t.ownerDash.statusProcessing}</option>
                    <option value="Paid">{t.ownerDash.statusPaidOption}</option>
                    <option value="Rejected">{t.ownerDash.statusRejectedOption}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.ownerDash.payRefLabel}</label>
                  <input
                    type="text"
                    required={wdStatus === 'Paid'}
                    value={wdReference}
                    onChange={(e) => setWdReference(e.target.value)}
                    placeholder={t.ownerDash.payRefPlaceholder}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                  />
                </div>
                <input
                  type="text"
                  value={wdNote}
                  onChange={(e) => setWdNote(e.target.value)}
                  placeholder={t.ownerDash.adminNotePlaceholder}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedWithdrawal(null)}
                    className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
                  >
                    {t.ownerDash.updateWdBtn}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {tab === 'settings' && isOwner && (
        <form
          onSubmit={saveSettings}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 max-w-2xl space-y-5"
        >
          <h2 className="text-xl font-bold">{t.ownerDash.settingsTitle}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">{t.ownerDash.commissionRateLabel}</label>
              <input
                type="number"
                min={0}
                max={50}
                step="0.5"
                value={commissionRate}
                onChange={(e) => setCommissionRate(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t.ownerDash.minWithdrawalLabel}</label>
              <input
                type="number"
                min={0}
                value={minWithdrawal}
                onChange={(e) => setMinWithdrawal(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t.ownerDash.referralRewardLabel}</label>
              <input
                type="number"
                min={0}
                value={referralReward}
                onChange={(e) => setReferralReward(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
          </div>

          <div className="space-y-2.5 text-sm">
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={demoWalletEnabled}
                onChange={(e) => setDemoWalletEnabled(e.target.checked)}
              />
              <span>{t.ownerDash.enableDemoWallet}</span>
            </label>
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={realGatewayEnabled}
                onChange={(e) => setRealGatewayEnabled(e.target.checked)}
              />
              <span>{t.ownerDash.enableRealGateway}</span>
            </label>
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={requireApproval}
                onChange={(e) => setRequireApproval(e.target.checked)}
              />
              <span>{t.ownerDash.requireApprovalCheck}</span>
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">{t.ownerDash.siteTaglineLabel}</label>
            <input
              type="text"
              value={siteTagline}
              onChange={(e) => setSiteTagline(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">{t.ownerDash.bannerLabel}</label>
            <input
              type="text"
              value={banner}
              onChange={(e) => setBanner(e.target.value)}
              placeholder={t.ownerDash.bannerPlaceholder}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
          >
            {t.ownerDash.saveSettingsBtn}
          </button>
        </form>
      )}

      {tab === 'content' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-base font-bold">{t.ownerDash.manageCategoriesTitle} ({categories.length})</h3>
            <form onSubmit={addCategory} className="space-y-2">
              <input
                type="text"
                required
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder={t.ownerDash.newCategoryPlaceholder}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                required
                value={newCatDesc}
                onChange={(e) => setNewCatDesc(e.target.value)}
                placeholder={t.ownerDash.shortDescPlaceholder}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600">
                {t.ownerDash.addCategoryBtn}
              </button>
            </form>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-60 overflow-y-auto text-sm">
              {categories.map((c) => (
                <div key={c.id} className="py-2 flex items-center justify-between">
                  <span>{trCategoryName(c.name)}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/owner/categories/${c.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ isActive: !c.is_active }),
                      });
                      await loadAll();
                    }}
                    className="text-xs text-blue-700 dark:text-blue-400 underline"
                  >
                    {c.is_active ? t.ownerDash.disableBtn : t.ownerDash.enableBtn}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-base font-bold">{t.ownerDash.publishAnnTitle}</h3>
              <form onSubmit={addAnnouncement} className="space-y-2">
                <input
                  type="text"
                  required
                  value={newAnnTitle}
                  onChange={(e) => setNewAnnTitle(e.target.value)}
                  placeholder={t.ownerDash.annTitlePlaceholder}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <textarea
                  rows={2}
                  required
                  value={newAnnContent}
                  onChange={(e) => setNewAnnContent(e.target.value)}
                  placeholder={t.ownerDash.annMsgPlaceholder}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600">
                  {t.ownerDash.publishAnnBtn}
                </button>
              </form>
              {announcements.map((a) => (
                <div key={a.id} className="text-xs pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between">
                  <span>{a.title}</span>
                  <span className="text-slate-500">{a.is_active ? trStatus('Active') : t.ownerDash.hiddenWord}</span>
                </div>
              ))}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-base font-bold">{t.ownerDash.manageFaqsTitle} ({faqs.length})</h3>
              <form onSubmit={addFaq} className="space-y-2">
                <input
                  type="text"
                  required
                  value={newFaqQ}
                  onChange={(e) => setNewFaqQ(e.target.value)}
                  placeholder={t.ownerDash.questionPlaceholder}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <textarea
                  rows={2}
                  required
                  value={newFaqA}
                  onChange={(e) => setNewFaqA(e.target.value)}
                  placeholder={t.ownerDash.answerPlaceholder}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600">
                  {t.ownerDash.addFaqBtn}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">{t.ownerDash.ledgerTitle}</h2>
            <button
              type="button"
              onClick={() => void downloadOwnerCsvReport()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
            >
              <Download className="w-4 h-4" />
              {t.ownerDash.downloadCsvBtn}
            </button>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">{t.ownerDash.colTxIdTime}</th>
                  <th className="text-left px-4 py-3 font-semibold">{t.ownerDash.colScopeType}</th>
                  <th className="text-left px-4 py-3 font-semibold">{t.workerDash.colDesc}</th>
                  <th className="text-right px-4 py-3 font-semibold">{t.workerDash.colAmount}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-4 py-3 text-xs font-mono text-slate-500">
                      <div>{tx.id}</div>
                      <div>{formatDateTime(tx.created_at)}</div>
                    </td>
                    <td className="px-4 py-3 text-xs font-mono">
                      {trRole(tx.wallet_scope)} · {tx.type} {tx.is_demo ? t.ownerDash.demoTag : ''}
                    </td>
                    <td className="px-4 py-3 text-sm">{tx.description}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                      {formatInr(tx.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {paymentRecords.length > 0 && (
            <p className="text-xs text-slate-500 font-mono">
              {paymentRecords.length} {t.ownerDash.paymentRecordsSuffix}
            </p>
          )}
        </div>
      )}

      {tab === 'logs' && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold">{t.ownerDash.logsTitle}</h2>
          {logs.length === 0 ? (
            <EmptyState title={t.ownerDash.logsEmptyTitle} description={t.ownerDash.logsEmptyDesc} />
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold">{t.clientDash.colTimestamp}</th>
                    <th className="text-left px-4 py-3 font-semibold">{t.ownerDash.colActor}</th>
                    <th className="text-left px-4 py-3 font-semibold">{t.ownerDash.colAction}</th>
                    <th className="text-left px-4 py-3 font-semibold">{t.ownerDash.colTarget}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-3 text-slate-500">{formatDateTime(l.created_at)}</td>
                      <td className="px-4 py-3">
                        {l.actor_name || l.actor_id} ({trRole(l.actor_role)})
                      </td>
                      <td className="px-4 py-3 font-semibold">{l.action}</td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                        {l.target_type}:{l.target_id}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'support' && <SupportTicketsPanel isStaff />}
      {tab === 'notifications' && <NotificationsPanel />}
      {tab === 'profile' && <ProfileSettingsPanel />}
    </DashboardLayout>
  );
}
