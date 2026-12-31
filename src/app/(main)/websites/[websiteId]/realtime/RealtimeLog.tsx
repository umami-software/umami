import {
  Box,
  Column,
  cn,
  Heading,
  Row,
  SearchInput,
  Skeleton,
  StatusLight,
  Text,
} from '@umami/react-zen';
import { type ReactNode, useCallback, useMemo, useState } from 'react';
import { List, type RowComponentProps } from 'react-window';
import { SessionModal } from '@/app/(main)/websites/[websiteId]/sessions/SessionModal';
import { Avatar } from '@/components/common/Avatar';
import { DataToolbar } from '@/components/common/DataToolbar';
import { Empty } from '@/components/common/Empty';
import { IconLabel } from '@/components/common/IconLabel';
import Link from '@/components/common/Link';
import { TEXT_LINK_CLASS } from '@/components/common/TextLink';
import linkStyles from '@/components/common/TextLink.module.css';
import {
  useCountryNames,
  useLocale,
  useMessages,
  useNavigation,
  useTimezone,
  useWebsite,
} from '@/components/hooks';
import { useFormat } from '@/components/hooks/useFormat';
import { Eye, User } from '@/components/icons';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import tableStyles from '@/components/metrics/MetricsTable.module.css';
import { Lightning } from '@/components/svg';
import { OS_NAMES } from '@/lib/constants';
import type { RealtimeData } from '@/lib/types';
import styles from './RealtimeLog.module.css';

const TYPE_ALL = 'all';
const TYPE_PAGEVIEW = 'pageview';
const TYPE_SESSION = 'session';
const TYPE_EVENT = 'event';
const MAX_LIST_HEIGHT = 500;
const ROW_HEIGHT = 50;
const SKELETON_ROWS = 6;
const ACTIVE_THRESHOLD_MINUTES = 5;

const icons: Record<string, ReactNode> = {
  [TYPE_PAGEVIEW]: <Eye />,
  [TYPE_SESSION]: <User />,
  [TYPE_EVENT]: <Lightning />,
};

function getPageHref(host?: string | null, urlPath = '') {
  if (!host) {
    return urlPath || '#';
  }
  if (/^https?:\/\//i.test(host)) {
    return `${host.replace(/\/+$/, '')}${urlPath}`;
  }
  return `//${host}${urlPath}`;
}

interface RealtimeRowProps {
  logs: any[];
  activeSessions: Set<string>;
  onlineLabel: string;
  sessionLabel: string;
  getSessionHref: (sessionId: string) => string;
  getTime: (row: any) => string;
  getFullTime: (row: any) => string;
  getDetail: (row: any) => ReactNode;
}

function RealtimeLogRow({
  index,
  style,
  logs,
  activeSessions,
  onlineLabel,
  sessionLabel,
  getSessionHref,
  getTime,
  getFullTime,
  getDetail,
}: RowComponentProps<RealtimeRowProps>) {
  const row = logs[index];
  const isActive = activeSessions?.has(row.sessionId);

  return (
    <Row alignItems="center" style={{ ...style, minWidth: 0 }} gap className={styles.row}>
      <Row minWidth="32px">
        <Link href={getSessionHref(row.sessionId)} scroll={false} aria-label={sessionLabel}>
          <Row position="relative">
            <Avatar key={row.sessionId} seed={row.sessionId} size={32} />
            {isActive && (
              <Box
                position="absolute"
                right="-2px"
                bottom="-2px"
                borderRadius="full"
                backgroundColor="card"
                role="img"
                title={onlineLabel}
                aria-label={onlineLabel}
                data-testid="realtime-active-indicator"
              >
                <StatusLight variant="success" />
              </Box>
            )}
          </Row>
        </Link>
      </Row>
      <Row minWidth="92px">
        <Text
          size="sm"
          color="muted"
          wrap="nowrap"
          className={tableStyles.number}
          title={getFullTime(row)}
        >
          {getTime(row)}
        </Text>
      </Row>
      <IconLabel icon={icons[row.__type]} style={{ minWidth: 0, flex: 1 }}>
        <Text truncate>{getDetail(row)}</Text>
      </IconLabel>
    </Row>
  );
}

