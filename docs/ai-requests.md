# AI traffic reports

Open **Growth → AI traffic** on a website. Both tabs require authenticated website access. Shared reports cannot read either endpoint.

## Referrals

The summary shows visitors and visits attributed to AI, their share of all matching visits, bounce rate and average visit duration. The chart shows visits over time by provider. A forwarded link can retain its tag, so attribution cannot guarantee a human click.

- Visitor filters select visits. The first recognized pageview in each visit within the selected period receives credit. An unrelated referrer takes priority over an assistant UTM. Conflicting assistant tags are flagged.
- **Add conversion** lets you choose a custom event. The conversion column counts visits that triggered that event at least once. Remove the selection to hide the column.
- Revenue and currency selection stay in the separate Revenue report.
- The four tables group the same AI visits by provider, entry page, channel and detection method. Percentages in each table use all AI visits as the denominator. Only the entry page table is limited to the top 500. Tracker query exclusion prevents recovery of URL parameters.

## Automated requests

This optional integration measures requests observed by your origin or CDN. It does not require changing your tracker or disabling bot filtering. Deploy the Prisma migration `29_add_ai_requests` with the normal database migration process, including when using ClickHouse for visitor analytics. Automated requests use a separate PostgreSQL table.

1. Generate a unique secret per site with `node -p "require('node:crypto').randomBytes(32).toString('hex')"`.
2. Set the Umami server environment variable `AI_AGENT_KEYS` to a JSON object mapping website UUIDs to these 64-character hex secrets. Keep the matching secret on the trusted origin or edge only. Rotate it by replacing both copies.
3. Report document requests after the response status is known. Use only one collection point per request, or propagate the same UUID to deduplicate retries. Exclude assets, analytics endpoints, service probes and pages with sensitive paths. Never expose the token in client code.
4. Check **Automated requests** for counts by provider, role, verification, path and HTTP status. The selected dates use receipt time. Visitor filters do not apply. Removing the key stops new collection. Resetting or deleting a website clears its stored requests.

### Example for a Node server

Call this from the server's response lifecycle for public HTML documents. Pass a sanitized route template such as `/articles/:slug` for paths that contain personal information. Use the actual peer address or an address supplied by a configured trusted reverse proxy. Omit the IP to skip network checks. A background queue can retry failed deliveries with the original request ID.

```js
import { randomUUID } from 'node:crypto';

export async function reportDocument({
  requestId = randomUUID(), path, status, userAgent, ip, verifiedSigner,
}) {
  if (!verifiedSigner && !/GPTBot|OAI-(Search|Ads)Bot|ChatGPT-User|Perplexity(Bot|-User)|Claude(Bot|-SearchBot|-User|-Agent)|Google-Agent/i.test(userAgent)) return;

  const response = await fetch(
    `${process.env.UMAMI_URL}/api/websites/${process.env.UMAMI_WEBSITE_ID}/ai-requests`,
    {
      method: 'POST',
      redirect: 'error',
      headers: {
        Authorization: `Bearer ${process.env.UMAMI_AGENT_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ requestId, path, status, userAgent, ip, verifiedSigner }),
      signal: AbortSignal.timeout(6000),
    },
  );
  if (!response.ok) throw new Error(`Agent report failed (${response.status})`);
}
```

### Trust and privacy

- **Edge signature** means the trusted sender attests that it validated Web Bot Auth using the provider's keys. Set `verifiedSigner` only from a successful verifier for [ChatGPT](https://developers.openai.com/commerce/agent-access) (`https://chatgpt.com`) or [Google-Agent](https://developers.google.com/crawling/docs/crawlers-fetchers/allow-google-agent) (`https://agent.bot.goog`). Umami does not verify the original signature itself. Never forward an inbound `Signature-Agent` header as proof.
- **Provider IP** requires a recognized user agent and a source address matching that role's [OpenAI](https://developers.openai.com/api/docs/bots), [Google](https://developers.google.com/crawling/docs/crawlers-fetchers/allow-google-agent) or [Perplexity](https://docs.perplexity.ai/guides/bots) feed. Only the fixed public lists are fetched. The request IP is never sent to the provider. Lists refresh hourly per process.
- **Unverified** includes recognized agents without matching IP evidence, including Anthropic tokens, missing addresses and unavailable feeds. Unknown user agents are ignored. Browser agents that also run JavaScript may appear in regular analytics. Suppress their tracker at the origin when verified.
- Umami stores the website ID, request UUID, receipt time, sanitized path, status, provider, role and verification method. It discards raw IPs and user agents. Review proxy logging and retention separately. There is no automatic expiry for these rows.
