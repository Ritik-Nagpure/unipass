import { createRoute, isRedirect, Outlet, redirect } from '@tanstack/react-router';
import { rootRoute } from './__root';
import { api } from '../app/shared/api';

export const authenticatedRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_authenticated',
  beforeLoad: async () => {
    try {
      const res = await api.get('/auth/me');
      if (!res.data?.user?.id) {
        throw redirect({ to: '/auth' });
      }
    } catch (err) {
      if (isRedirect(err)) throw err;
      throw redirect({ to: '/auth' });
    }
  },
  component: () => <Outlet />,
});
