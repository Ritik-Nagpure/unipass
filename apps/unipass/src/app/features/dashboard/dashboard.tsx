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

  const loadAll = async () => {
    const [meRes, clientsRes, consentsRes, sessionsRes, orgsRes, myRolesRes] = await Promise.all([
      api.get('/auth/me'),
      api.get('/clients'),
      api.get('/consents'),
      api.get('/sessions'),
      api.get('/organizations'),
      api.get('/rbac/my-roles'),
    ]);
    setUser(meRes.data.user);
    setFirstName(meRes.data.user?.firstName || '');
    setLastName(meRes.data.user?.lastName || '');
    setClients(clientsRes.data.clients);
    setConsents(consentsRes.data.consents);
    setSessions(sessionsRes.data.sessions);
    setOrgs(orgsRes.data.organizations);
    setMyRoles(myRolesRes.data.roles);
    if (meRes.data.user?.role === 'admin') {
      const [statsRes, usersRes, rolesRes] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/users'),
        api.get('/rbac/roles'),
      ]);
      setAdminStats(statsRes.data.stats);
      setAdminUsers(usersRes.data.users);
      setAllRoles(rolesRes.data.roles);
    }
  };

  useEffect(() => {
    loadAll().catch(() => {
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

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">UniPass</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {user?.email} {user?.role === 'admin' && '· Admin'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={toggle}
            className="text-sm border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {dark ? 'Light' : 'Dark'}
          </button>
          <button
            onClick={handleLogout}
            className="text-sm border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Sign out
          </button>
        </div>
      </header>

      <div className="max-w-5xl mx-auto p-6 space-y-6">
        <nav className="flex gap-2 border-b border-slate-200 pb-2">
          {(
            [
              ['apps', 'OAuth Apps'],
              ['consents', 'Connected Apps'],
              ['sessions', 'Sessions'],
              ['profile', 'Profile'],
              ['security', 'Security & MFA'],
              ['orgs', 'Organizations'],
              ...(user?.role === 'admin' ? ([['admin', 'Admin']] as const) : []),
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 text-sm rounded-lg font-medium ${
                tab === key
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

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
            <form
              onSubmit={handleCreateApp}
              className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
            >
              <h2 className="font-semibold">Register OAuth Application</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Application Name"
                  value={newAppName}
                  onChange={(e) => setNewAppName(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  required
                />
                <input
                  type="url"
                  placeholder="Redirect URI (e.g. https://app.example.com/callback)"
                  value={newRedirectUri}
                  onChange={(e) => setNewRedirectUri(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  required
                />
              </div>
              <button
                type="submit"
                className="bg-slate-900 text-white rounded-lg px-4 py-2 text-sm font-medium hover:bg-slate-800"
              >
                Create Application
              </button>
            </form>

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
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <h2 className="font-semibold">Multi-Factor Authentication (TOTP)</h2>
            <p className="text-sm text-slate-600">
              Status: {user?.mfaEnabled ? 'Enabled' : 'Disabled'}
            </p>
            {user?.mfaEnabled ? (
              <button
                onClick={handleDisableMfa}
                className="text-sm border border-red-300 text-red-700 rounded-lg px-4 py-2 hover:bg-red-50"
              >
                Disable MFA
              </button>
            ) : (
              <button
                onClick={handleEnableMfa}
                className="text-sm bg-slate-900 text-white rounded-lg px-4 py-2 hover:bg-slate-800"
              >
                Enable MFA
              </button>
            )}
            {mfaSetup && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1">
                <p className="font-semibold">Add this secret to your authenticator app:</p>
                <code>{mfaSetup.secret}</code>
              </div>
            )}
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
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center justify-between"
                >
                  <div>
                    <p className="font-medium text-sm">{u.email}</p>
                    <p className="text-xs text-slate-500">
                      Role: {u.role} · Status: {u.status}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
