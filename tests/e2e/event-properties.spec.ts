import { expect, test } from '@playwright/test';
import { addWebsite, deleteWebsite, loginPage } from './helpers';

test('breaks down page views separately from a custom event with the same name', async ({
  page,
  request,
}) => {
  const auth = await loginPage(page, request);
  const hostname = 'event-properties.example.com';
  const website = await addWebsite(request, auth, 'Event properties', hostname);

  try {
    let cache: string | undefined;

    for (const { url, name, tags } of [
      { url: '/housing', tags: ['Residents', 'Staff'] },
      { url: '/parks', tags: 'Residents' },
      { url: '/rent', tags: null },
      { url: '/housing', name: 'Page views', tags: ['Members'] },
    ]) {
      const response = await request.post('/api/send', {
        headers: cache ? { 'x-umami-cache': cache } : {},
        data: {
          type: 'event',
          payload: { website, hostname, url, name, data: { page_topic: 'Housing', tags } },
        },
      });

      expect(response.status()).toBe(200);
      cache = (await response.json()).cache;
      expect(cache).toBeTruthy();
    }

    await page.goto(`/websites/${website}/events/properties`);
    await page.getByText('Select an event', { exact: true }).click();
    await page.getByRole('option', { name: 'Page views', exact: true }).click();
    const property = page.getByRole('combobox', { name: 'Property' });
    await property.click();
    await page.getByRole('option', { name: 'page_topic' }).click();

    const row = page.getByRole('row').filter({ hasText: 'Housing' });
    await expect(row.getByText('3', { exact: true })).toBeVisible();

    await property.clear();
    await property.click();
    await page.getByRole('option', { name: 'tags' }).click();

    const residents = page.getByRole('row').filter({ hasText: 'Residents' });
    const staff = page.getByRole('row').filter({ hasText: 'Staff' });
    await expect(residents.getByText('2', { exact: true })).toBeVisible();
    await expect(residents).toContainText('67%');
    await expect(staff.getByText('1', { exact: true })).toBeVisible();
    await expect(staff).toContainText('33%');
    await expect(page.getByText('Members', { exact: true })).toHaveCount(0);

    await page.getByRole('combobox').filter({ hasText: /^Page views$/ }).click();
    await page.getByRole('option', { name: 'Page views (Event)', exact: true }).click();
    await expect(property).toHaveValue('');
    await expect(page.getByRole('heading', { name: 'Sessions' })).toBeVisible();

    await property.click();
    await page.getByRole('option', { name: 'page_topic' }).click();
    await expect(row.getByText('1', { exact: true })).toBeVisible();
  } finally {
    await deleteWebsite(request, auth, website);
  }
});
