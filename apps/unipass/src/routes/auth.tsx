import { createRoute, isRedirect, redirect } from '@tanstack/react-router';
import { rootRoute } from './__root';
import { AuthPage } from '../app/features/auth/auth';
import { api } from '../app/shared/api';

export const authRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/auth',
  beforeLoad: async () => {
    try {
      const res = await api.get('/auth/me');
      if (res.data?.user?.id) {
        throw redirect({ to: '/dashboard' });
      }
    } catch (err) {
      if (isRedirect(err)) throw err;
    }
  },
  component: () => <AuthPage />,
});
