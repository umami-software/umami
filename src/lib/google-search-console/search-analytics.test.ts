import { beforeEach, expect, test, vi } from 'vitest';
import {
    GscApiError,
    queryGscSearchAnalytics,
    type GscSearchType,
} from './search-analytics';

const fetchMock = vi.fn<typeof fetch>();

const baseParams = {
    accessToken: 'test-access-token',
    propertyUrl: 'https://example.com/',
    startDate: '2026-01-01',
    endDate: '2026-01-31',
    dimension: 'query' as const,
    limit: 100,
    type: 'web' as const,
};

function jsonResponse(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });
}

beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
});

test('sends the expected Search Analytics API request', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ rows: [] }));

    await queryGscSearchAnalytics(baseParams);

    expect(fetchMock).toHaveBeenCalledOnce();

    const [url, options] = fetchMock.mock.calls[0];

    expect(String(url)).toBe(
        'https://www.googleapis.com/webmasters/v3/sites/https%3A%2F%2Fexample.com%2F/searchAnalytics/query',
    );

    expect(options).toMatchObject({
        method: 'POST',
        headers: {
            Authorization: 'Bearer test-access-token',
            'Content-Type': 'application/json',
        },
        cache: 'no-store',
    });

    expect(JSON.parse(options?.body as string)).toEqual({
        startDate: '2026-01-01',
        endDate: '2026-01-31',
        dimensions: ['query'],
        type: 'web',
        aggregationType: 'auto',
        rowLimit: 100,
        startRow: 0,
    });
});

test.each([
    ['query', 'web'],
    ['page', 'image'],
    ['country', 'video'],
    ['device', 'news'],
    ['date', 'discover'],
    ['query', 'googleNews'],
    ['page', 'webMultimodal'],
] as const)(
    'sends dimension %s and search type %s',
    async (dimension, type) => {
        fetchMock.mockResolvedValue(jsonResponse({ rows: [] }));

        await queryGscSearchAnalytics({
            ...baseParams,
            dimension,
            type: type as GscSearchType,
        });

        const body = JSON.parse(fetchMock.mock.calls[0][1]?.body as string);

        expect(body.dimensions).toEqual([dimension]);
        expect(body.type).toBe(type);
    },
);

test('maps Google response rows into the internal row format', async () => {
    fetchMock.mockResolvedValue(
        jsonResponse({
            rows: [
                {
                    keys: ['react tutorial'],
                    clicks: 120,
                    impressions: 2400,
                    ctr: 0.05,
                    position: 3.4,
                },
                {
                    keys: ['nextjs tutorial'],
                    clicks: 50,
                    impressions: 1000,
                    ctr: 0.05,
                    position: 5.2,
                },
            ],
        }),
    );

    await expect(queryGscSearchAnalytics(baseParams)).resolves.toEqual([
        {
            key: 'react tutorial',
            clicks: 120,
            impressions: 2400,
            ctr: 0.05,
            position: 3.4,
        },
        {
            key: 'nextjs tutorial',
            clicks: 50,
            impressions: 1000,
            ctr: 0.05,
            position: 5.2,
        },
    ]);
});

test('uses an empty key when Google omits the dimension key', async () => {
    fetchMock.mockResolvedValue(
        jsonResponse({
            rows: [{ clicks: 10, impressions: 100, ctr: 0.1, position: 2 }],
        }),
    );

    const rows = await queryGscSearchAnalytics(baseParams);

    expect(rows[0].key).toBe('');
});

test('defaults missing metric values to zero', async () => {
    fetchMock.mockResolvedValue(
        jsonResponse({
            rows: [{}],
        }),
    );

    await expect(queryGscSearchAnalytics(baseParams)).resolves.toEqual([
        {
            key: '',
            clicks: 0,
            impressions: 0,
            ctr: 0,
            position: null,
        },
    ]);
});

test('preserves a missing position as null instead of fabricating zero', async () => {
    fetchMock.mockResolvedValue(
        jsonResponse({
            rows: [
                { keys: ['discover result'], clicks: 10, impressions: 100, ctr: 0.1 },
            ],
        }),
    );

    const rows = await queryGscSearchAnalytics({
        ...baseParams,
        type: 'discover',
    });

    expect(rows[0].position).toBeNull();
});

test('preserves an actual zero position', async () => {
    fetchMock.mockResolvedValue(
        jsonResponse({
            rows: [
                {
                    keys: ['example'],
                    clicks: 1,
                    impressions: 10,
                    ctr: 0.1,
                    position: 0,
                },
            ],
        }),
    );

    const rows = await queryGscSearchAnalytics(baseParams);

    expect(rows[0].position).toBe(0);
});

test('returns an empty array when Google has no rows', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}));

    await expect(queryGscSearchAnalytics(baseParams)).resolves.toEqual([]);
});

test.each([401, 403, 429, 500])(
    'throws GscApiError when Google responds with HTTP %s',
    async status => {
        fetchMock.mockResolvedValue(
            jsonResponse({ error: { message: 'Google API failure' } }, status),
        );

        await expect(queryGscSearchAnalytics(baseParams)).rejects.toMatchObject({
            name: 'GscApiError',
            message: 'Google API failure',
            status,
        });
    },
);

test('uses a fallback message when Google returns an unstructured error', async () => {
    fetchMock.mockResolvedValue(
        new Response('not-json', { status: 502 }),
    );

    await expect(queryGscSearchAnalytics(baseParams)).rejects.toMatchObject({
        name: 'GscApiError',
        message: 'Google Search Console request failed (502).',
        status: 502,
    });
});

test('exposes the Google API error status through GscApiError', () => {
    const error = new GscApiError('Permission denied', 403);

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('GscApiError');
    expect(error.message).toBe('Permission denied');
    expect(error.status).toBe(403);
});
