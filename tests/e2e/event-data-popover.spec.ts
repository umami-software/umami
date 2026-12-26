import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import { MAX_DATA_KEYS } from '../../src/lib/constants';
import { uuid } from '../../src/lib/crypto';
import { type Auth, authHeaders, deleteWebsite, loginPage, umamiUser } from './helpers';

// The properties popover used to grow past the screen for events with many properties, with no
// way to scroll to the rest. jsdom has no layout, so only a browser test can catch that.
const EVENT_NAME = 'many-properties';
const LAST_PROPERTY = `property-${MAX_DATA_KEYS}`;

async function createWebsite(request: APIRequestContext, auth: Auth, websiteId: string) {
  const response = await request.post('/api/websites', {
    headers: authHeaders(auth),
    data: {
      id: websiteId,
      createdBy: umamiUser.id,
      name: 'Event data popover test',
      domain: 'event-data-popover-test.com',
    },
  });
  expect(response.status()).toBe(200);
}

/** Records an event with as many properties as it can store and returns its session id. */
async function sendEvent(request: APIRequestContext, websiteId: string): Promise<string> {
  const response = await request.post('/api/send', {
    headers: {
      // The default Playwright user agent can be dropped as a bot.
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
    },
    data: {
      type: 'event',
      payload: {
        website: websiteId,
        hostname: 'event-data-popover-test.com',
        url: '/',
        name: EVENT_NAME,
        data: Object.fromEntries(
          Array.from({ length: MAX_DATA_KEYS }, (_, index) => [
            `property-${String(index + 1).padStart(2, '0')}`,
            `value ${index + 1}`,
          ]),
        ),
      },
    },
  });
  expect(response.status()).toBe(200);

  const { sessionId } = await response.json();
  expect(sessionId).toBeTruthy();

  return sessionId;
}

async function expectPopoverFitsAndScrolls(page: Page) {
  // The properties button sits right after the event name.
  await page
    .getByText(EVENT_NAME, { exact: true })
    .first()
    .locator('xpath=following::button[1]')
    .click();

  const popover = page.locator('[data-slot="popover-content"]');
  const lastProperty = popover.getByText(LAST_PROPERTY, { exact: true });
  await expect(lastProperty).toBeAttached();

  const viewport = page.viewportSize();
  if (!viewport) throw new Error('page has no viewport');

  // Retried, because the popover moves and resizes while it opens.
  await expect(async () => {
    const box = await popover.boundingBox();
    if (!box) throw new Error('popover has no bounding box');

    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  }).toPass({ timeout: 5000 });

  await expect(lastProperty).not.toBeInViewport();
  await popover.hover();
  await page.mouse.wheel(0, 10000);
  await expect(lastProperty).toBeInViewport({ ratio: 1 });
}

test.describe('Event properties popover with a long list', () => {
  let auth: Auth;
  let sessionId: string;
  const websiteId = uuid();

  test.beforeEach(async ({ page, request }) => {
    auth = await loginPage(page, request);
    await createWebsite(request, auth, websiteId);
    sessionId = await sendEvent(request, websiteId);
  });

  test.afterEach(async ({ request }) => {
    await deleteWebsite(request, auth, websiteId);
  });

  test.describe('desktop', () => {
    test.use({ viewport: { width: 1440, height: 600 } });

    test('stays on screen and scrolls to the last property in event activity', async ({ page }) => {
      await page.goto(`/websites/${websiteId}/events/activity`);
      await expectPopoverFitsAndScrolls(page);
    });
  });

  test.describe('phone', () => {
    test.use({ viewport: { width: 375, height: 700 } });

    test('stays on screen and scrolls to the last property in session details', async ({
      page,
    }) => {
      await page.goto(`/websites/${websiteId}/sessions?session=${sessionId}`);
      await expectPopoverFitsAndScrolls(page);
    });
  });
});
