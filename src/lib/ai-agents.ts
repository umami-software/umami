import { timingSafeEqual } from 'node:crypto';
import { BlockList, isIP } from 'node:net';
import ipaddr from 'ipaddr.js';

// Only an authenticated origin/edge may submit its observed IP or verified signer.
// Each website uses a separate random ingestion token, never a tracker credential.
export function agentKey(websiteId: string): string | undefined {
  try {
    const keys = JSON.parse(process.env.AI_AGENT_KEYS || '{}');
    const matches = Object.keys(keys).filter(id => id.toLowerCase() === websiteId.toLowerCase());
    if (matches.length !== 1) return;
    const key = keys[matches[0]];
    if (typeof key === 'string' && /^[a-f0-9]{64}$/i.test(key)) return key;
  } catch {
    // Fail closed on invalid configuration.
  }
}

export function acceptsAgentReport(websiteId: string, authorization: string | null) {
  const key = agentKey(websiteId);
  if (!key || !authorization) return false;
  const expected = Buffer.from(`Bearer ${key}`);
  const supplied = Buffer.from(authorization);
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

const agents = [
  {
    token: 'OAI-SearchBot',
    provider: 'OpenAI',
    role: 'search',
    feed: 'https://openai.com/searchbot.json',
  },
  { token: 'GPTBot', provider: 'OpenAI', role: 'training', feed: 'https://openai.com/gptbot.json' },
  {
    token: 'ChatGPT-User',
    provider: 'OpenAI',
    role: 'fetch',
    feed: 'https://openai.com/chatgpt-user.json',
  },
  {
    token: 'OAI-AdsBot',
    provider: 'OpenAI',
    role: 'review',
    feed: 'https://openai.com/adsbot.json',
  },
  {
    token: 'PerplexityBot',
    provider: 'Perplexity',
    role: 'search',
    feed: 'https://www.perplexity.ai/perplexitybot.json',
  },
  {
    token: 'Perplexity-User',
    provider: 'Perplexity',
    role: 'fetch',
    feed: 'https://www.perplexity.ai/perplexity-user.json',
  },
  {
    token: 'Google-Agent',
    provider: 'Google',
    role: 'agent',
    feed: 'https://developers.google.com/static/crawling/ipranges/user-triggered-agents.json',
  },
  { token: 'ClaudeBot', provider: 'Anthropic', role: 'training', feed: null },
  { token: 'Claude-SearchBot', provider: 'Anthropic', role: 'search', feed: null },
  { token: 'Claude-User', provider: 'Anthropic', role: 'fetch', feed: null },
  { token: 'Claude-Agent', provider: 'Anthropic', role: 'agent', feed: null },
].map(({ token, ...agent }) => ({
  ...agent,
  match: new RegExp(`(?:^|[\\s;(])${token}(?=$|[\\s;/)])`, 'i'),
}));

const cache = new Map<string, { expires: number; ranges: Promise<BlockList | null> }>();

async function downloadRanges(feed: string) {
  const response = await fetch(feed, {
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) throw new Error('Provider IP ranges unavailable');
  const { prefixes } = await response.json();
  const ranges = new BlockList();
  for (const { ipv4Prefix, ipv6Prefix } of prefixes) {
    const prefix = ipv4Prefix || ipv6Prefix;
    if (typeof prefix !== 'string') continue;
    const [ip, bits, extra] = prefix.split('/');
    if (extra !== undefined || !/^\d{1,3}$/.test(bits)) continue;
    const family = isIP(ip);
    if (family && Number(bits) > 0 && Number(bits) <= (family === 4 ? 32 : 128))
      ranges.addSubnet(ip, Number(bits), family === 4 ? 'ipv4' : 'ipv6');
  }
  return ranges;
}

async function inProviderNetwork(feed: string, ip: string) {
  let entry = cache.get(feed);
  // An expired list must not verify an IP after a provider has released it.
  if (!entry || entry.expires <= Date.now()) {
    const fresh = {
      expires: Date.now() + 3600000,
      ranges: downloadRanges(feed).catch(() => {
        fresh.expires = Date.now() + 60000;
        return null;
      }),
    };
    cache.set(feed, fresh);
    entry = fresh;
  }
  const ranges = await entry.ranges;
  const address = ipaddr.process(ip);
  return ranges?.check(address.toString(), address.kind()) ?? false;
}

export async function identifyAgent(userAgent: string, ip?: string, verifiedSigner?: string) {
  if (verifiedSigner === 'https://chatgpt.com' || verifiedSigner === 'https://agent.bot.goog') {
    return {
      provider: verifiedSigner === 'https://chatgpt.com' ? 'OpenAI' : 'Google',
      role: 'agent',
      verification: 'edgeSignature',
    };
  }
  const agent = agents.find(({ match }) => match.test(userAgent));
  if (!agent) return null;
  const verified = agent.feed && ip && (await inProviderNetwork(agent.feed, ip));
  return {
    provider: agent.provider,
    role: agent.role,
    verification: verified ? 'network' : 'declared',
  };
}
