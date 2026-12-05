import { createRoute, redirect } from '@tanstack/react-router';
import { rootRoute } from './__root';
import { api } from '../app/shared/api';

export const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: async () => {
    try {
      await api.get('/auth/me');
    } catch {
      throw redirect({ to: '/auth' });
    }
    throw redirect({ to: '/dashboard' });
  },
  component: () => null,
});
