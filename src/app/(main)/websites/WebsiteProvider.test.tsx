import { afterEach, describe, expect, test, vi } from 'vitest';
import { createTestQueryClient, render, screen, waitFor } from '@/test/render';
import { WebsiteProvider } from './WebsiteProvider';

describe('WebsiteProvider', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('shows an error when the website cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({}, { status: 503 })));

    render(<WebsiteProvider websiteId="site-1">Dashboard</WebsiteProvider>);

    expect(await screen.findByText('Something went wrong.')).toBeInTheDocument();
    expect(screen.queryByText('Dashboard')).not.toBeInTheDocument();
  });

  test('keeps the dashboard visible when a background refresh fails', async () => {
    const queryClient = createTestQueryClient();
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ id: 'site-1' }))
        .mockResolvedValueOnce(Response.json({}, { status: 503 })),
    );

    render(<WebsiteProvider websiteId="site-1">Dashboard</WebsiteProvider>, { queryClient });
    expect(await screen.findByText('Dashboard')).toBeInTheDocument();

    await queryClient.invalidateQueries({ queryKey: ['website'] });
    await waitFor(() =>
      expect(
        queryClient.getQueryCache().find({ queryKey: ['website'], exact: false })?.state.status,
      ).toBe('error'),
    );

    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(screen.queryByText('Something went wrong.')).not.toBeInTheDocument();
  });
});
