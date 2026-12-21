import { describe, expect, test } from 'vitest';
import { bucketGscRows, generateGscTimeSeries } from './chart';

const rows = [
  {
    key: '2026-12-20',
    clicks: 10,
    impressions: 100,
    ctr: 0.1,
    position: 4,
  },
  {
    key: '2026-12-21',
    clicks: 20,
    impressions: 200,
    ctr: 0.1,
    position: 6,
  },
];

describe('Google Search Console chart data', () => {
  test('aggregates weekly metrics and weights average position by impressions', () => {
    const clicks = bucketGscRows(rows, 'week', 'clicks');
    const position = bucketGscRows(rows, 'week', 'position');

    expect(clicks).toHaveLength(1);
    expect(clicks[0].y).toBe(30);
    expect(position[0].y).toBeCloseTo((4 * 100 + 6 * 200) / 300);
  });

  test('keeps weekly chart coordinates as parseable dates', () => {
    const buckets = bucketGscRows(rows, 'week', 'clicks');
    const series = generateGscTimeSeries(
      buckets,
      new Date('2026-12-20T00:00:00'),
      new Date('2026-12-27T00:00:00'),
      'week',
    );

    expect(series.map(point => point.x)).toEqual(['2026-12-20', '2026-12-27']);
    expect(series.every(point => Number.isFinite(new Date(point.x).getTime()))).toBe(true);
    expect(series.map(point => point.y)).toEqual([30, null]);
  });

  test('keeps position null when Google supplies no position for a bucket', () => {
    const noPosition = [{ ...rows[0], position: null }];

    expect(bucketGscRows(noPosition, 'day', 'position')[0].y).toBeNull();
  });

  test('uses the actual Sunday bucket start around the year boundary', () => {
    const boundaryRows = [
      {
        key: '2027-01-01',
        clicks: 10,
        impressions: 100,
        ctr: 0.1,
        position: 4,
      },
    ];

    const buckets = bucketGscRows(boundaryRows, 'week', 'clicks');

    expect(buckets).toEqual([{ x: '2026-12-27', y: 10 }]);

    const series = generateGscTimeSeries(
      buckets,
      new Date('2026-12-27T00:00:00'),
      new Date('2027-01-03T00:00:00'),
      'week',
    );

    expect(series.map(point => point.x)).toEqual(['2026-12-27', '2027-01-03']);
    expect(series.map(point => point.y)).toEqual([10, null]);
  });
});
