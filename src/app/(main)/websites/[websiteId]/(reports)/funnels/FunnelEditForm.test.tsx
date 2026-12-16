import { expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@/test/render';
import { FunnelEditForm } from './FunnelEditForm';

const { mutateAsync, parameters } = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  parameters: {
    window: 60,
    steps: [
      {
        type: 'path',
        value: '/RSVP',
        filters: [{ property: 'utmCampaign', operator: 'eq', value: 'invite' }],
      },
      {
        type: 'event',
        value: 'rsvp_success',
        filters: [
          { property: 'country', operator: 'eq', value: 'custom' },
          { source: 'field', property: 'country', operator: 'eq', value: 'US' },
        ],
      },
    ],
  },
}));

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useApi: () => ({ useQuery: () => ({ data: [] }) }),
  useWebsiteValuesQuery: () => ({ data: [] }),
  useFunnelDefinitionQuery: () => ({ data: { name: 'RSVP', parameters } }),
  useUpdateQuery: () => ({ mutateAsync }),
}));

test('keeps built-in filters when changing a step type and drops hidden event properties on save', async () => {
  const { user } = render(<FunnelEditForm id="funnel-1" websiteId="website-1" />);
  const campaign = screen
    .getAllByRole<HTMLInputElement>('combobox', { name: 'LookupField' })
    .find(input => input.value === 'invite');
  expect(campaign).toBeDefined();
  await user.clear(campaign);
  await user.type(campaign, 'reminder');
  await user.keyboard('{Escape}');
  expect(screen.getByRole('combobox', { name: 'PropertySelect' })).toHaveValue('country');
  await user.click(screen.getAllByText('Viewed page', { exact: false })[1]);
  expect(screen.queryByRole('combobox', { name: 'PropertySelect' })).toBeNull();

  await user.click(screen.getByRole('button', { name: /save/i }));
  await waitFor(() => {
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        parameters: expect.objectContaining({
          steps: [
            {
              ...parameters.steps[0],
              filters: [{ ...parameters.steps[0].filters[0], source: 'field', value: 'reminder' }],
            },
            { ...parameters.steps[1], type: 'path', filters: [parameters.steps[1].filters[1]] },
          ],
        }),
      }),
      expect.anything(),
    );
  });
});
