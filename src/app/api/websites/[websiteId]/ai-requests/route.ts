import { z } from 'zod';
import { acceptsAgentReport, agentKey, identifyAgent } from '@/lib/ai-agents';
import prisma from '@/lib/prisma';
import { parseRequest } from '@/lib/request';
import { badRequest, json, notFound, ok, unauthorized } from '@/lib/response';
import { canViewAuthenticatedWebsite } from '@/permissions';
import { agentRange, agentReport } from './schema';

type Context = { params: Promise<{ websiteId: string }> };

export async function POST(request: Request, { params }: Context) {
  const { websiteId } = await params;
  if (
    !z.uuid().safeParse(websiteId).success ||
    !acceptsAgentReport(websiteId, request.headers.get('authorization'))
  )
    return unauthorized();
  const parsed = agentReport.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest();
  const { requestId, path, status, userAgent, ip, verifiedSigner } = parsed.data;
  const identity = await identifyAgent(userAgent, ip, verifiedSigner);
  if (!identity) return ok();
  // Resolve the site on the primary and hold the row lock through insertion.
  const result = await prisma.writeRawQuery(
    `
   with site as (
     select website_id from website where website_id = {{websiteId::uuid}} and deleted_at is null for share
   ), recorded as (
     insert into ai_request (website_id,request_id,url_path,status,provider,role,verification)
     select website_id, {{requestId::uuid}}, {{path}}, {{status::smallint}}, {{provider}}, {{role}}, {{verification}} from site
     on conflict (website_id,request_id) do nothing
   )
   select website_id from site`,
    { websiteId, requestId, path, status, ...identity },
  );
  return result.length ? ok() : notFound();
}

export async function GET(request: Request, { params }: Context) {
  const { auth, query, error } = await parseRequest(request, agentRange);
  if (error) return error();
  const { websiteId } = await params;
  if (!z.uuid().safeParse(websiteId).success) return badRequest();
  if (!(await canViewAuthenticatedWebsite(auth, websiteId))) return unauthorized();
  const groups = await prisma.rawQuery(
    `select provider, role, verification, url_path as "urlPath", status, count(*) as requests
     from ai_request
     where website_id = {{websiteId::uuid}} and created_at between {{startDate}} and {{endDate}}
     group by provider, role, verification, url_path, status
     order by requests desc, provider, role, verification, url_path, status
     limit 501`,
    { websiteId, startDate: new Date(query.startAt), endDate: new Date(query.endAt) },
  );
  return json({
    enabled: !!agentKey(websiteId),
    rows: groups.slice(0, 500).map(row => ({ ...row, requests: Number(row.requests) })),
    truncated: groups.length > 500,
  });
}
