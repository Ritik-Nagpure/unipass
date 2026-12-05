import { Outlet, createRootRoute, Navigate } from '@tanstack/react-router';

function MainApp() {
  return (
    <div className="min-h-screen w-screen bg-[#f8f7fc] dark:bg-[#0d0a1a] text-slate-900 dark:text-slate-100 overflow-y-auto no-scrollbar">
      <Outlet />
    </div>
  );
}

export function PendingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f8f7fc] dark:bg-[#0d0a1a] text-slate-600 dark:text-slate-300 text-sm">
      Loading UniPass...
    </div>
  );
}

export function NotFoundScreen() {
  return <Navigate to="/" replace />;
}

export function ErrorScreen({ error }: { error: Error }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f8f7fc] dark:bg-[#0d0a1a] p-6">
      <div className="max-w-md w-full bg-white dark:bg-[#130f26] border border-red-300 dark:border-red-500/30 rounded-2xl p-6 space-y-3">
        <h2 className="text-lg font-bold text-red-600 dark:text-red-400">Something went wrong</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">{error.message}</p>
        <a
          href="/auth"
          className="inline-block text-sm bg-violet-600 text-white rounded-lg px-4 py-2"
        >
          Go to Sign In
        </a>
      </div>
    </div>
  );
}

export const rootRoute = createRootRoute({
  component: MainApp,
});
