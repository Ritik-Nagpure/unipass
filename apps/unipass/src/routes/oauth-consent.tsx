import { createRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { authenticatedRoute } from './_authenticated';
import { api } from '../app/shared/api';

function OAuthConsentPage() {
  const params = new URLSearchParams(window.location.search);
  const clientId = params.get('client_id') || '';
  const clientName = params.get('client_name') || clientId;
  const redirectUri = params.get('redirect_uri') || '';
  const scope = params.get('scope') || 'openid profile email';
  const state = params.get('state') || undefined;
  const codeChallenge = params.get('code_challenge') || undefined;
  const codeChallengeMethod = params.get('code_challenge_method') || undefined;
  const nonce = params.get('nonce') || undefined;

  const [loading, setLoading] = useState(false);

  const respond = async (approved: boolean) => {
    setLoading(true);
    try {
      const res = await api.post('/oauth/consent', {
        clientId,
        redirectUri,
        scope,
        state,
        codeChallenge,
        codeChallengeMethod,
        nonce,
        approved,
      });
      window.location.href = res.data.redirectUrl;
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          Authorize {clientName}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          This application is requesting access to your UniPass account with the following scopes:
        </p>
        <ul className="list-disc list-inside text-sm text-slate-700 dark:text-slate-300 space-y-1">
          {scope.split(/\s+/).filter(Boolean).map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => respond(false)}
            className="border border-slate-300 dark:border-slate-700 rounded-lg py-2 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Deny
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => respond(true)}
            className="bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-lg py-2 text-sm font-medium hover:bg-slate-800 dark:hover:bg-slate-200"
          >
            Allow
          </button>
        </div>
      </div>
    </div>
  );
}

export const oauthConsentRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/oauth-consent',
  component: OAuthConsentPage,
});
