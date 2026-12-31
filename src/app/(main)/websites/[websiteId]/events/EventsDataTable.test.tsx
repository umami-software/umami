import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DATAGRID_DISPLAY_MODE_CONFIG } from '@/lib/constants';
import { removeUserConfig } from '@/store/user-config';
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
          hasData: 1,
          createdAt: '2026-12-01T00:00:00Z',
        },
      ],
      count: 1,
      page: 1,
      pageSize: 20,
    },
    isLoading: false,
    isFetching: false,
  }),
}));

beforeEach(() => {
  mocks.isMobile = false;
});

afterEach(() => {
  removeUserConfig(DATAGRID_DISPLAY_MODE_CONFIG);
});

test('shows event cards on mobile, where the table columns do not fit', () => {
  mocks.isMobile = true;
  render(<EventsDataTable websiteId="site-1" />);

  expect(screen.queryByRole('columnheader')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: /^Session: / })).toHaveAttribute(
    'href',
    expect.stringContaining('session=session-1'),
  );
  expect(screen.getByRole('button', { name: 'Properties' })).toBeInTheDocument();
});

test('starts as a table on desktop and switches to cards from the view toggle', async () => {
  const { user } = render(<EventsDataTable websiteId="site-1" />);

  expect(screen.getAllByRole('columnheader').length).toBeGreaterThan(0);

  await user.click(screen.getByLabelText('Switch to card view'));

  expect(screen.queryByRole('columnheader')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: /^Session: / })).toBeInTheDocument();
});
