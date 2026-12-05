import { createRoute, redirect } from '@tanstack/react-router';
import { authenticatedRoute } from './_authenticated';

export const mfaRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/multi-factor-auth',
  beforeLoad: () => {
    throw redirect({ to: '/dashboard' });
  },
  component: () => null,
});
