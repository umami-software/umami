import { type ErrorCaptureOptions } from './errors';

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
export type WithRequired<T, K extends keyof T> = T & {
  [P in K]-?: T[P];
};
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
    (
      data: EventData & {
        id?: string;
      },
    ): Promise<void>;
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
  /** Doesn't read screen size, browser language or localStorage. */
  minimal?: boolean;
  fetchCredentials?: RequestCredentials;
  [key: string]: unknown;
};
