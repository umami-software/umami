import { expect, test, vi } from 'vitest';
import type { BoardComponentConfig } from '@/lib/types';
import { render } from '@/test/render';
import { getComponentDefinitions } from '../boardComponentRegistry';
import { BoardComponentRenderer } from './BoardComponentRenderer';

const { received } = vi.hoisted(() => ({ received: vi.fn() }));

vi.mock('../boardComponentRegistry', async importOriginal => {
  const actual = await importOriginal<typeof import('../boardComponentRegistry')>();

  return {
    ...actual,
    getComponentDefinition: (type: string) => {
      const definition = actual.getComponentDefinition(type);
      const component = (props: any) => {
        received(props);
        return null;
      };
      return definition && { ...definition, component, componentByEntityType: undefined };
    },
  };
});

function getReceivedProps(config: BoardComponentConfig) {
  received.mockClear();
  render(<BoardComponentRenderer config={config} websiteId="website-1" entityType="website" />);
  return received.mock.calls[0][0];
}

// Boards are stored as sent and opened by other people, so saved props can't be trusted
test.each(getComponentDefinitions().map(({ type }) => type))(
  '%s only receives its own settings from a saved board',
  type => {
    const props = { as: 'iframe', srcDoc: '<p></p>', style: {}, websiteId: 'other', children: 'x' };

    expect(getReceivedProps({ type, props })).toEqual({ websiteId: 'website-1' });
  },
);

test.each([
  ['MetricsTable', { type: 'country', limit: '20' }],
  ['UTM', { param: 'utm_medium', limit: 5 }],
  ['Goal', { reportId: 'report-1' }],
  ['Funnel', { reportId: 'report-1' }],
  ['RevenueMetricsTable', { type: 'channel', currency: 'EUR' }],
  ['TextBlock', { text: 'Notes' }],
  // Without the data type, a list property is queried as a plain value
  ['EventProperties', { eventName: 'signup', propertyName: 'tags', dataType: 5, limit: 10 }],
])('%s keeps its saved settings', (type, props) => {
  expect(getReceivedProps({ type, props })).toEqual({ websiteId: 'website-1', ...props });
});
