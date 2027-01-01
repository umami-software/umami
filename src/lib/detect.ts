import path from 'node:path';
import { browserName, detectOS } from 'detect-browser';
import ipaddr from 'ipaddr.js';
import isLocalhost from 'is-localhost-ip';
import maxmind, { type AsnResponse, type CityResponse, type Reader } from 'maxmind';
import { UAParser } from 'ua-parser-js';
import { getIpAddress, stripPort } from '@/lib/ip';
import { safeDecodeURIComponent } from '@/lib/url';

const MAXMIND = 'maxmind';
const MAXMIND_ASN = 'maxmind-asn';

const PROVIDER_HEADERS = [
  // Umami custom headers (cloud mode only)
  ...(process.env.CLOUD_MODE
    ? [
        {
          countryHeader: 'x-umami-client-country',
          regionHeader: 'x-umami-client-region',
          cityHeader: 'x-umami-client-city',
        },
      ]
    : []),
  // Cloudflare headers
  {
    countryHeader: 'cf-ipcountry',
    regionHeader: 'cf-region-code',
    cityHeader: 'cf-ipcity',
  },
  // Vercel headers
  {
    countryHeader: 'x-vercel-ip-country',
    regionHeader: 'x-vercel-ip-country-region',
    cityHeader: 'x-vercel-ip-city',
  },
  // CloudFront headers
  {
    countryHeader: 'cloudfront-viewer-country',
    regionHeader: 'cloudfront-viewer-country-region',
    cityHeader: 'cloudfront-viewer-city',
  },
  // EdgeOne headers (requires custom request headers in Rule Priorities, see: https://edgeone.ai/document/46151)
  {
    countryHeader: 'eo-ipcountry',
    regionHeader: 'eo-region-code',
    cityHeader: 'eo-ipcity',
  },
];

export function getDevice(userAgent: string, screen: string = '') {
  const { device } = UAParser(userAgent);

  const [width] = screen.split('x');

  const type = device?.type || 'desktop';

  if (type === 'desktop' && screen && +width <= 1920) {
    return 'laptop';
  }

  return type;
}

function getRegionCode(country: string, region: string) {
  if (!country || !region) {
    return undefined;
  }

  return region.includes('-') ? region : `${country}-${region}`;
}

function decodeHeader(s: string | undefined | null): string | undefined | null {
  if (s === undefined || s === null) {
    return s;
  }

  return Buffer.from(s, 'latin1').toString('utf-8');
}

async function isLocalIp(ip: string) {
  try {
    return await isLocalhost(ip);
  } catch {
    return false;
  }
}

function getCityDb(): Promise<Reader<CityResponse>> {
  // Cache the promise so concurrent first requests share one load instead of each reading
  // the ~50 MB file into memory. A failed load is not cached, so the next request retries.
  globalThis[MAXMIND] ??= maxmind
    .open<CityResponse>(
      process.env.GEOLITE_DB_PATH || path.resolve(process.cwd(), 'geo', 'GeoLite2-City.mmdb'),
    )
    .catch(e => {
      delete globalThis[MAXMIND];
      throw e;
    });

  return globalThis[MAXMIND];
}

export async function getLocation(ip: string = '', headers: Headers, skipHeaders: boolean) {
  const cleanIp = stripPort(ip);

  // Ignore local or invalid ips
  if (!cleanIp || !ipaddr.isValid(cleanIp) || (await isLocalIp(cleanIp))) {
    return null;
  }

  if (!skipHeaders && !process.env.SKIP_LOCATION_HEADERS) {
    for (const provider of PROVIDER_HEADERS) {
      const countryHeader = headers.get(provider.countryHeader);
      if (countryHeader) {
        const country = decodeHeader(countryHeader);
        const region = decodeHeader(headers.get(provider.regionHeader));
        const city = decodeHeader(headers.get(provider.cityHeader));

        return {
          country,
          region: getRegionCode(country, region),
          city,
        };
      }
    }
  }

  // Database lookup
  const result = (await getCityDb()).get(cleanIp);

  if (result) {
    const country = result.country?.iso_code ?? result?.registered_country?.iso_code;
    const region = result.subdivisions?.[0]?.iso_code;
    const city = result.city?.names?.en;

    return {
      country,
      region: getRegionCode(country, region),
      city,
    };
  }
}

export async function getClientInfo(request: Request, payload: Record<string, any>) {
  const userAgent = payload?.userAgent || request.headers.get('user-agent');
  const ip = payload?.ip || getIpAddress(request.headers);
  const location = await getLocation(ip, request.headers, !!payload?.ip);
  const country = safeDecodeURIComponent(location?.country);
  const region = safeDecodeURIComponent(location?.region);
  const city = safeDecodeURIComponent(location?.city);
  const browser = payload?.browser ?? browserName(userAgent);
  const os = payload?.os ?? (detectOS(userAgent) as string);
  const device = payload?.device ?? getDevice(userAgent, payload?.screen);

  return { userAgent, browser, os, ip, country, region, city, device };
}

export async function hasBlockedIp(clientIp: string) {
  if (!clientIp) {
    return false;
  }

  return hasIgnoredIp(clientIp) || (await hasIgnoredAsn(clientIp));
}

function getAsnDb(): Promise<Reader<AsnResponse> | null> {
  // Cache the promise so concurrent first requests share one load. A missing or
  // unreadable file disables the check (logged once) instead of failing collection.
  if (!globalThis[MAXMIND_ASN]) {
    globalThis[MAXMIND_ASN] = maxmind
      .open<AsnResponse>(
        process.env.GEOLITE_ASN_DB_PATH || path.resolve(process.cwd(), 'geo', 'GeoLite2-ASN.mmdb'),
      )
      .catch(e => {
        console.error('IGNORE_ASN is set but the ASN database could not be loaded:', e);
        return null;
      });
  }

  return globalThis[MAXMIND_ASN];
}

async function hasIgnoredAsn(clientIp: string) {
  const ignoreAsns = process.env.IGNORE_ASN;

  if (!ignoreAsns) {
    return false;
  }

  const ip = stripPort(clientIp);

  if (!ipaddr.isValid(ip)) {
    return false;
  }

  const asn = (await getAsnDb())?.get(ip)?.autonomous_system_number;

  if (!asn) {
    return false;
  }

  return ignoreAsns.split(',').some(n => Number(n.trim().replace(/^AS/i, '')) === asn);
}

// The same address can be written several ways (zero padded or upper case IPv6, IPv4-mapped IPv6).
function isSameAddress(a: string, b: string) {
  try {
    return ipaddr.process(a).toString() === ipaddr.process(b).toString();
  } catch {
    return false;
  }
}

function hasIgnoredIp(clientIp: string) {
  const ignoreIps = process.env.IGNORE_IP;

  if (!ignoreIps) {
    return false;
  }

  const ips = ignoreIps.split(',').map(n => n.trim());

  return ips.some(ip => {
    if (ip === clientIp || isSameAddress(ip, clientIp)) {
      return true;
    }

    // CIDR notation
    if (ip.indexOf('/') > 0) {
      try {
        const addr = ipaddr.parse(clientIp);
        const range = ipaddr.parseCIDR(ip);

        if (addr.kind() === range[0].kind() && addr.match(range)) {
          return true;
        }
      } catch {
        // Ignore parsing errors
      }
    }

    return false;
  });
}
