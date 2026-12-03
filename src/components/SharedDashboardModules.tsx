import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, LifeBuoy, Paperclip, Send } from 'lucide-react';
import { EmptyState, TableSkeleton } from './Skeleton';
import { useToast } from './Toast';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { apiRequest, ApiError, uploadFileToServer } from '../services/api';
import type { ReferralRecord, SupportTicket, TicketReply } from '../types';
import { formatDateTime, formatInr, parseStringArray } from '../utils/format';

export function NotificationsPanel() {
  const { notifications, unreadCount, markNotificationRead, markAllNotificationsRead } = useAuth();
  const { t, trNotification } = useLanguage();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.shared.notificationsTitle}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {unreadCount} {t.shared.unreadUpdatesSuffix}
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void markAllNotificationsRead()}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {t.shared.markAllRead}
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          title={t.shared.noNotificationsTitle}
          description={t.shared.noNotificationsDesc}
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
          {notifications.map((n) => {
            const localized = trNotification(n.title, n.message);
            return (
              <div
                key={n.id}
                className={`p-4 flex items-start justify-between gap-4 ${
                  n.is_read ? 'opacity-75' : 'bg-blue-50/40 dark:bg-blue-950/20'
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{localized.title}</p>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">{localized.message}</p>
                  <p className="text-xs font-mono text-slate-400 mt-1">{formatDateTime(n.created_at)}</p>
                </div>
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => void markNotificationRead(n.id)}
                    className="px-2.5 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 shrink-0"
                  >
                    {t.shared.markRead}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ReferralsPanel() {
  const { showToast } = useToast();
  const { t, trRole, trStatus } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [referralCode, setReferralCode] = useState('');
  const [referralReward, setReferralReward] = useState(50);
  const [stats, setStats] = useState({ totalReferrals: 0, successfulReferrals: 0, totalEarned: 0 });
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);

  useEffect(() => {
    apiRequest<{
      referralCode: string;
      referralReward: number;
      stats: { totalReferrals: number; successfulReferrals: number; totalEarned: number };
      referrals: ReferralRecord[];
    }>('/api/referrals')
      .then((res) => {
        setReferralCode(res.referralCode);
        setReferralReward(res.referralReward);
        setStats(res.stats);
        setReferrals(res.referrals);
      })
      .finally(() => setLoading(false));
  }, []);

  const copyCode = async () => {
    await navigator.clipboard.writeText(referralCode);
    showToast(t.messages.codeCopied, 'success');
  };

  if (loading) return <TableSkeleton rows={4} />;

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.shared.referralTitle}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {t.shared.referralDescPrefix} {formatInr(referralReward)} {t.shared.referralDescSuffix}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <code className="px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono text-sm font-bold">
            {referralCode}
          </code>
          <button
            type="button"
            onClick={() => void copyCode()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
          >
            <Copy className="w-3.5 h-3.5" />
            {t.shared.copyBtn}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.shared.invitedSignups}</p>
          <p className="text-2xl font-bold font-mono tabular-nums mt-1">{stats.totalReferrals}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.shared.successfulReferrals}</p>
          <p className="text-2xl font-bold font-mono tabular-nums mt-1">{stats.successfulReferrals}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.shared.referralEarned}</p>
          <p className="text-2xl font-bold font-mono tabular-nums mt-1">{formatInr(stats.totalEarned)}</p>
        </div>
      </div>

      {referrals.length === 0 ? (
        <EmptyState
          title={t.shared.noReferralsTitle}
          description={t.shared.noReferralsDesc}
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">{t.shared.colUser}</th>
                <th className="text-left px-4 py-3 font-semibold">{t.shared.colRole}</th>
                <th className="text-left px-4 py-3 font-semibold">{t.shared.colStatus}</th>
                <th className="text-right px-4 py-3 font-semibold">{t.shared.colReward}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {referrals.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-medium">{r.referred_name}</td>
                  <td className="px-4 py-3 capitalize text-slate-600 dark:text-slate-400">{trRole(r.referred_role)}</td>
                  <td className="px-4 py-3">{trStatus(r.status)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatInr(r.reward_amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function SupportTicketsPanel({ isStaff = false }: { isStaff?: boolean }) {
  const { showToast } = useToast();
  const { t, trStatus, trRole, trApiMessage } = useLanguage();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [replies, setReplies] = useState<TicketReply[]>([]);

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('General');
  const [description, setDescription] = useState('');
  const [attachments, setAttachments] = useState<string[]>([]);
  const [replyText, setReplyText] = useState('');
  const [busy, setBusy] = useState(false);

  const trTicketCategory = (cat: string) => {
    if (cat === 'General') return t.shared.catGeneral;
    if (cat === 'Task Dispute') return t.shared.catDispute;
    if (cat === 'Wallet & Payout') return t.shared.catWallet;
    if (cat === 'Account Security') return t.shared.catSecurity;
    return cat;
  };

  const loadTickets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ tickets: SupportTicket[] }>('/api/support/tickets');
      setTickets(res.tickets);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const openTicket = async (id: string) => {
    const res = await apiRequest<{ ticket: SupportTicket; replies: TicketReply[] }>(`/api/support/tickets/${id}`);
    setSelectedTicket(res.ticket);
    setReplies(res.replies);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const uploaded = await uploadFileToServer(file);
      setAttachments((prev) => [...prev, uploaded.url]);
      showToast(t.messages.attachmentUploaded, 'success');
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.uploadFailed) : t.messages.uploadFailed,
        'error'
      );
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/support/tickets', {
        method: 'POST',
        body: JSON.stringify({ subject, category, description, attachments }),
      });
      setSubject('');
      setDescription('');
      setAttachments([]);
      showToast(t.messages.ticketCreated, 'success');
      await loadTickets();
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.ticketCreateFailed) : t.messages.ticketCreateFailed,
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim()) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ reply: TicketReply }>(`/api/support/tickets/${selectedTicket.id}/replies`, {
        method: 'POST',
        body: JSON.stringify({ message: replyText }),
      });
      setReplies((prev) => [...prev, res.reply]);
      setReplyText('');
      await loadTickets();
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.replyFailed) : t.messages.replyFailed,
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const updateStatus = async (ticketId: string, status: string) => {
    try {
      const res = await apiRequest<{ ticket: SupportTicket }>(`/api/support/tickets/${ticketId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setSelectedTicket(res.ticket);
      await loadTickets();
      showToast(`${t.messages.ticketStatusUpdated} (${trStatus(status)})`, 'success');
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.statusUpdateFailed) : t.messages.statusUpdateFailed,
        'error'
      );
    }
  };

  return (
    <div className="space-y-6">
      {!isStaff && (
        <form
          onSubmit={handleCreateTicket}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <LifeBuoy className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.shared.openTicketTitle}</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={t.shared.ticketSubjectPlaceholder}
              className="sm:col-span-2 px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="General">{t.shared.catGeneral}</option>
              <option value="Task Dispute">{t.shared.catDispute}</option>
              <option value="Wallet & Payout">{t.shared.catWallet}</option>
              <option value="Account Security">{t.shared.catSecurity}</option>
            </select>
          </div>
          <textarea
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t.shared.ticketDescPlaceholder}
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer">
              <Paperclip className="w-4 h-4" />
              <span>{t.shared.attachFilePrefix} ({attachments.length})</span>
              <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf,.txt" className="hidden" onChange={handleUpload} />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
            >
              {t.shared.submitTicketBtn}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t.shared.ticketHistoryTitle}</h3>
          {loading ? (
            <TableSkeleton rows={4} />
          ) : tickets.length === 0 ? (
            <EmptyState title={t.shared.noTicketsTitle} description={t.shared.noTicketsDesc} />
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
              {tickets.map((tkt) => (
                <button
                  key={tkt.id}
                  type="button"
                  onClick={() => void openTicket(tkt.id)}
                  className={`w-full text-left p-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                    selectedTicket?.id === tkt.id ? 'bg-slate-50 dark:bg-slate-800/60' : ''
                  }`}
                >
                  <p className="text-xs font-mono text-slate-500">
                    {tkt.id} · {trStatus(tkt.status)} · {trTicketCategory(tkt.category)}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                    {tkt.subject}
                  </p>
                  {isStaff && tkt.user_name && (
                    <p className="text-xs text-slate-500 mt-0.5">
                      {tkt.user_name} ({trRole(tkt.user_role || '')})
                    </p>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-7">
          {!selectedTicket ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500">
              {t.shared.selectTicketPrompt}
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <p className="text-xs font-mono text-slate-500">
                    {selectedTicket.id} · {trStatus(selectedTicket.status)}
                  </p>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    {selectedTicket.subject}
                  </h3>
                </div>
                {isStaff && (
                  <select
                    value={selectedTicket.status}
                    onChange={(e) => void updateStatus(selectedTicket.id, e.target.value)}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Open">{trStatus('Open')}</option>
                    <option value="In Progress">{trStatus('In Progress')}</option>
                    <option value="Resolved">{trStatus('Resolved')}</option>
                    <option value="Closed">{trStatus('Closed')}</option>
                  </select>
                )}
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 text-sm text-slate-700 dark:text-slate-300">
                {selectedTicket.description}
                {parseStringArray(selectedTicket.attachments_json).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {parseStringArray(selectedTicket.attachments_json).map((url) => (
                      <a
                        key={url}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-blue-700 dark:text-blue-400 underline"
                      >
                        {t.shared.viewAttachment}
                      </a>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3 max-h-72 overflow-y-auto">
                {replies.map((r) => (
                  <div
                    key={r.id}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-sm"
                  >
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {r.sender_name} ({trRole(r.sender_role)}) · {formatDateTime(r.created_at)}
                    </p>
                    <p className="text-slate-800 dark:text-slate-200 mt-1">{r.message}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={handleReply} className="flex gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <input
                  type="text"
                  required
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={t.shared.replyPlaceholder}
                  className="flex-1 px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
                >
                  <Send className="w-3.5 h-3.5" />
                  {t.shared.sendBtn}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ProfileSettingsPanel() {
  const { user, refreshUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const { language, setLanguage, t, trRole, trApiMessage } = useLanguage();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [skillsText, setSkillsText] = useState(() => parseStringArray(user?.skills_json).join(', '));
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const skills = skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await apiRequest('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName, phone, bio, skills, theme, language }),
      });
      await refreshUser();
      showToast(t.messages.profileSaved, 'success');
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.profileSaveFailed) : t.messages.profileSaveFailed,
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      showToast(t.messages.passwordUpdated, 'success');
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? trApiMessage(err.message, t.messages.passwordChangeFailed)
          : t.messages.passwordChangeFailed,
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const requestEmailVerify = async () => {
    try {
      await apiRequest('/api/auth/email-verify/request', { method: 'POST' });
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? trApiMessage(err.message, t.messages.emailVerifyUnavailable)
          : t.messages.emailVerifyUnavailable,
        'error'
      );
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <form
        onSubmit={handleSaveProfile}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
      >
        <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.shared.accountPrefsTitle}</h2>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
          <p>
            {t.shared.userIdLabel} <span className="font-mono font-semibold">{user?.id}</span> · {t.shared.roleLabel}{' '}
            <span className="capitalize font-semibold">{trRole(user?.role || '')}</span>
          </p>
          <p className="flex items-center gap-2">
            <span>
              {t.shared.emailLabel} {user?.email} ({user?.email_verified ? t.ownerDash.verifiedWord : t.ownerDash.unverifiedWord})
            </span>
            {!user?.email_verified && (
              <button type="button" onClick={requestEmailVerify} className="text-blue-700 dark:text-blue-400 underline">
                {t.shared.verifyEmailLink}
              </button>
            )}
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">{t.auth.fullName}</label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">{t.shared.phoneLabel}</label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">{t.shared.bioLabel}</label>
          <textarea
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">{t.shared.skillsLabel}</label>
          <input
            type="text"
            value={skillsText}
            onChange={(e) => setSkillsText(e.target.value)}
            placeholder={t.shared.skillsPlaceholder}
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">{t.shared.themeLabel}</label>
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value === 'dark' ? 'dark' : 'light')}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="light">{t.common.lightMode}</option>
              <option value="dark">{t.common.darkMode}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{t.shared.languageLabel}</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value === 'bn' ? 'bn' : 'en')}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="en">{t.common.english}</option>
              <option value="bn">{t.common.bengali}</option>
            </select>
          </div>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
        >
          <Check className="w-4 h-4" />
          {t.shared.saveProfileBtn}
        </button>
      </form>

      <form
        onSubmit={handleChangePassword}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 h-fit"
      >
        <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.shared.securityPasswordTitle}</h2>
        <div>
          <label className="block text-xs font-semibold mb-1">{t.shared.currentPasswordLabel}</label>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">{t.shared.newPasswordLabel}</label>
          <input
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          {t.shared.updatePasswordBtn}
        </button>
      </form>
    </div>
  );
}
