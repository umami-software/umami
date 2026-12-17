import type { ReactNode } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';
import { httpGet } from '@/lib/fetch';
import { getTestRouter } from '@/test/navigation';
import { render, screen, userEvent, waitFor } from '@/test/render';
import { GoogleAdsCampaignsPage } from './campaigns/GoogleAdsCampaignsPage';
import { GoogleAdsConversionsPage } from './conversions/GoogleAdsConversionsPage';
import { GoogleAdsPage } from './GoogleAdsPage';

const ACCOUNT = { provider: 'google_ads', currencyCode: 'EUR', createdAt: '2026-01-01' };
const ads = vi.hoisted(() => ({ connections: [] as unknown[] }));

const subscription = vi.hoisted(() => ({
  current: { cloudMode: true, isLoading: false, hasFeature: (): boolean => true },
}));
const dateRange = vi.hoisted(() => ({ startDate: new Date(), endDate: new Date() }));
const comparison = vi.hoisted(() => ({
  startDate: new Date(),
  endDate: new Date(),
  hasComparison: true,
  isAllTime: false,
}));

vi.mock('@/lib/fetch', () => ({ httpGet: vi.fn() }));
vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useWebsite: () => ({ teamId: null }),
  useSubscription: () => subscription.current,
  useTimezone: () => ({ timezone: 'UTC' }),
  useDateRange: () => ({
    dateRange: { ...dateRange, unit: 'day' },
    dateCompare: { startDate: comparison.startDate, endDate: comparison.endDate },
    hasComparison: comparison.hasComparison,
    isAllTime: comparison.isAllTime,
  }),
}));
// A native select stands in for the account picker so a test can choose an option.
vi.mock('@umami/react-zen', async importOriginal => ({
  ...(await importOriginal<typeof import('@umami/react-zen')>()),
  Field: ({ children }: { children: ReactNode }) => <label>{children}</label>,
  FieldLabel: ({ children }: { children: ReactNode }) => <>{children}</>,
  Select: ({
    value,
    onValueChange,
    children,
  }: {
    value?: string;
    onValueChange?: (value: string) => void;
    children: ReactNode;
  }) => (
    <select value={value ?? ''} onChange={event => onValueChange?.(event.currentTarget.value)}>
      {children}
    </select>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: ReactNode }) => <>{children}</>,
  SelectGroup: ({ children }: { children: ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: ReactNode }) => (
    <option value={value}>{children}</option>
  ),
}));
vi.mock('@/app/(main)/websites/[websiteId]/WebsiteControls', () => ({
  WebsiteControls: () => <div data-test="controls" />,
}));
vi.mock('./GoogleAdsChart', () => ({
  GoogleAdsChart: ({
    rows,
    seriesRows,
    metric,
    chartType,
  }: {
    rows: unknown[];
    seriesRows?: unknown[];
    metric: string;
    chartType?: string;
  }) => (
    <div>
      {metric} {chartType ?? 'bar'} chart: {rows.length} days
      {seriesRows?.length ? ` (${seriesRows.length} series rows)` : ''}
    </div>
  ),
}));

function row(overrides = {}) {
  return {
    key: 'key',
    name: 'name',
    parent: null,
    parentKey: null,
    matchType: null,
    status: null,
    type: null,
    cost: 0,
    clicks: 0,
    impressions: 0,
    conversions: 0,
    conversionsValue: 0,
    allConversions: 0,
    allConversionsValue: 0,
    ...overrides,
  };
}

/** Rows by dimension for the selected range; `previous` holds the comparison period's days. */
function respondWith(byDimension: Record<string, unknown[]>, currencyCode: string | null = 'EUR') {
  vi.mocked(httpGet).mockImplementation(async (url, params) => {
    if (String(url).endsWith('/api/integrations/ads/connections')) {
      return { ok: true, status: 200, data: ads.connections };
    }

    const { dimension, startDate } = params as { dimension: string; startDate: string };
    const key = startDate === '2025-12-25' ? 'previous' : dimension;

    return {
      ok: true,
      status: 200,
      data: { dimension, currencyCode, rows: byDimension[key] ?? [] },
    };
  });
}

