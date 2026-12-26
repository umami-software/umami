import { beforeEach, expect, test, vi } from 'vitest';
import { DATAGRID_DISPLAY_MODE_CONFIG } from '@/lib/constants';
import { removeUserConfig, setUserConfig } from '@/store/user-config';
import { render, screen } from '@/test/render';
import { EventsDataTable } from './EventsDataTable';

const mocks = vi.hoisted(() => ({ isMobile: false }));

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useMobile: () => ({ breakpoint: '', isMobile: mocks.isMobile, isPhone: mocks.isMobile }),
  useWebsiteEventsQuery: () => ({
    data: {
      data: [
        {
          id: 'event-1',
          websiteId: 'site-1',
          sessionId: 'session-1',
          eventName: 'signup',
          country: 'PL',
          city: 'Warsaw',
          browser: 'firefox',
          device: 'laptop',
          createdAt: '2026-12-01T00:00:00Z',
        },
      ],
      count: 1,
      page: 1,
      pageSize: 20,
    },
    error: null,
    isLoading: false,
    isFetching: false,
  }),
}));

beforeEach(() => {
  mocks.isMobile = false;
});

test('shows events as cards on mobile, where the table columns do not fit', () => {
  mocks.isMobile = true;
  const { container } = render(<EventsDataTable websiteId="site-1" />);

  expect(screen.getByText('signup')).toBeInTheDocument();
  expect(container.querySelector('[data-display-mode="cards"]')).toBeInTheDocument();
  expect(container.querySelector('table')).not.toBeInTheDocument();
});

test('always shows events as a table on desktop, with no view toggle', () => {
  // A card view the user picked on another grid must not apply here.
  setUserConfig(DATAGRID_DISPLAY_MODE_CONFIG, 'cards');

  try {
    const { container } = render(<EventsDataTable websiteId="site-1" />);

    expect(screen.getByText('signup')).toBeInTheDocument();
    expect(container.querySelector('tbody tr')).toBeInTheDocument();
    expect(screen.queryByLabelText('Switch to card view')).not.toBeInTheDocument();
  } finally {
    removeUserConfig(DATAGRID_DISPLAY_MODE_CONFIG);
  }
});
