import { createRoute, redirect } from '@tanstack/react-router';
import { authenticatedRoute } from './_authenticated';

export const homeRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/home',
  beforeLoad: () => {
    throw redirect({ to: '/dashboard' });
  },
  component: () => null,
});