function failWith(code: string, status: number) {
  vi.mocked(httpGet).mockResolvedValue({
    ok: false,
    status,
    data: { error: { code, status, message: 'Upstream message' } },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  ads.connections = [{ ...ACCOUNT, id: 'conn-1', name: 'Umami', accountId: '1234567890' }];
  subscription.current = { cloudMode: true, isLoading: false, hasFeature: () => true };
  dateRange.startDate = new Date('2026-01-01T00:00:00');
  dateRange.endDate = new Date('2026-01-07T23:59:59');
  comparison.startDate = new Date('2025-12-25T00:00:00');
  comparison.endDate = new Date('2025-12-31T23:59:59');
  comparison.hasComparison = true;
  comparison.isAllTime = false;
});

test('shows the upgrade prompt and never asks Google without a subscription', () => {
  subscription.current = { cloudMode: true, isLoading: false, hasFeature: () => false };

  render(<GoogleAdsPage websiteId="site-1" />);

  expect(screen.getByRole('button', { name: 'Upgrade' })).toBeInTheDocument();
  expect(httpGet).not.toHaveBeenCalled();
});

test('shows the upgrade prompt when Cloud rejects a stale plan', async () => {
  failWith('subscription_required', 403);

  render(<GoogleAdsPage websiteId="site-1" />);

  expect(await screen.findByRole('button', { name: 'Upgrade' })).toBeInTheDocument();
});

test('sends calendar dates to the Cloud endpoint', async () => {
  respondWith({ date: [] });

  render(<GoogleAdsPage websiteId="site-1" />);

  await waitFor(() =>
    expect(httpGet).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/integrations\/google-ads\/query$/),
      {
        websiteId: 'site-1',
        startDate: '2026-01-01',
        endDate: '2026-01-07',
        dimension: 'date',
        limit: 1000,
      },
    ),
  );
});

test('totals the daily performance rows in the account currency', async () => {
  respondWith({
    date: [
      row({
        key: '2026-01-01',
        cost: 10,
        clicks: 4,
        impressions: 100,
      }),
      row({
        key: '2026-01-02',
        cost: 20,
        clicks: 6,
        impressions: 100,
      }),
    ],
  });

  render(<GoogleAdsPage websiteId="site-1" />);

  expect(await screen.findByText('cost bar chart: 2 days')).toBeInTheDocument();
  expect(screen.getByText('€30.00')).toBeInTheDocument(); // cost
  expect(screen.getByText('5.0%')).toBeInTheDocument(); // CTR: 10 / 200
  expect(screen.getByText('€3.00')).toBeInTheDocument(); // Avg. CPC: 30 / 10
});

test('derives conversion ratios from the summed totals on the conversions page', async () => {
  respondWith({
    date: [
      row({ key: '2026-01-01', cost: 10, clicks: 4, conversions: 1.5, conversionsValue: 40 }),
      row({ key: '2026-01-02', cost: 20, clicks: 6, conversions: 1, conversionsValue: 56 }),
    ],
  });

  render(<GoogleAdsConversionsPage websiteId="site-1" />);

  expect(await screen.findByText('conversions bar chart: 2 days')).toBeInTheDocument();
  expect(screen.getByText('2.5')).toBeInTheDocument(); // fractional conversions
  expect(screen.getByText('€96.00')).toBeInTheDocument(); // conversion value
  expect(screen.getByText('€12.00')).toBeInTheDocument(); // cost per conversion: 30 / 2.5
  expect(screen.getByText('25.0%')).toBeInTheDocument(); // conversion rate: 2.5 / 10
  expect(screen.getByText('3.20x')).toBeInTheDocument(); // ROAS: 96 / 30
});

test('shows no ratio where there is nothing to divide by', async () => {
  respondWith({ date: [row({ key: '2026-01-01', impressions: 50 })] });

  const overview = render(<GoogleAdsPage websiteId="site-1" />);

  expect(await screen.findByText('cost bar chart: 1 days')).toBeInTheDocument();
  // Avg. CPC has no clicks to divide by.
  expect(screen.getAllByText('–')).toHaveLength(1);
  overview.unmount();

  render(<GoogleAdsConversionsPage websiteId="site-1" />);

  expect(await screen.findByText('conversions bar chart: 1 days')).toBeInTheDocument();
  // Cost per conversion, conversion rate and ROAS.
  expect(screen.getAllByText('–')).toHaveLength(3);
});

