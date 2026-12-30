import { describe, expect, test, vi } from 'vitest';
import { WebsiteContext } from '@/app/(main)/websites/WebsiteProvider';
import { render, screen } from '@/test/render';
import { WebsiteSettings } from './WebsiteSettings';

const mockWebsite = {
  id: 'site-1',
  name: 'umami.is',
  domain: 'umami.is',
  teamId: null,
  userId: 'user-1',
  replayConfig: {
    replayEnabled: true,
    heatmapEnabled: true,
    sampleRate: 1,
    heatmapSampleRate: 1,
    maskLevel: 'moderate',
    maxDuration: 300000,
    blockSelector: '',
  },
} as any;

const mockShares = [{ id: 'share-1', name: 'hello', slug: 'world' }];

vi.mock('@/components/hooks', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/hooks')>();

  return {
    ...actual,
    useConfig: () => ({ cloudMode: false, trackerScriptName: 'script.js' }),
    useLoginQuery: () => ({ user: { id: 'user-1', isAdmin: false } }),
    useUserTeamsQuery: () => ({ data: { data: [] } }),
    useSubscription: () => ({ hasFeature: () => true, cloudMode: false, isLoading: false }),
    useWebsiteSharesQuery: () => ({
      data: { data: mockShares },
      error: null,
      isLoading: false,
    }),
    useUpdateQuery: () => ({
      mutateAsync: vi.fn(),
      error: null,
      isPending: false,
      touch: vi.fn(),
      toast: vi.fn(),
    }),
    useDeleteQuery: () => ({
      mutateAsync: vi.fn(),
      error: null,
      isPending: false,
    }),
  };
});

describe('WebsiteSettings', () => {
  test('renders standard section headers, cards with footers, outline save buttons, and a share DataTable', () => {
    const { container } = render(
      <WebsiteContext.Provider value={mockWebsite}>
        <WebsiteSettings websiteId="site-1" />
      </WebsiteContext.Provider>,
      { route: '/settings/websites/site-1' },
    );

    // Every section has a standard section header.
    for (const heading of ['Details', 'Tracking code', 'Replays & Heatmaps', 'Share', 'Manage']) {
      expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
    }

    // All non-table containers are Cards, and form cards place Save in a direct last-child CardFooter.
    const cards = container.querySelectorAll('[data-slot="card"]');
    expect(cards).toHaveLength(4);

    const cardFooters = container.querySelectorAll(
      '[data-slot="card"] > [data-slot="card-footer"]:last-child',
    );
    expect(cardFooters).toHaveLength(2);

    // Save buttons use outline styling instead of primary and stay disabled until edited.
    const saveButtons = screen.getAllByRole('button', { name: 'Save' });
    expect(saveButtons).toHaveLength(2);
    for (const button of saveButtons) {
      expect(button.closest('[data-slot="card-footer"]')).not.toBeNull();
      expect(button).toHaveClass('zen-button--variant-outline');
      expect(button).not.toHaveClass('zen-button--variant-default');
      expect(button).toBeDisabled();
    }

    // Share section renders a DataTable rather than a custom grid div.
    const table = screen.getByRole('table');
    expect(table).toHaveAttribute('data-slot', 'data-table');
    expect(screen.getByText('hello')).toBeInTheDocument();
  });

  test('enables save buttons only when their section has unsaved changes', async () => {
    const { user } = render(
      <WebsiteContext.Provider value={mockWebsite}>
        <WebsiteSettings websiteId="site-1" />
      </WebsiteContext.Provider>,
      { route: '/settings/websites/site-1' },
    );

    const [detailsSave, replaySave] = screen.getAllByRole('button', { name: 'Save' });
    expect(detailsSave).toBeDisabled();
    expect(replaySave).toBeDisabled();

    const nameInput = screen.getByLabelText('Name');
    await user.type(nameInput, ' updated');
    expect(detailsSave).toBeEnabled();
    expect(replaySave).toBeDisabled();

    await user.clear(nameInput);
    await user.type(nameInput, 'umami.is');
    expect(detailsSave).toBeDisabled();

    const blockSelectorInput = screen.getByLabelText('Block selector');
    await user.type(blockSelectorInput, '.private');
    expect(replaySave).toBeEnabled();
    expect(detailsSave).toBeDisabled();

    await user.clear(blockSelectorInput);
    expect(replaySave).toBeDisabled();
  });
});
