import JSZip from 'jszip';
import { toSpreadsheetCsv } from '@/lib/csv';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { canViewAuthenticatedWebsite } from '@/permissions';
import { getEventMetrics, getPageviewMetrics, getSessionMetrics } from '@/queries/sql';
import { exportQuerySchema } from '../analytics-schema';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, query, error } = await parseRequest(request, exportQuerySchema);

  if (error) {
    return error();
  }

  const { websiteId } = await params;

  if (!(await canViewAuthenticatedWebsite(auth, websiteId))) {
    return unauthorized();
  }

  const { limit } = query;
  const filters = await getQueryFilters(query, websiteId);

  const [events, pages, referrers, browsers, os, devices, countries] = await Promise.all([
    getEventMetrics(websiteId, { type: 'event', limit }, filters),
    getPageviewMetrics(websiteId, { type: 'path', limit }, filters),
    getPageviewMetrics(websiteId, { type: 'referrer', limit }, filters),
    getSessionMetrics(websiteId, { type: 'browser', limit }, filters),
    getSessionMetrics(websiteId, { type: 'os', limit }, filters),
    getSessionMetrics(websiteId, { type: 'device', limit }, filters),
    getSessionMetrics(websiteId, { type: 'country', limit }, filters),
  ]);

  const zip = new JSZip();

  const parse = (data: any) => toSpreadsheetCsv(data, { header: true, skipEmptyLines: true });

  zip.file('events.csv', parse(events));
  zip.file('pages.csv', parse(pages));
  zip.file('referrers.csv', parse(referrers));
  zip.file('browsers.csv', parse(browsers));
  zip.file('os.csv', parse(os));
  zip.file('devices.csv', parse(devices));
  zip.file('countries.csv', parse(countries));

  const content = await zip.generateAsync({ type: 'nodebuffer' });
  const base64 = content.toString('base64');

  return json({ zip: base64 });
}
