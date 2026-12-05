import { createRoute, redirect } from '@tanstack/react-router';
import { authenticatedRoute } from './_authenticated';

export const settingsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/settings',
  beforeLoad: () => {
    throw redirect({ to: '/dashboard' });
  },
  component: () => null,
});
