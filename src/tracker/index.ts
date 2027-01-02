import { createErrorCollector, type ErrorCaptureOptions } from './errors';

export type { ErrorCaptureOptions } from './errors';

/** Public types for the browser tracker. */
export type TrackedProperties = {
  /**
   * Hostname of server
   *
   * @description extracted from `window.location.hostname`
   * @example 'analytics.umami.is'
   */
  hostname?: string;

  /** Distinct ID associated with the current visitor. */
  id?: string;

  /**
   * Value mixed into the server's session salt. Only used when the server sets ENABLE_CLIENT_SALT.
   *
   * @example '2026-10-30' (rotates sessions daily)
   */
  salt?: string;

  /**
   * Browser language
   *
   * @description extracted from `window.navigator.language`
   * @example 'en-US', 'fr-FR'
   */
  language?: string;

  /**
   * Page referrer
   *
   * @description extracted from `document.referrer`
   * @example 'https://analytics.umami.is/docs/getting-started'
   */
  referrer?: string;

  /**
   * Screen dimensions
   *
   * @description extracted from `window.screen.width` and `window.screen.height`
   * @example '1920x1080', '2560x1440'
   */
  screen?: string;

  /** Tag configured on the tracker script. */
  tag?: string;

  /**
   * Page title
   *
   * @description extracted from `document.querySelector('head > title')`
   * @example 'umami'
   */
  title?: string;

  /**
   * Page url
   *
   * @description normalized from `window.location.href`
   * @example 'https://analytics.umami.is/docs/getting-started'
   */
  url?: string;

  /**
   * Website ID (required)
   *
   * @example 'b59e9c65-ae32-47f1-8400-119fcf4861c4'
   */
  website: string;
};

export type WithRequired<T, K extends keyof T> = T & { [P in K]-?: T[P] };

export type EventDataValue = boolean | number | string | null | EventData | EventDataValue[];

/**
 *
 * Event Data can work with any JSON data. There are a few rules in place to maintain performance.
 * - Numbers have a max precision of 4.
 * - Strings have a max length of 500.
 * - Arrays are converted to a String, with the same max length of 500.
 * - Objects have a max of 50 properties. Arrays are considered 1 property.
 */
export interface EventData {
  [key: string]: EventDataValue | undefined;
}

export type EventProperties = {
  /**
   * NOTE: event names will be truncated past 50 characters
   */
  name: string;
  data?: EventData;
} & WithRequired<TrackedProperties, 'website'>;
export type PageViewProperties = WithRequired<TrackedProperties, 'website'>;
export type CustomEventFunction = (
  props: PageViewProperties,
) => EventProperties | PageViewProperties;

export type UmamiTracker = {
  /** Capture an exception when data-errors is enabled. Never throws. */
  captureException: (error: unknown, options?: ErrorCaptureOptions) => Promise<void>;
  track: {
    /**
     * Track a page view
     *
     * @example ```
     * umami.track();
     * ```
     */
    (): Promise<void>;

    /**
     * Track an event with a given name
     *
     * NOTE: event names will be truncated past 50 characters
     *
     * @example ```
     * umami.track('signup-button');
     * ```
     */
    (eventName: string): Promise<void>;

    /**
     * Tracks an event with dynamic data.
     *
     * NOTE: event names will be truncated past 50 characters
     *
     * When tracking events, the default properties are included in the payload. This is equivalent to running:
     *
     * ```js
     * umami.track(props => ({
     *   ...props,
     *   name: 'signup-button',
     *   data: {
     *     name: 'newsletter',
     *     id: 123
     *   }
     * }));
     * ```
     *
     * @example ```
     * umami.track('signup-button', { name: 'newsletter', id: 123 });
     * ```
     */
    (eventName: string, obj: EventData): Promise<void>;

    /**
     * Tracks a page view with custom properties
     *
     * @example ```
     * umami.track({ website: 'e676c9b4-11e4-4ef1-a4d7-87001773e9f2', url: '/home', title: 'Home page' });
     * ```
     */
    (properties: PageViewProperties): Promise<void>;

    /**
     * Tracks an event with fully customizable dynamic data
     * If you don't specify any `name` and/or `data`, it will be treated as a page view
     *
     * @example ```
     * umami.track((props) => ({ ...props, url: path }));
     * ```
     */
    (eventFunction: CustomEventFunction): Promise<void>;
  };
  identify: {
    /**
     * Identify a visitor with optional associated data.
     *
     * @example ```
     * umami.identify('user-123', { plan: 'pro' });
     * ```
     */
    (id: string, data?: EventData): Promise<void>;

    /**
     * Associate data with the current visitor. An `id` string sets the Distinct ID.
     *
     * @example ```
     * umami.identify({ id: 'user-123', plan: 'pro' });
     * ```
     */
    (data: EventData & { id?: string }): Promise<void>;
  };
  getSession: () => {
    cache: string | undefined;
    website: string | null;
  };
};

