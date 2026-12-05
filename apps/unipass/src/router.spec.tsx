import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { RouterProvider } from '@tanstack/react-router';
import { router } from './router';
import { api } from './app/shared/api';

describe('UniPass Router & Guards', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('redirects / to /auth when unauthenticated', async () => {
    vi.spyOn(api, 'get').mockRejectedValue(new Error('401'));
    await router.navigate({ to: '/' });
    const { container } = render(<RouterProvider router={router} />);
    await waitFor(() => {
      expect(window.location.pathname).toBe('/auth');
    });
    expect(container.textContent).toContain('UniPass');
  });

  it('redirects /dashboard to /auth when unauthenticated', async () => {
    vi.spyOn(api, 'get').mockRejectedValue(new Error('401'));
    const { container } = render(<RouterProvider router={router} />);
    await router.navigate({ to: '/dashboard' });
    await waitFor(() => {
      expect(window.location.pathname).toBe('/auth');
    });
    expect(container.textContent).toContain('Sign In');
  });

  it('redirects /auth to /dashboard when already authenticated', async () => {
    vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
      if (url === '/auth/me') {
        return {
          data: {
            user: {
              id: 'u1',
              email: 'a@b.com',
              role: 'user',
              firstName: 'A',
              lastName: 'B',
              mfaEnabled: false,
            },
          },
        } as never;
      }
      return {
        data: { clients: [], consents: [], sessions: [], organizations: [], roles: [] },
      } as never;
    });
    const { container } = render(<RouterProvider router={router} />);
    await router.navigate({ to: '/auth' });
    await waitFor(() => {
      expect(window.location.pathname).toBe('/dashboard');
    });
    await waitFor(() => {
      expect(container.textContent).toContain('Applications');
    });
  });
});