test('lists conversion actions with their category and all conversions', async () => {
  respondWith({
    conversion_action: [
      row({
        key: 'customers/1/conversionActions/2',
        name: 'Website visit',
        parent: 'PAGE_VIEW',
        conversions: 4100.5,
        conversionsValue: 4050,
        allConversions: 4192.24,
        allConversionsValue: 4127.33,
      }),
      row({
        key: 'customers/1/conversionActions/3',
        name: 'Purchase',
        parent: 'PURCHASE',
        allConversions: 9,
        allConversionsValue: 9,
      }),
    ],
  });

  render(<GoogleAdsConversionsPage websiteId="site-1" />);

  expect(await screen.findByText('Website visit')).toBeInTheDocument();
  expect(screen.getByText('Page view')).toBeInTheDocument();
  expect(screen.getByText('4.19k')).toBeInTheDocument(); // all conversions
  expect(screen.getByText('€4.13k')).toBeInTheDocument(); // all conversions value
  expect(screen.getByText('Purchase', { selector: '[title="Purchase"]' })).toBeInTheDocument();
  expect(screen.getByText('€9.00')).toBeInTheDocument();
});

test('passes daily conversion action rows to the chart for conversions and value, but not ratios', async () => {
  respondWith({
    date: [
      row({ key: '2026-01-01', cost: 10, clicks: 4, conversions: 103, conversionsValue: 130 }),
    ],
    conversion_action_date: [
      row({
        key: '2026-01-01',
        name: 'Website visit',
        parentKey: 'customers/1/conversionActions/1',
        conversions: 100,
        conversionsValue: 100,
      }),
      row({
        key: '2026-01-01',
        name: 'Purchase',
        parentKey: 'customers/1/conversionActions/2',
        conversions: 3,
        conversionsValue: 30,
      }),
    ],
  });
  const user = userEvent.setup();

  render(<GoogleAdsConversionsPage websiteId="site-1" />);

  expect(
    await screen.findByText('conversions bar chart: 1 days (2 series rows)'),
  ).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: /Conversion value/ }));
  expect(
    screen.getByText('conversionsValue bar chart: 1 days (2 series rows)'),
  ).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: /ROAS/ }));
  expect(screen.getByText('roas bar chart: 1 days')).toBeInTheDocument();
});

test('charts the metric of the card that was clicked and switches chart type', async () => {
  respondWith({ date: [row({ key: '2026-01-01', cost: 10, clicks: 4, impressions: 100 })] });
  const user = userEvent.setup();

  const overview = render(<GoogleAdsPage websiteId="site-1" />);

  expect(await screen.findByText('cost bar chart: 1 days')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: /CTR.*4\.0%/ }));
  expect(screen.getByText('ctr bar chart: 1 days')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Line' }));
  expect(screen.getByText('ctr line chart: 1 days')).toBeInTheDocument();
  overview.unmount();

  render(<GoogleAdsConversionsPage websiteId="site-1" />);

  expect(await screen.findByText('conversions line chart: 1 days')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: /ROAS/ }));
  expect(screen.getByText('roas line chart: 1 days')).toBeInTheDocument();
});

test('shows the change from the comparison period', async () => {
  respondWith({
    date: [row({ key: '2026-01-01', cost: 30, clicks: 10, impressions: 100 })],
    previous: [row({ key: '2025-12-25', cost: 20, clicks: 10, impressions: 100 })],
  });

  render(<GoogleAdsPage websiteId="site-1" />);

  // Cost and Avg. CPC both rose by half; clicks, impressions and CTR did not move.
  await waitFor(() => expect(screen.getAllByText('50%')).toHaveLength(2));
  expect(httpGet).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({ startDate: '2025-12-25', endDate: '2025-12-31', dimension: 'date' }),
  );
});

test('does not compare when the range is all time', async () => {
  comparison.isAllTime = true;
  respondWith({ date: [row({ key: '2026-01-01', cost: 30, clicks: 10 })] });

  render(<GoogleAdsPage websiteId="site-1" />);

  expect(await screen.findByText(/cost .* chart: 1 days/)).toBeInTheDocument();
  expect(httpGet).not.toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({ startDate: '2025-12-25' }),
  );
});

test('does not name a currency the account did not report', async () => {
  respondWith({ date: [row({ key: '2026-01-01', cost: 30, clicks: 2 })] }, null);

  render(<GoogleAdsPage websiteId="site-1" />);

  expect(await screen.findByText('30.00')).toBeInTheDocument();
  expect(screen.queryByText(/\$/)).not.toBeInTheDocument();
});

