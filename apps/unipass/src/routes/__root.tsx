import { Outlet, createRootRoute } from '@tanstack/react-router';

function MainApp() {
  return (
    <div className="min-h-screen w-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-y-auto no-scrollbar">
      <Outlet />
    </div>
  );
}

export const rootRoute = createRootRoute({
  component: MainApp,
});
