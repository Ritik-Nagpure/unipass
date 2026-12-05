import { createRoute, isRedirect, redirect } from '@tanstack/react-router';
import { rootRoute } from './__root';
import { api } from '../app/shared/api';

export const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: async () => {
    try {
      const res = await api.get('/auth/me');
      if (res.data?.user?.id) {
        throw redirect({ to: '/dashboard' });
      }
    } catch (err) {
      if (isRedirect(err)) throw err;
    }
    throw redirect({ to: '/auth' });
  },
  component: () => null,
});
