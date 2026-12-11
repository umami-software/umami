import { beforeEach, expect, test, vi } from 'vitest';
import { CHART_TYPE_CONFIG } from '@/lib/constants';
import { getUserConfig, removeUserConfig, setUserConfig } from '@/store/user-config';
import { render, screen } from '@/test/render';
import { WebsitePage } from './WebsitePage';

const mocks = vi.hoisted(() => ({
  chartProps: null as any,
}));

vi.mock('./WebsiteControls', () => ({
  WebsiteControls: () => null,
}));

vi.mock('./WebsiteMetricsBar', () => ({
  WebsiteMetricsBar: () => null,
}));

vi.mock('./WebsitePanels', () => ({
  WebsitePanels: () => null,
}));

vi.mock('./annotations/AnnotationsButton', () => ({
  AnnotationsButton: () => null,
}));

vi.mock('./annotations/AnnotationsModal', () => ({
  AnnotationsModal: () => null,
}));

vi.mock('@/components/input/UnitFilter', () => ({
  UnitFilter: () => null,
}));

vi.mock('./WebsiteChart', () => ({
  WebsiteChart: (props: any) => {
    mocks.chartProps = props;
    return null;
  },
}));

beforeEach(() => {
  mocks.chartProps = null;
  removeUserConfig(CHART_TYPE_CONFIG);
});

test('defaults the overview chart to bars and toggles between lines and bars', async () => {
  const { user } = render(<WebsitePage websiteId="website-1" />);

  expect(mocks.chartProps.chartType).toBe('bar');

  await user.click(screen.getByRole('button', { name: 'Line chart' }));
  expect(mocks.chartProps.chartType).toBe('line');
  expect(getUserConfig(CHART_TYPE_CONFIG)).toBe('line');

  await user.click(screen.getByRole('button', { name: 'Bar chart' }));
  expect(mocks.chartProps.chartType).toBe('bar');
  expect(getUserConfig(CHART_TYPE_CONFIG)).toBe('bar');
});

test('restores the saved chart type from local storage', () => {
  setUserConfig(CHART_TYPE_CONFIG, 'line');

  render(<WebsitePage websiteId="website-1" />);

  expect(mocks.chartProps.chartType).toBe('line');
  expect(screen.getByRole('button', { name: 'Line chart' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});
