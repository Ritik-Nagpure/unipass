import React, { useEffect, useState } from 'react';
import { api } from '../../shared/api';
import { useTheme } from '../../shared/theme';

export function AuthPage() {
  const { dark, toggle } = useTheme();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loginAs, setLoginAs] = useState<'user' | 'admin'>('user');
  const [registerRole, setRegisterRole] = useState<'user' | 'admin'>('user');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [providers, setProviders] = useState({ google: true, github: true });
  const [loading, setLoading] = useState(false);

  const params = new URLSearchParams(
    typeof window !== 'undefined' ? window.location.search : ''
  );
  const returnTo = params.get('returnTo') || '/dashboard';
  const [error, setError] = useState(params.get('error') || '');

  useEffect(() => {
    api
      .get('/auth/providers')
      .then((res) => {
        if (res.data) setProviders(res.data);
      })
      .catch(() => undefined);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await api.post('/auth/login', {
          email,
          password,
          loginAs,
          ...(mfaRequired ? { mfaCode } : {}),
        });
        if (res.data.mfaRequired) {
          setMfaRequired(true);
          setLoading(false);
          return;
        }
      } else {
        await api.post('/auth/register', {
          email,
          password,
          firstName,
          lastName,
          role: registerRole,
        });
      }
      window.location.href = returnTo;
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Authentication failed';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f8f7fc] dark:bg-[#0d0a1a] px-4 py-8">
      <div className="w-full max-w-md bg-white dark:bg-[#130f26] border border-violet-200/80 dark:border-violet-500/25 rounded-2xl shadow-lg shadow-violet-500/5 p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">UniPass</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {mode === 'login' ? 'Sign in to your account' : 'Create your UniPass identity'}
            </p>
          </div>
          <button
            type="button"
            onClick={toggle}
            className="text-xs border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {dark ? 'Light' : 'Dark'}
          </button>
        </div>

        {mode === 'login' && (
          <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setLoginAs('user')}
              className={`py-1.5 text-xs font-medium rounded-md ${
                loginAs === 'user'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              User Login
            </button>
            <button
              type="button"
              onClick={() => setLoginAs('admin')}
              className={`py-1.5 text-xs font-medium rounded-md ${
                loginAs === 'admin'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Admin Login
            </button>
          </div>
        )}

        {(providers.google || providers.github) && (
          <>
            <div className="grid grid-cols-2 gap-3">
              {providers.google && (
                <a
                  href={`/api/auth/google?returnTo=${encodeURIComponent(returnTo)}`}
                  className="flex items-center justify-center gap-2 border border-slate-300 dark:border-slate-700 rounded-lg py-2 px-3 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Google
                </a>
              )}
              {providers.github && (
                <a
                  href={`/api/auth/github?returnTo=${encodeURIComponent(returnTo)}`}
                  className="flex items-center justify-center gap-2 border border-slate-300 dark:border-slate-700 rounded-lg py-2 px-3 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  GitHub
                </a>
              )}
            </div>

            <div className="relative flex items-center">
              <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
              <span className="mx-3 text-xs text-slate-400 uppercase">or</span>
              <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
            </div>
          </>
        )}

        {error && (
          <div className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-sm rounded-lg p-3">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'register' && (
            <>
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setRegisterRole('user')}
                  className={`py-1.5 text-xs font-medium rounded-md ${
                    registerRole === 'user'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Register as User
                </button>
                <button
                  type="button"
                  onClick={() => setRegisterRole('admin')}
                  className={`py-1.5 text-xs font-medium rounded-md ${
                    registerRole === 'admin'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Register as Admin
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="First name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white rounded-lg px-3 py-2 text-sm"
                  required
                />
                <input
                  type="text"
                  placeholder="Last name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white rounded-lg px-3 py-2 text-sm"
                  required
                />
              </div>
            </>
          )}

          <input
            type="email"
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white rounded-lg px-3 py-2 text-sm"
            required
          />

          <input
            type="password"
            placeholder="Password (min 8 characters)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white rounded-lg px-3 py-2 text-sm"
            required
          />

          {mfaRequired && (
            <input
              type="text"
              placeholder="6-digit MFA code"
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
              className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white rounded-lg px-3 py-2 text-sm"
              required
            />
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-violet-600 hover:bg-violet-700 text-white rounded-lg py-2.5 text-sm font-medium transition-colors disabled:opacity-50"
          >
            {loading
              ? 'Please wait...'
              : mode === 'login'
                ? loginAs === 'admin'
                  ? 'Sign In as Admin'
                  : 'Sign In'
                : 'Create Account'}
          </button>
        </form>

        <div className="text-center text-sm text-slate-600 dark:text-slate-400">
          {mode === 'login' ? (
            <>
              Don&apos;t have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className="text-slate-900 dark:text-white font-medium underline"
              >
                Sign up
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className="text-slate-900 dark:text-white font-medium underline"
              >
                Sign in
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
