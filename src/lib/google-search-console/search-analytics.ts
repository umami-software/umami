export type GscSearchDimension = 'query' | 'page' | 'country' | 'device' | 'date';

export type GscSearchType =
  | 'web'
  | 'image'
  | 'video'
  | 'news'
  | 'discover'
  | 'googleNews'
  | 'webMultimodal';

export interface GscSearchAnalyticsRow {
  key: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number | null;
}

export class GscApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'GscApiError';
  }
}

interface GoogleSearchAnalyticsResponse {
  rows?: Array<{
    keys?: string[];
    clicks?: number;
    impressions?: number;
    ctr?: number;
    position?: number;
  }>;
}

async function readGoogleError(response: Response) {
  const body = (await response.json().catch(() => ({}))) as {
    error?: string | { message?: string; status?: string };
  };
  const message = typeof body.error === 'string' ? body.error : body.error?.message;
  return message || `Google Search Console request failed (${response.status}).`;
}

/** Retrieves one dimension report from the Search Analytics API. */
export async function queryGscSearchAnalytics({
  accessToken,
  propertyUrl,
  startDate,
  endDate,
  dimension,
  limit,
  type,
}: {
  accessToken: string;
  propertyUrl: string;
  startDate: string;
  endDate: string;
  dimension: GscSearchDimension;
  limit: number;
  type: GscSearchType;
}): Promise<GscSearchAnalyticsRow[]> {
  const endpoint = new URL(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(propertyUrl)}/searchAnalytics/query`,
  );

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      startDate,
      endDate,
      dimensions: [dimension],
      type,
      aggregationType: 'auto',
      rowLimit: limit,
      startRow: 0,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    throw new GscApiError(await readGoogleError(response), response.status);
  }

  const result = (await response.json()) as GoogleSearchAnalyticsResponse;

  return (result.rows || []).map(row => ({
    key: row.keys?.[0] ?? '',
    clicks: Number(row.clicks ?? 0),
    impressions: Number(row.impressions ?? 0),
    ctr: Number(row.ctr ?? 0),
    position: row.position == null ? null : Number(row.position),
  }));
}
