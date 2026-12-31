import { expect, test } from 'vitest';
import { render, screen } from '@/test/render';
import { FunnelSteps } from './FunnelSteps';

const step = { value: 'x', visitors: 1, previous: 1, dropped: 0, dropoff: 0, remaining: 1 };

// An event property can share a built-in field's name, so only built-in filters are relabelled.
test('names built-in filters by label and event properties as they were sent', () => {
  const country = { property: 'country', operator: 'eq', value: 'US' };

  render(
    <FunnelSteps
      data={[
        {
          ...step,
          type: 'path',
          filters: [{ property: 'utmCampaign', operator: 'eq', value: 'invite' }],
        },
        { ...step, type: 'event', filters: [country, { ...country, source: 'field' }] },
      ]}
    />,
  );

  expect(screen.getByText('UTM Campaign Is invite')).toBeInTheDocument();
  expect(screen.getByText('country Is US')).toBeInTheDocument();
  expect(screen.getByText('Country Is US')).toBeInTheDocument();
});