declare global {
  interface Window {
    umami: UmamiTracker;
    umamiConfig?: UmamiConfig;
  }
}

export type BeforeSend = (
  type: string,
  payload: Record<string, unknown>,
) =>
  | Record<string, unknown>
  | null
  | undefined
  | Promise<Record<string, unknown> | null | undefined>;

export type UmamiConfig = {
  websiteId?: string;
  hostUrl?: string;
  autoTrack?: boolean;
  autoPageview?: boolean;
  doNotTrack?: boolean;
  excludeSearch?: boolean;
  excludeHash?: boolean;
  domains?: string | string[];
  tag?: string;
  distinctId?: string;
  salt?: string;
  /** Generates the salt from the current UTC time. Ignored when `salt` is set. */
  saltRotation?: 'hourly' | 'daily' | 'weekly' | 'monthly';
  beforeSend?: BeforeSend | string;
  errors?: boolean;
  release?: string;
  environment?: string;
  performance?: boolean;
  fetchCredentials?: RequestCredentials;
  [key: string]: unknown;
};

type Payload = Record<string, unknown>;
type TrackerWindow = Window &
  typeof globalThis & {
    doNotTrack?: string | number | null;
    navigator: Navigator & {
      msDoNotTrack?: string | number | null;
    };
  };
type TrackerDocument = Document & {
  currentScript: HTMLScriptElement | null;
  prerendering?: boolean;
};
type MetricEntry = PerformanceEntry & {
  activationStart: number;
  duration: number;
  hadRecentInput: boolean;
  interactionId: number;
  responseStart: number;
  startTime: number;
  value: number;
};
(window => {
  const {
    screen: { width, height },
    navigator: { language, doNotTrack: ndnt, msDoNotTrack: msdnt },
    location,
    document,
    history,
    top,
    doNotTrack,
  } = window;
  const { currentScript, referrer } = document as TrackerDocument;
  const globalConfig = window.umamiConfig || {};
  if (!currentScript && !globalConfig.websiteId) return;

  const { hostname, href, origin } = location;

  let localStorage: Storage | undefined;
  try {
    localStorage = href.startsWith('data:') ? undefined : window.localStorage;
  } catch {
    /* (DOMException) SecurityError: Access is denied for this document. */
  }

  const _data = 'data-';
  const _false = 'false';
  const _true = 'true';
  const attr = currentScript ? currentScript.getAttribute.bind(currentScript) : () => null;
  const toCamelCase = (value: string) =>
    value.replace(/-([a-z])/g, match => match[1].toUpperCase());
  const config = (value: string): string | null => {
    const fromAttr = attr(`${_data}${value}`);
    if (fromAttr != null) return fromAttr;

    const fromGlobal = (globalConfig as Record<string, unknown>)[toCamelCase(value)];
    if (fromGlobal == null || typeof fromGlobal === 'function') return null;
    return Array.isArray(fromGlobal) ? fromGlobal.join(',') : String(fromGlobal);
  };

  const getBeforeSend = (): BeforeSend | undefined => {
    const name = config('before-send');
    const callback = name
      ? (window as unknown as Record<string, unknown>)[name]
      : (globalConfig as Record<string, unknown>).beforeSend;
    return typeof callback === 'function' ? (callback as BeforeSend) : undefined;
  };

  const website = config('website-id');
  const hostUrl = config('host-url');
  const distinctId = config('distinct-id') || undefined;
  const tag = config('tag') || undefined;
  const salt = config('salt') || undefined;
  const saltRotation = config('salt-rotation');
  const autoTrack = config('auto-track') !== _false;
  const dnt = config('do-not-track') === _true;
  const excludeSearch = config('exclude-search') === _true;
  const excludeHash = config('exclude-hash') === _true;
  const domain = config('domains') || '';
  const credentials = (config('fetch-credentials') || 'omit') as RequestCredentials;
  const perf = config('performance') === _true;
  const autoPageview = config('auto-pageview') !== _false;

  const domains = domain.split(',').map(n => n.trim());
  const host =
    hostUrl ||
    '__COLLECT_API_HOST__' ||
    (currentScript ? currentScript.src.split('/').slice(0, -1).join('/') : '');

  if (!currentScript && !host) return;

  const endpoint = `${host.replace(/\/$/, '')}__COLLECT_API_ENDPOINT__`;
  const screen = `${width}x${height}`;
  const eventRegex = /data-umami-event-([\w-_]+)/;
  const eventNameAttribute = `${_data}umami-event`;
  const delayDuration = 300;

  /* Helper functions */

  const normalize = (raw: string | URL): string => {
    if (!raw) return raw as string;
    try {
      const u = new URL(raw, location.href);
      if (excludeSearch) u.search = '';
      if (excludeHash) u.hash = '';
      return u.toString();
    } catch {
      return raw as string;
    }
  };

  // Strip the origin from same-origin referrers so the referrer domain
  // is never saved when it matches the current hostname
  const stripOrigin = (url: string): string =>
    url === origin || url?.startsWith(`${origin}/`) ? url.slice(origin.length) : url;

  // Evaluated per payload so a long-lived page still rotates.
  const getSalt = () => {
    if (salt) return salt;
    const length = { hourly: 13, daily: 10, weekly: 10, monthly: 7 }[saltRotation as string];
    if (!length) return undefined;
    const now = new Date();
    if (saltRotation === 'weekly') now.setUTCDate(now.getUTCDate() - now.getUTCDay());
    return now.toISOString().slice(0, length);
  };

  const getPayload = () => ({
    website,
    screen,
    language,
    title: document.title,
    hostname,
    url: currentUrl,
    referrer: stripOrigin(currentRef),
    tag,
    id: identity ? identity : undefined,
    salt: getSalt(),
  });

  const hasDoNotTrack = () => {
    const dnt = doNotTrack || ndnt || msdnt;
    return dnt === 1 || dnt === '1' || dnt === 'yes';
  };

  /* Event handlers */

  const trackUrlChange = (url: string) => {
    const normalized = normalize(url);

    // The URL may already have been handled by the pushState/replaceState hook
    // (e.g. a router calling replaceState while handling popstate). Returning
    // early keeps currentRef pointing at the previous page, so the pending
    // pageview does not report itself as its own referrer.
    if (normalized === currentUrl) return;

    if (typeof flushPerformance === 'function') {
      flushPerformance();
    }

    // A redirect changes the URL again before the delayed page view is sent. Count only the
    // final URL, with the last counted page as its referrer.
    if (pendingPageview === undefined || currentCounted) currentRef = currentUrl;
    currentUrl = normalized;
    currentCounted = false;

    if (autoPageview) {
      clearTimeout(pendingPageview);
      pendingPageview = setTimeout(() => {
        pendingPageview = undefined;
        track();
      }, delayDuration);
    }
  };

  const handlePush = (_state: unknown, _title: string, url?: string | URL | null) => {
    if (url) trackUrlChange(location.href);
  };

  // Back/Forward navigations fire `popstate` without touching pushState or
  // replaceState, so they need their own listener. `location.href` is read at
  // event time; the currentUrl/currentRef check keeps this from double
  // counting when a router also calls replaceState during the same traversal.
  // Clicking an in-page anchor also fires popstate; hash-only changes are
  // ignored so they don't count as page views.
  const handlePopState = () => {
    const url = normalize(window.location.href);

    if (url.split('#')[0] === currentUrl.split('#')[0]) return;

    trackUrlChange(url);
  };

  const handlePathChanges = () => {
    const hook = (
      _this: History,
      method: 'pushState' | 'replaceState',
      callback: typeof handlePush,
    ) => {
      const orig = _this[method];
      return (...args: Parameters<History['pushState']>) => {
        const result = orig.apply(_this, args);
        callback.apply(null, args);
        return result;
      };
    };

    history.pushState = hook(history, 'pushState', handlePush);
    history.replaceState = hook(history, 'replaceState', handlePush);
    window.addEventListener('popstate', handlePopState);
  };

  const handleClicks = () => {
    const trackElement = async (el: Element, onAsyncHook?: (hook: Promise<unknown>) => void) => {
      const eventName = el.getAttribute(eventNameAttribute);
      if (eventName) {
        const eventData: EventData = {};

        el.getAttributeNames().forEach(name => {
          const match = name.match(eventRegex);
          if (match) eventData[match[1]] = el.getAttribute(name) as string;
        });

        return send({ ...getPayload(), name: eventName, data: eventData }, 'event', onAsyncHook);
      }
    };
    const onClick = (e: MouseEvent) => {
      const el = e.target as Element | null;
      if (!el || typeof el.closest !== 'function') return;
      const eventEl = el.closest(`[${eventNameAttribute}]`);
      if (!eventEl) return;

      // Unloading the page would cancel an async beforeSend before the event is sent,
      // so same-tab links wait for the hook (not the collector) before navigating.
      const holdNavigation = (hook: Promise<unknown>) => {
        if (eventEl.tagName !== 'A' || !(eventEl as HTMLAnchorElement).href) return;
        const { href, target } = eventEl as HTMLAnchorElement;
        if (target === '_blank' || e.ctrlKey || e.shiftKey || e.metaKey || e.button === 1) return;

        e.preventDefault();
        // setTimeout lets send() start its keepalive fetch first.
        const navigate = () =>
          setTimeout(() => {
            (target === '_top' ? (top as WindowProxy).location : location).href = href;
          });
        hook.then(navigate, navigate);
      };

      return trackElement(eventEl, holdNavigation);
    };
    document.addEventListener('click', onClick, true);
  };

  /* Tracking functions */

  const trackingDisabled = () =>
    disabled ||
    !website ||
    localStorage?.getItem('umami.disabled') ||
    (window.name === 'umami.disabled' && top !== window) ||
    (domain && !domains.includes(hostname)) ||
    (dnt && hasDoNotTrack());

  const send = async (
    payload: Payload | null | undefined,
    type = 'event',
    onAsyncHook?: (hook: Promise<unknown>) => void,
  ): Promise<void> => {
    if (trackingDisabled()) return;

    const callback = getBeforeSend();

    if (typeof callback === 'function') {
      const result = callback(type, payload as Payload);
      // Any thenable, not only a native Promise (polyfills, other frames, promise libraries).
      if (typeof (result as PromiseLike<unknown> | null)?.then === 'function') {
        onAsyncHook?.(Promise.resolve(result));
      }
      payload = await result;
    }

    if (!payload) return;

    try {
      const res = await fetch(endpoint, {
        keepalive: true,
        method: 'POST',
        body: JSON.stringify({ type, payload }),
        headers: {
          'Content-Type': 'application/json',
          'x-umami-website-id': website as string,
          'x-umami-hostname': hostname,
          ...(typeof cache !== 'undefined' && { 'x-umami-cache': cache }),
        },
        credentials,
      });

      const data = (await res.json()) as { cache?: string; disabled?: boolean } | null;
      if (data) {
        disabled = !!data.disabled;
        cache = data.cache;
      }
    } catch {}
  };

  const init = () => {
    if (!initialized) {
      initialized = true;
      if (autoPageview) track();
      // A script may have rewritten the URL since this one ran. The first page view keeps the
      // landing URL; later events and route changes use the URL the browser shows now.
      currentUrl = normalize(location.href);
      handlePathChanges();
      handleClicks();
      if (perf) initPerformance();
    }
  };

  const track = (
    name?: string | Payload | ((payload: Payload) => Payload),
    data?: EventData,
  ): Promise<void> => {
    if (typeof name === 'string') return send({ ...getPayload(), name, data });

    const payload: Payload | undefined =
      typeof name === 'object'
        ? { ...name }
        : typeof name === 'function'
          ? name(getPayload())
          : getPayload();
    // A page view of the current URL counts it, even while the delayed one is still pending.
    // The URL can be relative, so normalize it like currentUrl before comparing.
    if (payload && !payload.name && normalize(payload.url as string) === currentUrl)
      currentCounted = true;
    return send(payload);
  };

  const identify = (
    id: string | (EventData & { id?: string }),
    data?: EventData,
  ): Promise<void> => {
    const nextIdentity = typeof id === 'string' ? id : id.id;

    if (nextIdentity !== undefined) {
      identity = nextIdentity;
    }

    return send(
      {
        ...getPayload(),
        data: typeof id === 'object' ? id : data,
      },
      'identify',
    );
  };

  /* Performance */

  const initPerformance = () => {
    const metrics: Record<string, number> = {};
    let sent = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let isInitialLoad = true;
    let pageStartTime = 0;

    const getEntriesByType = (type: string): MetricEntry[] => {
      try {
        return (window.performance?.getEntriesByType?.(type) as MetricEntry[]) || [];
      } catch {
        return [];
      }
    };

    const getFirstHiddenTime = () => {
      const doc = document as TrackerDocument;
      if (doc.prerendering) {
        return Infinity;
      }
      const navEntry = getEntriesByType('navigation')?.[0];
      const navActivationStart = navEntry?.activationStart || 0;
      const hiddenEntry = getEntriesByType('visibility-state')?.find(
        entry => entry.name === 'hidden' && entry.startTime >= navActivationStart,
      );
      return hiddenEntry?.startTime ?? (document.visibilityState === 'hidden' ? 0 : Infinity);
    };

    let firstHiddenTime = getFirstHiddenTime();

    const observe = (type: string, callback: (entry: MetricEntry) => void) => {
      try {
        const observer = new PerformanceObserver(list => {
          (list.getEntries() as MetricEntry[]).forEach(callback);
        });
        observer.observe({ type, buffered: true });
        return observer;
      } catch {
        /* not supported */
        return undefined;
      }
    };

    // TTFB, FCP and LCP hold raw timestamps until sendPerformance measures them from activation.
    // Only the first page has them. After a route change before `load`, the original document's
    // navigation entry can still arrive, and it must not count toward the new page.
    observe('navigation', entry => {
      if (isInitialLoad) metrics.ttfb = entry.responseStart;
    });

    observe('paint', entry => {
      if (
        isInitialLoad &&
        entry.name === 'first-contentful-paint' &&
        entry.startTime < firstHiddenTime
      ) {
        metrics.fcp = entry.startTime;
      }
    });

    observe('largest-contentful-paint', entry => {
      if (isInitialLoad && entry.startTime < firstHiddenTime) {
        metrics.lcp = entry.startTime;
      }
    });

    // CLS - session windows algorithm (gap < 1s, max 5s duration; report worst window)
    let clsSessionValue = 0;
    let clsSessionEntries: MetricEntry[] = [];
    const recordLayoutShift = (entry: MetricEntry) => {
      if (!entry.hadRecentInput) {
        const lastEntry = clsSessionEntries[clsSessionEntries.length - 1];
        const firstEntry = clsSessionEntries[0];
        if (
          lastEntry &&
          entry.startTime - lastEntry.startTime - lastEntry.duration < 1000 &&
          entry.startTime - firstEntry.startTime < 5000
        ) {
          clsSessionValue += entry.value;
          clsSessionEntries.push(entry);
        } else {
          clsSessionValue = entry.value;
          clsSessionEntries = [entry];
        }
        if (clsSessionValue > (metrics.cls || 0)) {
          metrics.cls = clsSessionValue;
        }
      }
    };
    let clsObserver: PerformanceObserver | undefined;
    try {
      // Some browsers ignore an unsupported entry type instead of throwing
      if (PerformanceObserver.supportedEntryTypes.includes('layout-shift')) {
        clsObserver = observe('layout-shift', recordLayoutShift);
      }
    } catch {
      /* not supported */
    }

    // INP - group by interactionId, 98th percentile, 40ms threshold
    let interactions: Record<number, number> = {};
    let inpObserver: PerformanceObserver | undefined;
    const recordInteractions = (entries: PerformanceEntryList) => {
      (entries as MetricEntry[]).forEach(entry => {
        if (entry.interactionId) {
          const existing = interactions[entry.interactionId];
          if (!existing || entry.duration > existing) {
            interactions[entry.interactionId] = entry.duration;
          }
        }
      });
    };
    try {
      inpObserver = new PerformanceObserver(list => recordInteractions(list.getEntries()));
      inpObserver.observe({
        type: 'event',
        buffered: true,
        durationThreshold: 40,
      } as PerformanceObserverInit);
    } catch {
      /* not supported */
    }

    const computeInp = () => {
      if (inpObserver) recordInteractions(inpObserver.takeRecords());
      const values = Object.values(interactions).sort((a, b) => b - a);
      if (values.length) {
        const p98Index = Math.floor(Math.max(values.length, 10) * 0.02);
        metrics.inp = values[Math.min(p98Index, values.length - 1)];
      }
    };

    const applyFallbackMetrics = () => {
      if (!isInitialLoad) return;

      if (metrics.ttfb === undefined) {
        const navigation = getEntriesByType('navigation')?.[0];
        if (navigation) {
          metrics.ttfb = navigation.responseStart;
        }
      }

      if (metrics.fcp === undefined) {
        const fcpEntry = getEntriesByType('paint')?.find(
          entry => entry.name === 'first-contentful-paint',
        );
        if (fcpEntry && fcpEntry.startTime < firstHiddenTime) {
          metrics.fcp = fcpEntry.startTime;
        }
      }

      if (metrics.lcp === undefined) {
        const lcpEntries = getEntriesByType('largest-contentful-paint');
        const lcpEntry = lcpEntries?.[lcpEntries.length - 1];
        if (lcpEntry && lcpEntry.startTime < firstHiddenTime) {
          metrics.lcp = lcpEntry.startTime;
        }
      }
    };

    const sendPerformance = () => {
      if (sent) return;

      applyFallbackMetrics();
      computeInp();
      if (clsObserver) {
        // Count shifts still waiting for the observer callback
        (clsObserver.takeRecords() as MetricEntry[]).forEach(recordLayoutShift);
        // No layout shift on a painted page is a measured CLS of 0; a tab never viewed has no CLS
        if (metrics.cls === undefined && getEntriesByType('paint').length) metrics.cls = 0;
      }
      metrics.duration = Math.round(performance.now() - pageStartTime);

      // A prerendered page counts from activation. Read it now: an entry recorded while the page
      // was still prerendering arrives before the browser sets activationStart.
      const activationStart = getEntriesByType('navigation')[0]?.activationStart || 0;
      const fromActivation: Record<string, number> = {};
      for (const name of ['ttfb', 'fcp', 'lcp']) {
        if (metrics[name] !== undefined) {
          fromActivation[name] = Math.max(metrics[name] - activationStart, 0);
        }
      }

      sent = true;
      if (timeoutId) clearTimeout(timeoutId);
      send({ ...getPayload(), ...metrics, ...fromActivation }, 'performance');
    };

    flushPerformance = () => {
      sendPerformance();
      isInitialLoad = false;
      Object.keys(metrics).forEach(k => {
        delete metrics[k];
      });
      pageStartTime = performance.now();
      clsSessionValue = 0;
      clsSessionEntries = [];
      interactions = {};
      sent = false;
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(sendPerformance, 10000);
    };

    // Report 10s after `load`, so slow images still count toward LCP. A route change or a
    // hidden tab before then reports early, like it does after `load`.
    const startReportTimer = () => {
      if (!sent && timeoutId === undefined) timeoutId = setTimeout(sendPerformance, 10000);
    };
    if (document.readyState === 'complete') {
      startReportTimer();
    } else {
      window.addEventListener('load', startReportTimer, { once: true });
    }

    const onVisibilityChange = (event: Event) => {
      if (document.visibilityState === 'hidden') {
        if (firstHiddenTime === Infinity) {
          firstHiddenTime = event.timeStamp || performance.now();
        }
        sendPerformance();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange, true);
    document.addEventListener('prerenderingchange', onVisibilityChange, true);
    window.addEventListener('pagehide', sendPerformance);
  };

  /* Start */

  let currentUrl = normalize(href);
  let currentRef = normalize(referrer);

  let initialized = false;
  let disabled = false;
  let cache: string | undefined;
  let identity = distinctId;
  let flushPerformance: (() => void) | undefined;
  let pendingPageview: ReturnType<typeof setTimeout> | undefined;
  let currentCounted = false;

  if (!window.umami) {
    const errors = createErrorCollector({
      endpoint,
      credentials,
      enabled: config('errors') === _true,
      disabled: () => !!trackingDisabled(),
      context: getPayload,
      cache: () => cache,
      updateCache: token => {
        cache = token;
      },
      release: config('release') || '',
      environment: config('environment') || 'production',
      beforeSend: async payload => {
        const callback = getBeforeSend();
        return typeof callback === 'function' ? callback('error', payload) : payload;
      },
    });
    window.umami = {
      track,
      identify,
      getSession: () => ({ cache, website }),
      ...errors,
    } as UmamiTracker;
  }

  if (distinctId) {
    void identify(distinctId);
  }

  // Start once the DOM is parsed and every `defer` script has run, without waiting for images.
  // A `defer` script runs at `interactive` before DOMContentLoaded, so `interactive` alone isn't enough.
  const hasDomContentLoaded = () =>
    document.readyState === 'complete' ||
    (document.readyState === 'interactive' &&
      ((performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)
        ?.domContentLoadedEventStart ?? 0) > 0);

  if (autoTrack && !trackingDisabled()) {
    if (hasDomContentLoaded()) {
      init();
    } else {
      document.addEventListener('DOMContentLoaded', init, true);
      // Without navigation timing, a script run after DOMContentLoaded waits for `complete`
      document.addEventListener(
        'readystatechange',
        () => document.readyState === 'complete' && init(),
        true,
      );
    }
  }
})(window as TrackerWindow);
