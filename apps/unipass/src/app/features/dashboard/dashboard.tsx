import React, { useEffect, useState } from 'react';
import { api, OAuthClient, User } from '../../shared/api';
import { useTheme } from '../../shared/theme';

type Tab = 'apps' | 'consents' | 'sessions' | 'profile' | 'security' | 'orgs' | 'admin';

export default function Dashboard() {
  const { dark, toggle } = useTheme();
  const [tab, setTab] = useState<Tab>('apps');
  const [user, setUser] = useState<User | null>(null);
  const [clients, setClients] = useState<OAuthClient[]>([]);
  const [consents, setConsents] = useState<Array<{ id: string; clientId: string; clientName?: string; scopes: string[]; grantedAt: string }>>([]);
  const [sessions, setSessions] = useState<Array<{ id: string; ipAddress?: string; userAgent?: string; isCurrent: boolean; lastActiveAt: string }>>([]);
  const [orgs, setOrgs] = useState<Array<{ id: string; name: string; slug: string; role: string }>>([]);
  const [newAppName, setNewAppName] = useState('');
  const [newRedirectUri, setNewRedirectUri] = useState('');
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [mfaSetup, setMfaSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgSlug, setNewOrgSlug] = useState('');
  const [adminStats, setAdminStats] = useState<{ users: number; clients: number; sessions: number; organizations: number } | null>(null);
  const [adminUsers, setAdminUsers] = useState<Array<{ id: string; email: string; role: string; status: string }>>([]);
  const [myRoles, setMyRoles] = useState<Array<{ id: string; name: string; clientId?: string | null; permissions: string[] }>>([]);
  const [allRoles, setAllRoles] = useState<Array<{ id: string; name: string; clientId?: string | null; permissions: string[] }>>([]);
  const [roleName, setRoleName] = useState('');
  const [rolePerms, setRolePerms] = useState('');
  const [assignUserId, setAssignUserId] = useState('');
  const [assignRoleId, setAssignRoleId] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMessage, setPwMessage] = useState('');

  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    const [meRes, clientsRes, consentsRes, sessionsRes, orgsRes, myRolesRes] = await Promise.all([
      api.get('/auth/me'),
      api.get('/clients'),
      api.get('/consents'),
      api.get('/sessions'),
      api.get('/organizations'),
      api.get('/rbac/my-roles'),
    ]);
    if (!meRes.data?.user?.id) {
      throw new Error('Unauthorized');
    }
    setUser(meRes.data.user);
    setFirstName(meRes.data.user?.firstName || '');
    setLastName(meRes.data.user?.lastName || '');
    setClients(Array.isArray(clientsRes.data?.clients) ? clientsRes.data.clients : []);
    setConsents(Array.isArray(consentsRes.data?.consents) ? consentsRes.data.consents : []);
    setSessions(Array.isArray(sessionsRes.data?.sessions) ? sessionsRes.data.sessions : []);
    setOrgs(Array.isArray(orgsRes.data?.organizations) ? orgsRes.data.organizations : []);
    setMyRoles(Array.isArray(myRolesRes.data?.roles) ? myRolesRes.data.roles : []);
    if (meRes.data.user?.role === 'admin') {
      const [statsRes, usersRes, rolesRes] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/users'),
        api.get('/rbac/roles'),
      ]);
      setAdminStats(statsRes.data?.stats || null);
      setAdminUsers(Array.isArray(usersRes.data?.users) ? usersRes.data.users : []);
      setAllRoles(Array.isArray(rolesRes.data?.roles) ? rolesRes.data.roles : []);
    }
  };

  useEffect(() => {
    loadAll()
      .then(() => setLoading(false))
      .catch(() => {
        window.location.href = '/auth';
      });
  }, []);

  const handleCreateApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.post('/clients', {
      name: newAppName,
      redirectUris: [newRedirectUri],
    });
    setCreatedSecret(res.data.clientSecret || null);
    setNewAppName('');
    setNewRedirectUri('');
    await loadAll();
  };

  const handleDeleteApp = async (id: string) => {
    await api.delete(`/clients/${id}`);
    await loadAll();
  };

  const handleRotateSecret = async (id: string) => {
    const res = await api.post(`/clients/${id}/rotate-secret`);
    setCreatedSecret(res.data.clientSecret);
  };

  const handleRevokeConsent = async (id: string) => {
    await api.delete(`/consents/${id}`);
    await loadAll();
  };

  const handleRevokeSession = async (id: string) => {
    await api.delete(`/sessions/${id}`);
    await loadAll();
  };

  const handleEnableMfa = async () => {
    const res = await api.post('/users/mfa/setup');
    setMfaSetup(res.data);
    await loadAll();
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/users/mfa/verify', { code: mfaCode });
    setMfaCode('');
    setMfaSetup(null);
    await loadAll();
  };

  const handleDisableMfa = async () => {
    await api.post('/users/mfa/disable');
    setMfaSetup(null);
    await loadAll();
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/organizations', { name: newOrgName, slug: newOrgSlug });
    setNewOrgName('');
    setNewOrgSlug('');
    await loadAll();
  };

  const handleLogout = async () => {
    await api.post('/auth/logout');
    window.location.href = '/auth';
  };

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8f7fc] dark:bg-[#0d0a1a] text-slate-600 dark:text-slate-300 text-sm">
        Loading dashboard...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#f8f7fc] dark:bg-[#0d0a1a] text-slate-900 dark:text-slate-100">
      {/* Mobile Top Bar */}
      <header className="lg:hidden bg-white dark:bg-[#130f26] border-b border-violet-200/70 dark:border-violet-500/20 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-violet-600 flex items-center justify-center text-white font-bold text-sm">
            U
          </div>
          <span className="font-bold text-lg">UniPass</span>
        </div>
        <button
          onClick={() => setMobileMenuOpen((o) => !o)}
          className="text-sm border border-violet-200 dark:border-violet-500/30 rounded-lg px-3 py-1.5"
        >
          Menu
        </button>
      </header>

      {/* Sidebar */}
      <aside
        className={`${
          mobileMenuOpen ? 'flex' : 'hidden'
        } lg:flex flex-col w-full lg:w-64 shrink-0 bg-white dark:bg-[#130f26] border-b lg:border-b-0 lg:border-r border-violet-200/70 dark:border-violet-500/20 p-4 justify-between`}
      >
        <div className="space-y-6">
          <div className="hidden lg:flex items-center gap-2.5 px-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-purple-700 flex items-center justify-center text-white font-bold">
              U
            </div>
            <div>
              <h1 className="text-lg font-bold leading-none">UniPass</h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Identity &amp; Auth
              </p>
            </div>
          </div>

          <nav className="flex flex-col gap-1">
            {(
              [
                ['apps', 'Applications'],
                ['consents', 'Connected Apps & Roles'],
                ['sessions', 'Sessions'],
                ['profile', 'Profile & Settings'],
                ['security', 'MFA & Security'],
                ['orgs', 'Organizations'],
                ...(user?.role === 'admin' ? ([['admin', 'Admin Console']] as const) : []),
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => {
                  setTab(key);
                  setMobileMenuOpen(false);
                }}
                className={`text-left px-3 py-2 text-sm rounded-lg font-medium transition-colors ${
                  tab === key
                    ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-sm shadow-violet-500/25'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-violet-50 dark:hover:bg-violet-500/10'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>

        <div className="pt-4 mt-4 border-t border-violet-200/70 dark:border-violet-500/20 space-y-2">
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate px-2">
            {user?.email} {user?.role === 'admin' && '· Admin'}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={toggle}
              className="text-xs border border-violet-200 dark:border-violet-500/30 rounded-lg px-2.5 py-1.5 hover:bg-violet-50 dark:hover:bg-violet-500/10"
            >
              {dark ? 'Light' : 'Dark'}
            </button>
            <button
              onClick={handleLogout}
              className="text-xs border border-violet-200 dark:border-violet-500/30 rounded-lg px-2.5 py-1.5 hover:bg-violet-50 dark:hover:bg-violet-500/10"
            >
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">

        {createdSecret && (
          <div className="bg-amber-50 border border-amber-300 rounded-lg p-4 text-sm">
            <p className="font-semibold text-amber-900">
              Copy your Client Secret now (shown only once):
            </p>
            <code className="block mt-1 bg-white p-2 rounded border border-amber-200 break-all">
              {createdSecret}
            </code>
          </div>
        )}

        {tab === 'apps' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form
                onSubmit={handleCreateApp}
                className="bg-white dark:bg-[#130f26] border border-violet-200/80 dark:border-violet-500/25 rounded-2xl p-5 space-y-4"
              >
                <h2 className="font-semibold text-base">Register New Application</h2>
                <div className="space-y-3">
                  <input
                    type="text"
                    placeholder="Application Name"
                    value={newAppName}
                    onChange={(e) => setNewAppName(e.target.value)}
                    className="w-full border border-violet-200 dark:border-violet-500/30 bg-white dark:bg-[#0d0a1a] rounded-lg px-3 py-2 text-sm"
                    required
                  />
                  <input
                    type="url"
                    placeholder="Redirect URI (e.g. https://myapp.com/callback)"
                    value={newRedirectUri}
                    onChange={(e) => setNewRedirectUri(e.target.value)}
                    className="w-full border border-violet-200 dark:border-violet-500/30 bg-white dark:bg-[#0d0a1a] rounded-lg px-3 py-2 text-sm"
                    required
                  />
                </div>
                <button
                  type="submit"
                  className="w-full bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white rounded-lg px-4 py-2.5 text-sm font-medium"
                >
                  Register &amp; Generate
                </button>
              </form>

              <div className="bg-white dark:bg-[#130f26] border border-violet-200/80 dark:border-violet-500/25 rounded-2xl p-5 space-y-3">
                <h2 className="font-semibold text-base">OIDC &amp; OAuth2 Endpoints</h2>
                <div className="space-y-2 text-xs">
                  <div>
                    <p className="text-slate-500 dark:text-slate-400 mb-1">OIDC Discovery</p>
                    <code className="block bg-slate-100 dark:bg-[#0d0a1a] border border-violet-200/60 dark:border-violet-500/20 rounded-lg px-3 py-2 break-all">
                      {window.location.origin}/.well-known/openid-configuration
                    </code>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400 mb-1">JWKS URI</p>
                    <code className="block bg-slate-100 dark:bg-[#0d0a1a] border border-violet-200/60 dark:border-violet-500/20 rounded-lg px-3 py-2 break-all">
                      {window.location.origin}/.well-known/jwks.json
                    </code>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {clients.length === 0 ? (
                <p className="text-sm text-slate-500">No applications registered yet.</p>
              ) : (
                clients.map((c) => (
                  <div
                    key={c.id}
                    className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <h3 className="font-semibold">{c.name}</h3>
                      <p className="text-xs text-slate-500">
                        Client ID: <code>{c.clientId}</code>
                      </p>
                      <p className="text-xs text-slate-500">
                        Redirect URIs: {c.redirectUris.join(', ')}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleRotateSecret(c.id)}
                        className="text-xs border border-slate-300 rounded-lg px-3 py-1.5 hover:bg-slate-100"
                      >
                        Rotate Secret
                      </button>
                      <button
                        onClick={() => handleDeleteApp(c.id)}
                        className="text-xs border border-red-300 text-red-700 rounded-lg px-3 py-1.5 hover:bg-red-50"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'consents' && (
          <div className="space-y-6">
            <div className="space-y-3">
              <h2 className="font-semibold">Connected Applications</h2>
              {consents.length === 0 ? (
                <p className="text-sm text-slate-500">No connected applications.</p>
              ) : (
                consents.map((c) => (
                  <div
                    key={c.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center justify-between"
                  >
                    <div>
                      <p className="font-semibold">{c.clientName || c.clientId}</p>
                      <p className="text-xs text-slate-500">Scopes: {c.scopes.join(', ')}</p>
                    </div>
                    <button
                      onClick={() => handleRevokeConsent(c.id)}
                      className="text-xs border border-red-300 text-red-700 rounded-lg px-3 py-1.5 hover:bg-red-50"
                    >
                      Remove Access
                    </button>
                  </div>
                ))
              )}
            </div>
            <div className="space-y-3">
              <h2 className="font-semibold">My Assigned Roles</h2>
              {myRoles.length === 0 ? (
                <p className="text-sm text-slate-500">No roles assigned.</p>
              ) : (
                myRoles.map((r) => (
                  <div
                    key={r.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center justify-between"
                  >
                    <div>
                      <p className="font-semibold">{r.name}</p>
                      <p className="text-xs text-slate-500">
                        Permissions: {r.permissions.join(', ') || 'none'}
                      </p>
                    </div>
                    <button
                      onClick={async () => {
                        await api.delete(`/rbac/my-roles/${r.id}`);
                        await loadAll();
                      }}
                      className="text-xs border border-red-300 text-red-700 rounded-lg px-3 py-1.5 hover:bg-red-50"
                    >
                      Remove Role
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'sessions' && (
          <div className="space-y-3">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between"
              >
                <div>
                  <p className="text-sm font-medium">
                    {s.ipAddress || 'Unknown IP'} {s.isCurrent && '(Current)'}
                  </p>
                  <p className="text-xs text-slate-500 truncate max-w-lg">{s.userAgent}</p>
                </div>
                {!s.isCurrent && (
                  <button
                    onClick={() => handleRevokeSession(s.id)}
                    className="text-xs border border-red-300 text-red-700 rounded-lg px-3 py-1.5 hover:bg-red-50"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === 'profile' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.patch('/users/profile', { firstName, lastName });
              await loadAll();
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 max-w-lg"
          >
            <h2 className="font-semibold">Edit Profile</h2>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="First name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Last name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-lg px-4 py-2 text-sm font-medium"
            >
              Save Profile
            </button>
          </form>
        )}

        {tab === 'security' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#130f26] border border-violet-200/80 dark:border-violet-500/25 rounded-2xl p-5 space-y-4">
              <h2 className="font-semibold">Multi-Factor Authentication (TOTP)</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Status:{' '}
                <span className={user?.mfaEnabled ? 'text-emerald-500 font-medium' : ''}>
                  {user?.mfaEnabled ? 'Active' : 'Disabled'}
                </span>
              </p>
              {user?.mfaEnabled ? (
                <button
                  onClick={handleDisableMfa}
                  className="text-sm border border-red-300 dark:border-red-500/40 text-red-600 dark:text-red-400 rounded-lg px-4 py-2 hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  Disable MFA
                </button>
              ) : (
                <button
                  onClick={handleEnableMfa}
                  className="text-sm bg-gradient-to-r from-violet-600 to-purple-600 text-white rounded-lg px-4 py-2"
                >
                  Setup New Method
                </button>
              )}
              {mfaSetup && (
                <div className="bg-slate-50 dark:bg-[#0d0a1a] border border-violet-200 dark:border-violet-500/20 rounded-lg p-3 text-xs space-y-1">
                  <p className="font-semibold">Add this secret to your authenticator app:</p>
                  <code className="break-all">{mfaSetup.secret}</code>
                  <form onSubmit={handleVerifyMfa} className="pt-2 flex gap-2">
                    <input
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      placeholder="6-digit code"
                      required
                      className="flex-1 border border-violet-200 dark:border-violet-500/30 bg-white dark:bg-[#130f26] rounded-lg px-3 py-2"
                    />
                    <button type="submit" className="bg-violet-600 text-white rounded-lg px-3 py-2">
                      Verify
                    </button>
                  </form>
                </div>
              )}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPwMessage('');
                await api.post('/users/password', { currentPassword, newPassword });
                setCurrentPassword('');
                setNewPassword('');
                setPwMessage('Password updated.');
              }}
              className="bg-white dark:bg-[#130f26] border border-violet-200/80 dark:border-violet-500/25 rounded-2xl p-5 space-y-3"
            >
              <h2 className="font-semibold">Change Password</h2>
              <input
                type="password"
                placeholder="Current Password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full border border-violet-200 dark:border-violet-500/30 bg-white dark:bg-[#0d0a1a] rounded-lg px-3 py-2 text-sm"
              />
              <input
                type="password"
                placeholder="New Password (min 8 chars)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full border border-violet-200 dark:border-violet-500/30 bg-white dark:bg-[#0d0a1a] rounded-lg px-3 py-2 text-sm"
                required
              />
              {pwMessage && <p className="text-xs text-emerald-500">{pwMessage}</p>}
              <button
                type="submit"
                className="bg-gradient-to-r from-violet-600 to-purple-600 text-white rounded-lg px-4 py-2 text-sm font-medium"
              >
                Update Password
              </button>
            </form>
          </div>
        )}

        {tab === 'orgs' && (
          <div className="space-y-4">
            <form
              onSubmit={handleCreateOrg}
              className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
            >
              <h2 className="font-semibold">Create Organization</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Organization Name"
                  value={newOrgName}
                  onChange={(e) => setNewOrgName(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  required
                />
                <input
                  type="text"
                  placeholder="Slug (e.g. my-org)"
                  value={newOrgSlug}
                  onChange={(e) => setNewOrgSlug(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  required
                />
              </div>
              <button
                type="submit"
                className="bg-slate-900 text-white rounded-lg px-4 py-2 text-sm font-medium hover:bg-slate-800"
              >
                Create Organization
              </button>
            </form>

            <div className="space-y-2">
              {orgs.map((o) => (
                <div
                  key={o.id}
                  className="bg-white border border-slate-200 rounded-xl p-4 flex justify-between"
                >
                  <div>
                    <p className="font-semibold">{o.name}</p>
                    <p className="text-xs text-slate-500">/{o.slug}</p>
                  </div>
                  <span className="text-xs bg-slate-100 px-2 py-1 rounded self-center">
                    {o.role}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'admin' && user?.role === 'admin' && (
          <div className="space-y-4">
            {adminStats && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <p className="text-xs text-slate-500">Users</p>
                  <p className="text-2xl font-bold">{adminStats.users}</p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <p className="text-xs text-slate-500">OAuth Apps</p>
                  <p className="text-2xl font-bold">{adminStats.clients}</p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <p className="text-xs text-slate-500">Sessions</p>
                  <p className="text-2xl font-bold">{adminStats.sessions}</p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <p className="text-xs text-slate-500">Organizations</p>
                  <p className="text-2xl font-bold">{adminStats.organizations}</p>
                </div>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await api.post('/rbac/roles', {
                    name: roleName,
                    permissions: rolePerms.split(',').map((s) => s.trim()).filter(Boolean),
                  });
                  setRoleName('');
                  setRolePerms('');
                  await loadAll();
                }}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
              >
                <h3 className="font-semibold text-sm">Create RBAC Role</h3>
                <input
                  type="text"
                  placeholder="Role name (e.g. editor)"
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg px-3 py-2 text-sm"
                  required
                />
                <input
                  type="text"
                  placeholder="Permissions (comma-separated)"
                  value={rolePerms}
                  onChange={(e) => setRolePerms(e.target.value)}
                  className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-lg px-4 py-2 text-sm font-medium"
                >
                  Create Role
                </button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await api.post('/rbac/assign', { userId: assignUserId, roleId: assignRoleId });
                  setAssignUserId('');
                  setAssignRoleId('');
                  await loadAll();
                }}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
              >
                <h3 className="font-semibold text-sm">Assign User to Role</h3>
                <select
                  value={assignUserId}
                  onChange={(e) => setAssignUserId(e.target.value)}
                  className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg px-3 py-2 text-sm"
                  required
                >
                  <option value="">Select user...</option>
                  {adminUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.email}
                    </option>
                  ))}
                </select>
                <select
                  value={assignRoleId}
                  onChange={(e) => setAssignRoleId(e.target.value)}
                  className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg px-3 py-2 text-sm"
                  required
                >
                  <option value="">Select role...</option>
                  {allRoles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-lg px-4 py-2 text-sm font-medium"
                >
                  Assign Role
                </button>
              </form>
            </div>

            <div className="space-y-2">
              {adminUsers.map((u) => (
                <div
                  key={u.id}
                  className="bg-white dark:bg-[#130f26] border border-violet-200/80 dark:border-violet-500/25 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-medium text-sm">{u.email}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Role: {u.role} · Status: {u.status}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={async () => {
                        await api.patch(`/admin/users/${u.id}/role`, {
                          role: u.role === 'admin' ? 'user' : 'admin',
                        });
                        await loadAll();
                      }}
                      className="text-xs border border-violet-200 dark:border-violet-500/30 rounded-lg px-3 py-1.5 hover:bg-violet-50 dark:hover:bg-violet-500/10"
                    >
                      Make {u.role === 'admin' ? 'User' : 'Admin'}
                    </button>
                    <button
                      onClick={async () => {
                        await api.patch(`/admin/users/${u.id}/status`, {
                          status: u.status === 'active' ? 'suspended' : 'active',
                        });
                        await loadAll();
                      }}
                      className="text-xs border border-red-300 dark:border-red-500/40 text-red-600 dark:text-red-400 rounded-lg px-3 py-1.5 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      {u.status === 'active' ? 'Suspend' : 'Activate'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
