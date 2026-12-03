import React, { useState } from 'react';
import { CheckCircle2, Mail, ShieldCheck, Wallet } from 'lucide-react';
import { useToast } from '../components/Toast';
import { useLanguage } from '../contexts/LanguageContext';
import { apiRequest, ApiError } from '../services/api';

export function AboutContactPage({ mode = 'about' }: { mode?: 'about' | 'how' }) {
  const { showToast } = useToast();
  const { t, trApiMessage } = useLanguage();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/public/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, subject, message }),
      });
      setSent(true);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
      showToast(t.messages.contactSent, 'success');
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.contactFailed) : t.messages.contactFailed,
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-12">
      <div className="max-w-3xl space-y-3">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {mode === 'how' ? t.aboutPage.howTitle : t.aboutPage.aboutTitle}
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          {t.aboutPage.intro}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2">
          <ShieldCheck className="w-5 h-5 text-blue-700 dark:text-blue-400" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.aboutPage.card1Title}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {t.aboutPage.card1Desc}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2">
          <Wallet className="w-5 h-5 text-blue-700 dark:text-blue-400" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.aboutPage.card2Title}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {t.aboutPage.card2Desc}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2">
          <Mail className="w-5 h-5 text-blue-700 dark:text-blue-400" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.aboutPage.card3Title}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {t.aboutPage.card3Desc}
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 max-w-2xl">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">{t.aboutPage.contactTitle}</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
          {t.aboutPage.contactSub}
        </p>

        {sent ? (
          <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex items-center gap-3 text-sm text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>{t.aboutPage.contactSent}</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t.aboutPage.yourName}</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t.aboutPage.email}</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t.aboutPage.subject}</label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t.aboutPage.message}</label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#0F172A] text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? t.aboutPage.sending : t.aboutPage.sendInquiry}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
