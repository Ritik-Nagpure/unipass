import { createRoute, redirect } from '@tanstack/react-router';
import { rootRoute } from './__root';
import { AuthPage } from '../app/features/auth/auth';
import { api } from '../app/shared/api';

export const authRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/auth',
  beforeLoad: async () => {
    try {
      await api.get('/auth/me');
      throw redirect({ to: '/dashboard' });
    } catch (err) {
      if (err && typeof err === 'object' && 'to' in err) throw err;
    }
  },
  component: () => <AuthPage />,
});
