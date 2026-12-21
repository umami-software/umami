import { beforeEach, expect, test, vi } from 'vitest';
import { funnelDefinitionSchema } from '@/lib/analytics-schema';
import { render, screen, waitFor } from '@/test/render';
import { FunnelEditForm } from './FunnelEditForm';

const { mutateAsync, definition, parameters } = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  definition: { name: 'RSVP', parameters: null },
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
  useFunnelDefinitionQuery: () => ({ data: definition }),
  useUpdateQuery: () => ({ mutateAsync }),
}));

beforeEach(() => {
  mutateAsync.mockClear();
  definition.parameters = parameters;
});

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

// The editor used to keep an event step's property filters, hidden, after a switch to a path step.
test('re-saves a funnel that stored event properties on a path step', async () => {
  const country = { property: 'country', operator: 'eq', value: 'US' };
  const steps = [
    {
      type: 'path',
      value: '/RSVP',
      filters: [{ property: 'plan', operator: 'eq', value: 'pro' }, country],
    },
    { type: 'event', value: 'rsvp_success', filters: [] },
  ];
  definition.parameters = { window: 60, steps };
  const { user } = render(<FunnelEditForm id="funnel-1" websiteId="website-1" />);

  await user.click(screen.getByRole('button', { name: /save/i }));
  await waitFor(() => expect(mutateAsync).toHaveBeenCalled());

  const [body] = mutateAsync.mock.calls[0];
  expect(body.parameters.steps[0].filters).toEqual([{ ...country, source: 'field' }]);
  expect(funnelDefinitionSchema.safeParse({ name: 'RSVP', ...body }).success).toBe(true);
});

// A blank value matches no visitors, so saving one would silently zero the funnel.
test('does not save a built-in filter without a value', async () => {
  const { user } = render(<FunnelEditForm id="funnel-1" websiteId="website-1" />);

  await user.click(screen.getAllByRole('button', { name: 'Filter' })[0]);
  await user.click(screen.getByRole('button', { name: /save/i }));

  await user.click(screen.getByText('Select'));
  await user.click(await screen.findByRole('option', { name: 'Campaign' }));
  await user.click(screen.getByRole('button', { name: /save/i }));

  expect(await screen.findByText('Required')).toBeInTheDocument();
  expect(mutateAsync).not.toHaveBeenCalled();
});

// Session fields match every step alike, and a step already picks its own page or event.
test.each([
  ['path', 0, ['Query', 'Page title', 'Referrer']],
  ['event', 1, ['Path', 'Query', 'Page title', 'Referrer']],
])(
  'offers only fields that can differ between steps on %s steps',
  async (_type, index, urlFields) => {
    definition.parameters = {
      ...parameters,
      steps: parameters.steps.map(s => ({ ...s, filters: [] })),
    };
    const { user } = render(<FunnelEditForm id="funnel-1" websiteId="website-1" />);

    await user.click(screen.getAllByRole('button', { name: 'Filter' })[index]);
    await user.click(screen.getByText('Select'));

    const options = await screen.findAllByRole('option');
    expect(options.map(option => option.textContent)).toEqual([
      ...urlFields,
      'Source',
      'Medium',
      'Campaign',
      'Content',
      'Term',
      'Hostname',
      'Tag',
    ]);
  },
);

test('still shows a saved filter on a field that is no longer offered', () => {
  render(<FunnelEditForm id="funnel-1" websiteId="website-1" />);

  expect(screen.getByText('Country')).toBeInTheDocument();
  expect(screen.getByText('UTM Campaign')).toBeInTheDocument();
});