test('lists campaigns, then loads ad groups with their campaign and keywords with match type', async () => {
  respondWith({
    campaign: [row({ key: '1', name: 'Spring sale', cost: 12.5, clicks: 1, impressions: 4 })],
    ad_group: [row({ key: '2', name: 'Shoes', parent: 'Spring sale' })],
    keyword: [row({ key: '2~3', name: 'red shoes', parent: 'Shoes', matchType: 'EXACT' })],
  });
  const user = userEvent.setup();

  render(<GoogleAdsCampaignsPage websiteId="site-1" />);

  expect(await screen.findByText('Spring sale')).toBeInTheDocument();
  expect(screen.getByText('€12.50')).toBeInTheDocument();
  expect(screen.getByText('25.0%')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Ad groups' }));
  expect(await screen.findByText('Shoes')).toBeInTheDocument();
  expect(screen.getByText('Spring sale')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Keywords' }));
  expect(await screen.findByText('red shoes')).toBeInTheDocument();
  expect(screen.getByText('Shoes · Exact match')).toBeInTheDocument();
});

test("shows a campaign's type and any status other than enabled", async () => {
  respondWith({
    campaign: [
      row({ key: '1', name: 'Spring sale', type: 'SEARCH', status: 'ENABLED', impressions: 1 }),
      row({ key: '2', name: 'Old promo', type: 'PERFORMANCE_MAX', status: 'PAUSED' }),
    ],
  });

  render(<GoogleAdsCampaignsPage websiteId="site-1" />);

  expect(await screen.findByText('Spring sale')).toBeInTheDocument();
  expect(screen.getByText('Search')).toBeInTheDocument();
  expect(screen.getByText('Performance max · Paused')).toBeInTheDocument();
});

test('sorts by the clicked column and searches by name', async () => {
  respondWith({
    campaign: [
      row({ key: '1', name: 'Alpha', cost: 30, clicks: 1 }),
      row({ key: '2', name: 'Bravo', cost: 20, clicks: 9 }),
      row({ key: '3', name: 'Charlie', cost: 10, clicks: 5 }),
    ],
  });
  const user = userEvent.setup();
  const names = () =>
    screen.getAllByText(/^(Alpha|Bravo|Charlie)$/).map(element => element.textContent);

  render(<GoogleAdsCampaignsPage websiteId="site-1" />);

  await screen.findByText('Alpha');
  expect(names()).toEqual(['Alpha', 'Bravo', 'Charlie']); // highest cost first

  await user.click(screen.getByRole('button', { name: 'Clicks' }));
  expect(names()).toEqual(['Bravo', 'Charlie', 'Alpha']);

  await user.type(screen.getByPlaceholderText('Search'), 'char');
  await waitFor(() => expect(names()).toEqual(['Charlie']));
});

test('pages through more rows than fit one page', async () => {
  respondWith({
    campaign: Array.from({ length: 25 }, (_, index) =>
      row({ key: String(index), name: `Campaign ${index + 1}`, cost: 100 - index }),
    ),
  });
  const user = userEvent.setup();

  render(<GoogleAdsCampaignsPage websiteId="site-1" />);

  expect(await screen.findByText('Campaign 20')).toBeInTheDocument();
  expect(screen.queryByText('Campaign 21')).not.toBeInTheDocument();

  const pagerButtons = screen
    .getAllByRole('button')
    .filter(button => !button.textContent && !button.getAttribute('aria-pressed'));
  await user.click(pagerButtons[pagerButtons.length - 1]);

  expect(await screen.findByText('Campaign 21')).toBeInTheDocument();
  expect(screen.queryByText('Campaign 20')).not.toBeInTheDocument();
});

test("opens a campaign's ad groups, then an ad group's keywords, and clears the filter", async () => {
  respondWith({
    campaign: [row({ key: '11', name: 'Spring sale' })],
    ad_group: [row({ key: '22', name: 'Shoes', parent: 'Spring sale', parentKey: '11' })],
    keyword: [row({ key: '22~3', name: 'red shoes', parent: 'Shoes', parentKey: '22' })],
  });
  const user = userEvent.setup();
  const lastQuery = (dimension: string) =>
    vi
      .mocked(httpGet)
      .mock.calls.map(([, params]) => params as Record<string, unknown>)
      .filter(params => params.dimension === dimension)
      .at(-1);

  render(<GoogleAdsCampaignsPage websiteId="site-1" />);

  await user.click(await screen.findByRole('button', { name: 'Spring sale' }));
  expect(await screen.findByRole('button', { name: 'Shoes' })).toBeInTheDocument();
  expect(lastQuery('ad_group')).toMatchObject({ campaignId: '11' });

  await user.click(screen.getByRole('button', { name: 'Shoes' }));
  expect(await screen.findByText('red shoes')).toBeInTheDocument();
  expect(lastQuery('keyword')).toMatchObject({ adGroupId: '22' });
  expect(lastQuery('keyword')).not.toHaveProperty('campaignId');

  await user.click(screen.getByTitle('Clear filter'));
  await waitFor(() => expect(lastQuery('keyword')).not.toHaveProperty('adGroupId'));
});

test('lists search terms with their ad group and narrows them to the opened campaign', async () => {
  respondWith({
    campaign: [row({ key: '11', name: 'Spring sale' })],
    search_term: [row({ key: '22~buy red shoes', name: 'buy red shoes', parent: 'Shoes' })],
  });
  const user = userEvent.setup();

  render(<GoogleAdsCampaignsPage websiteId="site-1" />);

  await user.click(await screen.findByRole('button', { name: 'Spring sale' }));
  await user.click(screen.getByRole('button', { name: 'Search terms' }));

  expect(await screen.findByText('buy red shoes')).toBeInTheDocument();
  expect(screen.getByText('Shoes')).toBeInTheDocument();
  expect(httpGet).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({ dimension: 'search_term', campaignId: '11' }),
  );
});

test('lists landing pages, devices and networks on the overview breakdown', async () => {
  respondWith({
    date: [row({ key: '2026-01-01', cost: 10 })],
    landing_page: [row({ key: 'https://example.com/shoes', name: 'https://example.com/shoes' })],
    device: [row({ key: 'MOBILE', name: 'MOBILE' }), row({ key: 'OTHER', name: 'OTHER' })],
    network: [
      row({ key: 'CONTENT', name: 'CONTENT' }),
      row({ key: 'GOOGLE_TV', name: 'GOOGLE_TV' }),
    ],
  });
  const user = userEvent.setup();

  render(<GoogleAdsPage websiteId="site-1" />);

  expect(await screen.findByText('https://example.com/shoes')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Devices' }));
  expect(await screen.findByText('Mobile phones')).toBeInTheDocument();
  expect(screen.getByText('Other')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Networks' }));
  expect(await screen.findByText('Display Network')).toBeInTheDocument();
  // A value without a name of its own is still made readable.
  expect(screen.getByText('Google tv')).toBeInTheDocument();
});

test.each([
  ['not_connected', 404, 'Connect an ad account'],
  ['account_not_set', 409, 'Choose a Google Ads account'],
  ['manager_account', 400, 'Choose a Google Ads account'],
  ['authentication', 401, 'Reconnect Google Ads'],
  ['permission', 403, 'Google Ads account unavailable'],
])('sends %s to integration settings', async (code, status, title) => {
  failWith(code, status);

  render(<GoogleAdsPage websiteId="site-1" />);

  expect(await screen.findByText(title)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Manage integrations' })).toBeInTheDocument();
});

test('sends setup problems on the campaigns page to integration settings', async () => {
  failWith('not_connected', 404);

  render(<GoogleAdsCampaignsPage websiteId="site-1" />);

  expect(await screen.findByText('Connect an ad account')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Manage integrations' })).toBeInTheDocument();
});

test('shows a generic error for failures the customer cannot fix, without the upstream text', async () => {
  failWith('unavailable', 502);

  render(<GoogleAdsPage websiteId="site-1" />);

  await waitFor(() =>
    expect(screen.getAllByText('Something went wrong.').length).toBeGreaterThan(0),
  );
  expect(screen.queryByText('Upstream message')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Manage integrations' })).not.toBeInTheDocument();
});

test('allows the longest range Cloud accepts', async () => {
  respondWith({ date: [] });
  dateRange.startDate = new Date('2024-01-01T00:00:00');
  dateRange.endDate = new Date('2026-01-01T23:59:59'); // 731 days

  render(<GoogleAdsPage websiteId="site-1" />);

  await waitFor(() => expect(httpGet).toHaveBeenCalled());
  expect(screen.queryByText('Choose a shorter date range')).not.toBeInTheDocument();
});

test('asks for a shorter range instead of sending one Cloud would reject', () => {
  dateRange.startDate = new Date('2024-01-01T00:00:00');
  dateRange.endDate = new Date('2026-01-02T23:59:59'); // 732 days

  render(<GoogleAdsPage websiteId="site-1" />);

  expect(screen.getByText('Choose a shorter date range')).toBeInTheDocument();
  expect(screen.getByTestId('controls')).toBeInTheDocument();
  // Listing the ad accounts is fine; no report is requested.
  expect(httpGet).not.toHaveBeenCalledWith(
    expect.stringMatching(/\/api\/integrations\/google-ads\/query$/),
    expect.anything(),
  );
});

// A website with one ad account has nothing to choose between.
test('hides the ad account choice when the website has one ad account', async () => {
  respondWith({ date: [row({ key: '2026-01-01', cost: 1 })] });

  render(<GoogleAdsPage websiteId="site-1" />);

  expect(await screen.findByText(/cost .* chart: 1 days/)).toBeInTheDocument();
  expect(screen.queryByRole('combobox', { name: 'Ad account' })).not.toBeInTheDocument();
});

// With several ad accounts, the newest is shown first and choosing another reports on it.
test('lists each ad account once and switches the report to the one chosen', async () => {
  ads.connections = [
    { ...ACCOUNT, id: 'conn-2', name: 'Umami EU', accountId: '9876543210' },
    { ...ACCOUNT, id: 'conn-1', name: 'Umami', accountId: '1234567890' },
  ];
  respondWith({ date: [] });
  const user = userEvent.setup();

  render(<GoogleAdsPage websiteId="site-1" />);

  const picker = await screen.findByRole('combobox', { name: 'Ad account' });
  expect(picker).toHaveValue('conn-2');
  expect(screen.getByRole('option', { name: 'Umami · 123-456-7890' })).toBeInTheDocument();

  await user.selectOptions(picker, 'conn-1');

  expect(getTestRouter().push).toHaveBeenCalledWith(expect.stringContaining('connection=conn-1'));
});

// The account in the URL is the one every report reads, so a shared link shows the same data.
test('reports on the ad account named in the URL', async () => {
  ads.connections = [
    { ...ACCOUNT, id: 'conn-2', name: 'Umami EU', accountId: '9876543210' },
    { ...ACCOUNT, id: 'conn-1', name: 'Umami', accountId: '1234567890' },
  ];
  respondWith({ date: [] });

  render(<GoogleAdsPage websiteId="site-1" />, { route: '/?connection=conn-1' });

  expect(await screen.findByRole('combobox', { name: 'Ad account' })).toHaveValue('conn-1');
  await waitFor(() =>
    expect(httpGet).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/integrations\/google-ads\/query$/),
      expect.objectContaining({ connectionId: 'conn-1', dimension: 'date' }),
    ),
  );
});

// A link to an ad account that was since disconnected falls back to the newest one.
test('drops an ad account from the URL that is no longer connected', async () => {
  respondWith({ date: [] });

  render(<GoogleAdsPage websiteId="site-1" />, { route: '/?connection=removed' });

  await waitFor(() => expect(getTestRouter().replace).toHaveBeenCalled());
  expect(getTestRouter().replace).toHaveBeenCalledWith(expect.not.stringContaining('connection='));
});

// The account list can be minutes old. An account disconnected since then must not leave the
// page saying no ad account is connected while others are.
test('falls back from a chosen ad account that was disconnected after the list was read', async () => {
  ads.connections = [
    { ...ACCOUNT, id: 'conn-2', name: 'Umami EU', accountId: '9876543210' },
    { ...ACCOUNT, id: 'conn-1', name: 'Umami', accountId: '1234567890' },
  ];
  respondWith({ date: [] });
  const report = vi.mocked(httpGet).getMockImplementation();
  vi.mocked(httpGet).mockImplementation(async (url, params) =>
    (params as { connectionId?: string })?.connectionId === 'conn-2'
      ? { ok: false, status: 404, data: { error: { code: 'not_connected', status: 404 } } }
      : report?.(url, params),
  );
  const isListRequest = ([url]: unknown[]) =>
    String(url).endsWith('/api/integrations/ads/connections');

  render(<GoogleAdsPage websiteId="site-1" />, { route: '/?connection=conn-2' });

  await waitFor(() =>
    expect(getTestRouter().replace).toHaveBeenCalledWith(
      expect.not.stringContaining('connection='),
    ),
  );
  // The list is read again so the dropdown stops offering the disconnected account.
  await waitFor(() => expect(vi.mocked(httpGet).mock.calls.filter(isListRequest)).toHaveLength(2));
  expect(screen.queryByText('Connect an ad account')).not.toBeInTheDocument();
});