export function RealtimeLog({ data, loading = false }: { data?: RealtimeData; loading?: boolean }) {
  const website = useWebsite();
  const [search, setSearch] = useState('');
  const { t, labels, messages } = useMessages();
  const { formatValue } = useFormat();
  const { locale } = useLocale();
  const { formatTimezoneDate } = useTimezone();
  const { countryNames } = useCountryNames(locale);
  const [filter, setFilter] = useState(TYPE_ALL);
  const { updateParams } = useNavigation();

  const activeSessions = useMemo(() => {
    const active = new Set<string>();

    if (!data?.events) {
      return active;
    }

    const now = data.timestamp;
    const threshold = ACTIVE_THRESHOLD_MINUTES * 60 * 1000;
    const latestBySession = new Map<string, number>();

    for (const event of data.events) {
      if (!event?.sessionId || !event?.createdAt) {
        continue;
      }

      const time = new Date(event.createdAt).getTime();

      if (Number.isNaN(time)) {
        continue;
      }

      const prev = latestBySession.get(event.sessionId);

      if (prev === undefined || time > prev) {
        latestBySession.set(event.sessionId, time);
      }
    }

    for (const [sessionId, time] of latestBySession) {
      if (now - time <= threshold) {
        active.add(sessionId);
      }
    }

    return active;
  }, [data]);

  const filterItems = [
    {
      label: t(labels.all),
      value: TYPE_ALL,
    },
    {
      label: t(labels.views),
      value: TYPE_PAGEVIEW,
    },
    {
      label: t(labels.visitors),
      value: TYPE_SESSION,
    },
    {
      label: t(labels.events),
      value: TYPE_EVENT,
    },
  ];

  const getTime = useCallback(
    ({ createdAt, firstAt }: any) => formatTimezoneDate(firstAt || createdAt, 'pp'),
    [formatTimezoneDate],
  );

  const getFullTime = useCallback(
    ({ createdAt, firstAt }: any) => formatTimezoneDate(firstAt || createdAt, 'PPPpp'),
    [formatTimezoneDate],
  );

  const getSessionHref = useCallback(
    (sessionId: string) => updateParams({ session: sessionId }),
    [updateParams],
  );

  const getDetail = useCallback(
    (log: {
      __type: string;
      eventName: string;
      urlPath: string;
      browser: string;
      os: string;
      country: string;
      device: string;
      hostname: string;
    }) => {
      const { __type, eventName, urlPath, browser, os, country, device, hostname } = log;
      const href = getPageHref(hostname || website?.domain, urlPath);

      if (__type === TYPE_EVENT) {
        return t.rich(messages.eventLog, {
          event: eventName || t(labels.unknown),
          url: urlPath,
          b: chunks => (
            <strong style={{ fontWeight: 'var(--font-weight-semibold)' }}>{chunks}</strong>
          ),
          a: chunks => (
            <a
              href={href}
              className={cn(linkStyles.strong, TEXT_LINK_CLASS)}
              target="_blank"
              rel="noreferrer noopener"
            >
              {chunks}
            </a>
          ),
        });
      }

      if (__type === TYPE_PAGEVIEW) {
        return (
          <a
            href={href}
            className={cn(linkStyles.strong, TEXT_LINK_CLASS)}
            target="_blank"
            rel="noreferrer noopener"
          >
            {urlPath}
          </a>
        );
      }

      if (__type === TYPE_SESSION) {
        return t.rich(messages.visitorLog, {
          country: countryNames[country] || t(labels.unknown),
          browser: formatValue(browser, 'browser'),
          os: OS_NAMES[os] || os,
          device: formatValue(device, 'device'),
          b: chunks => (
            <strong style={{ fontWeight: 'var(--font-weight-semibold)' }}>{chunks}</strong>
          ),
        });
      }

      return null;
    },
    [
      countryNames,
      formatValue,
      labels.unknown,
      messages.eventLog,
      messages.visitorLog,
      t,
      website?.domain,
    ],
  );

  const logs = useMemo(() => {
    if (!data?.events) {
      return [];
    }

    let items = data.events;

    if (search) {
      const term = search.toLowerCase();
      items = items.filter(({ eventName, urlPath, hostname, browser, os, country, device }) => {
        return [
          eventName,
          urlPath,
          hostname,
          os,
          OS_NAMES[os],
          formatValue(os, 'os'),
          formatValue(browser, 'browser'),
          countryNames[country],
          formatValue(country, 'country'),
          formatValue(device, 'device'),
        ]
          .filter(Boolean)
          .map(value => String(value).toLowerCase())
          .join(' ')
          .includes(term);
      });
    }

    if (filter !== TYPE_ALL) {
      return items.filter(({ __type }) => __type === filter);
    }

    return items;
  }, [countryNames, data, filter, formatValue, search]);

  const isFiltered = Boolean(search) || filter !== TYPE_ALL;
  const searchDisabled = !loading && !search.trim() && (data?.events?.length ?? 0) === 0;
  const listHeight = Math.min(logs.length * ROW_HEIGHT, MAX_LIST_HEIGHT);

  return (
    <Column gap="2">
      <Heading size="base">{t(labels.activity)}</Heading>
      <Column gap="4">
        <DataToolbar
          search={
            <div style={{ width: '100%', maxWidth: 280 }}>
              <SearchInput
                value={search}
                onSearch={setSearch}
                disabled={searchDisabled}
                placeholder={t(labels.search)}
                style={{ width: '100%' }}
              />
            </div>
          }
        >
          <SegmentedControl
            items={filterItems}
            value={filter}
            onChange={setFilter}
            aria-label={t(labels.activity)}
          />
        </DataToolbar>

        <Column
          overflow="hidden"
          borderRadius="lg"
          border
          backgroundColor="card"
          aria-busy={loading}
        >
          {loading ? (
            Array.from({ length: SKELETON_ROWS }, (_, index) => (
              <Row
                key={index}
                alignItems="center"
                gap
                style={{ height: ROW_HEIGHT }}
                className={styles.row}
                data-skeleton=""
              >
                <Skeleton style={{ width: 32, height: 32, borderRadius: 9999, flexShrink: 0 }} />
                <Skeleton style={{ width: 76, height: 14, flexShrink: 0 }} />
                <Skeleton style={{ width: `${55 - (index % 3) * 10}%`, height: 14 }} />
              </Row>
            ))
          ) : logs.length === 0 ? (
            <Empty message={isFiltered ? t(messages.noResultsFound) : undefined} />
          ) : (
            <List
              rowComponent={RealtimeLogRow}
              rowCount={logs.length}
              rowHeight={ROW_HEIGHT}
              rowProps={{
                logs,
                activeSessions,
                onlineLabel: t(labels.online),
                sessionLabel: t(labels.session),
                getSessionHref,
                getTime,
                getFullTime,
                getDetail,
              }}
              defaultHeight={listHeight}
              style={{ width: '100%', height: listHeight }}
            />
          )}
        </Column>
      </Column>
      {website?.id && <SessionModal websiteId={website.id} />}
    </Column>
  );
}
