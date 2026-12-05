import { createRoute, Outlet, redirect } from '@tanstack/react-router';
import { rootRoute } from './__root';
import { api } from '../app/shared/api';

export const authenticatedRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_authenticated',
  beforeLoad: async () => {
    try {
      await api.get('/auth/me');
    } catch {
      throw redirect({ to: '/auth' });
    }
  },
  component: () => <Outlet />,
});
