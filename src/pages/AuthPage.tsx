import React, { useEffect, useState } from 'react';
import { KeyRound, Lock, ShieldAlert, Smartphone } from 'lucide-react';
import { TaskEarnLogo } from '../components/Logo';
import { useToast } from '../components/Toast';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { apiRequest, ApiError } from '../services/api';

interface AuthPageProps {
  initialMode?: 'login' | 'register' | 'owner';
  onAuthenticated: () => void;
}

export function AuthPage({ initialMode = 'login', onAuthenticated }: AuthPageProps) {
  const { login, register, claimOwner } = useAuth();
  const { t, trApiMessage } = useLanguage();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'login' | 'register' | 'otp' | 'forgot' | 'owner'>(initialMode);
  const [ownerClaimed, setOwnerClaimed] = useState<boolean>(true);
  const [requiresEnvPasscode, setRequiresEnvPasscode] = useState<boolean>(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'worker' | 'client'>('worker');
  const [referralCode, setReferralCode] = useState('');
  const [setupPasscode, setSetupPasscode] = useState('');
  const [otpPhone, setOtpPhone] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTab(initialMode);
  }, [initialMode]);

  useEffect(() => {
    apiRequest<{ ownerClaimed: boolean; requiresEnvPasscode: boolean }>('/api/auth/bootstrap-status')
      .then((res) => {
        setOwnerClaimed(res.ownerClaimed);
        setRequiresEnvPasscode(res.requiresEnvPasscode);
      })
      .catch(() => {});
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await login(email, password);
      showToast(t.messages.signedInSuccess, 'success');
      onAuthenticated();
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.signInFailed) : t.messages.signInFailed,
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await register({ email, password, fullName, phone, role, referralCode });
      showToast(t.messages.accountCreated, 'success');
      onAuthenticated();
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.registrationFailed) : t.messages.registrationFailed,
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleOwnerClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await claimOwner({ email, fullName, password, setupPasscode });
      showToast(t.messages.ownerProvisioned, 'success');
      onAuthenticated();
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.ownerSetupFailed) : t.messages.ownerSetupFailed,
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleOtpRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/auth/mobile-otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone: otpPhone }),
      });
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.otpUnavailable) : t.messages.otpUnavailable,
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
    } catch (err) {
      showToast(
        err instanceof ApiError ? trApiMessage(err.message, t.messages.mailUnavailable) : t.messages.mailUnavailable,
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex justify-center">
          <TaskEarnLogo />
        </div>
        <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('login')}
            className={`flex-1 px-3 py-2 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
              tab === 'login'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.nav.login}
          </button>
          <button
            type="button"
            onClick={() => setTab('register')}
            className={`flex-1 px-3 py-2 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
              tab === 'register'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.auth.tabRegister}
          </button>
          <button
            type="button"
            onClick={() => setTab('otp')}
            className={`px-3 py-2 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
              tab === 'otp'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.auth.tabOtp}
          </button>
          {!ownerClaimed && (
            <button
              type="button"
              onClick={() => setTab('owner')}
              className={`px-3 py-2 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
                tab === 'owner'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.auth.tabOwnerSetup}
            </button>
          )}
        </div>

        {tab === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">{t.auth.signInTitle}</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {t.auth.signInSubtitle}
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {t.auth.email}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                placeholder={t.auth.emailPlaceholder}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {t.auth.password}
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                placeholder="••••••••"
              />
            </div>
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => setTab('forgot')}
                className="text-blue-700 dark:text-blue-400 hover:underline"
              >
                {t.auth.forgotPasswordLink}
              </button>
              {!ownerClaimed && (
                <button
                  type="button"
                  onClick={() => setTab('owner')}
                  className="text-slate-600 dark:text-slate-400 hover:underline"
                >
                  {t.auth.firstRunOwnerLink}
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#0F172A] text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50"
            >
              {busy ? t.common.loading : t.auth.submitSignIn}
            </button>
          </form>
        )}

        {tab === 'register' && (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">{t.auth.registerTitle}</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {t.auth.registerSubtitle}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setRole('worker')}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  role === 'worker'
                    ? 'border-[#0F172A] bg-slate-50 dark:border-blue-500 dark:bg-slate-800'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{t.auth.workerLabel}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.auth.workerRole}</p>
              </button>
              <button
                type="button"
                onClick={() => setRole('client')}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  role === 'client'
                    ? 'border-[#0F172A] bg-slate-50 dark:border-blue-500 dark:bg-slate-800'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{t.auth.clientLabel}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.auth.clientRole}</p>
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t.auth.fullName}
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t.auth.email}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t.auth.phone}
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t.auth.phonePlaceholder}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t.auth.passwordMinHint}
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t.auth.referralCode}
                </label>
                <input
                  type="text"
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                  placeholder={t.auth.referralPlaceholder}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#0F172A] text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50"
            >
              {busy ? t.common.loading : t.auth.submitRegister}
            </button>
          </form>
        )}

        {tab === 'otp' && (
          <form onSubmit={handleOtpRequest} className="space-y-4">
            <div className="flex items-start gap-3">
              <Smartphone className="w-5 h-5 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.auth.otpTitle}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {t.auth.otpDesc}
                </p>
              </div>
            </div>
            <input
              type="tel"
              required
              value={otpPhone}
              onChange={(e) => setOtpPhone(e.target.value)}
              placeholder={t.auth.phonePlaceholder}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
            >
              {t.auth.requestOtpBtn}
            </button>
          </form>
        )}

        {tab === 'forgot' && (
          <form onSubmit={handleForgotRequest} className="space-y-4">
            <div className="flex items-start gap-3">
              <KeyRound className="w-5 h-5 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.auth.forgotTitle}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {t.auth.forgotDesc}
                </p>
              </div>
            </div>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t.auth.emailPlaceholder}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
            >
              {t.auth.sendRecoveryBtn}
            </button>
          </form>
        )}

        {tab === 'owner' && (
          <div className="space-y-4">
            {ownerClaimed ? (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center gap-2 text-slate-900 dark:text-white font-semibold text-sm">
                  <Lock className="w-4 h-4" />
                  {t.auth.ownerClaimedTitle}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {t.auth.ownerClaimedDesc}
                </p>
              </div>
            ) : (
              <form onSubmit={handleOwnerClaim} className="space-y-4">
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {t.auth.ownerSetupDesc}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t.auth.ownerFullName}
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t.auth.ownerEmail}
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t.auth.ownerPassword}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                {requiresEnvPasscode && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t.auth.ownerPasscode}
                    </label>
                    <input
                      type="password"
                      required
                      value={setupPasscode}
                      onChange={(e) => setSetupPasscode(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
                >
                  {busy ? t.common.loading : t.auth.claimOwnerBtn}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
