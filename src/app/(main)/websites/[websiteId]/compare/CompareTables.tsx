import {
  Column,
  Field,
  FieldLabel,
  Grid,
  Heading,
  Row,
  Select,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@umami/react-zen';
import { useMemo } from 'react';
import { DateDisplay } from '@/components/common/DateDisplay';
import { SECTION_GAP } from '@/components/common/GridRow';
import { ScrollableSelectContent } from '@/components/common/ScrollableSelectContent';
import {
  useDateRange,
  useMessages,
  useNavigation,
  useShare,
  useTimezone,
  useWebsiteMetricsQuery,
} from '@/components/hooks';
import { ChangeLabel } from '@/components/metrics/ChangeLabel';
import { MetricsTable } from '@/components/metrics/MetricsTable';
import { formatNumber } from '@/lib/format';
import { allowShareDistinctId } from '@/lib/share';

// How many previous-period rows to look up changes in. The previous table shows only the top
// rows, and a current row missing from those may still have had visitors.
const PREVIOUS_LOOKUP_LIMIT = 500;

export function CompareTables({ websiteId }: { websiteId: string }) {
  const { timezone, toUtc } = useTimezone();
  const { dateRange, dateCompare } = useDateRange({ timezone });
  const { t, labels } = useMessages();
  const {
    router,
    updateParams,
    query: { view = 'path' },
  } = useNavigation();
  const share = useShare();
  const showDistinctId = !share || allowShareDistinctId(share.parameters);
  const { startDate, endDate } = dateCompare;

  const params = {
    startAt: +toUtc(startDate),
    endAt: +toUtc(endDate),
  };

  const { data: previousData, isPlaceholderData } = useWebsiteMetricsQuery(websiteId, {
    type: view,
    limit: PREVIOUS_LOOKUP_LIMIT,
    ...params,
  });

  // Null until this view's previous counts arrive, so a stale lookup never labels rows as new.
  const previousCounts = useMemo(
    () =>
      previousData && !isPlaceholderData
        ? new Map(previousData.map(({ x, y }) => [x, Number(y)]))
        : null,
    [previousData, isPlaceholderData],
  );
  // A full lookup may have cut off rows, so a row missing from it is unknown rather than new.
  const isLookupComplete = (previousData?.length ?? 0) < PREVIOUS_LOOKUP_LIMIT;

  const renderPath = (view: string) => {
    return updateParams({ view });
  };

  const groups: {
    key: string;
    label: string;
    items: { id: string; label: string; optionLabel?: string; title: string }[];
  }[] = [
    {
      key: 'url',
      label: t(labels.url),
      items: [
        {
          id: 'path',
          label: t(labels.path),
          title: t(labels.path),
        },
      ],
    },
    {
      key: 'sources',
      label: t(labels.sources),
      items: [
        {
          id: 'referrer',
          label: t(labels.referrers),
          title: t(labels.referrer),
        },
        {
          id: 'channel',
          label: t(labels.channels),
          title: t(labels.channel),
        },
      ],
    },
    {
      key: 'location',
      label: t(labels.location),
      items: [
        {
          id: 'country',
          label: t(labels.countries),
          title: t(labels.country),
        },
        {
          id: 'region',
          label: t(labels.regions),
          title: t(labels.region),
        },
        {
          id: 'city',
          label: t(labels.cities),
          title: t(labels.city),
        },
      ],
    },
    {
      key: 'environment',
      label: t(labels.environment),
      items: [
        {
          id: 'browser',
          label: t(labels.browsers),
          title: t(labels.browser),
        },
        {
          id: 'os',
          label: t(labels.os),
          title: t(labels.os),
        },
        {
          id: 'device',
          label: t(labels.devices),
          title: t(labels.device),
        },
        {
          id: 'language',
          label: t(labels.languages),
          title: t(labels.language),
        },
        {
          id: 'screen',
          label: t(labels.screens),
          title: t(labels.screen),
        },
      ],
    },
    {
      key: 'utm',
      label: t(labels.utm),
      items: [
        {
          id: 'utmSource',
          label: t(labels.utmSource),
          optionLabel: t(labels.source),
          title: t(labels.utmSource),
        },
        {
          id: 'utmMedium',
          label: t(labels.utmMedium),
          optionLabel: t(labels.medium),
          title: t(labels.utmMedium),
        },
        {
          id: 'utmCampaign',
          label: t(labels.utmCampaign),
          optionLabel: t(labels.campaign),
          title: t(labels.utmCampaign),
        },
        {
          id: 'utmContent',
          label: t(labels.utmContent),
          optionLabel: t(labels.content),
          title: t(labels.utmContent),
        },
        {
          id: 'utmTerm',
          label: t(labels.utmTerm),
          optionLabel: t(labels.term),
          title: t(labels.utmTerm),
        },
      ],
    },
    {
      key: 'other',
      label: t(labels.other),
      items: [
        {
          id: 'hostname',
          label: t(labels.hostname),
          title: t(labels.hostname),
        },
        ...(showDistinctId
          ? [
              {
                id: 'distinctId',
                label: t(labels.distinctId),
                title: t(labels.distinctId),
              },
            ]
          : []),
        {
          id: 'tag',
          label: t(labels.tags),
          title: t(labels.tag),
        },
        {
          id: 'event',
          label: t(labels.events),
          title: t(labels.event),
        },
      ],
    },
  ];

  const items = groups.flatMap(group => group.items);

  const { title } = items.find(({ id }) => id === view) ?? items[0];
  // Events are counted per occurrence; every other view counts unique visitors.
  const metric = view === 'event' ? t(labels.count) : t(labels.visitors);

  const renderChange = ({ label, count }: { label: string; count: number }) => {
    if (!previousCounts) {
      return null;
    }

    const prev = previousCounts.get(label);

    if (!prev) {
      return isLookupComplete ? <ChangeLabel value={count}>{t(labels.new)}</ChangeLabel> : null;
    }

    const value = count - prev;
    const change = Math.abs((value / prev) * 100);

    return (
      <ChangeLabel value={value}>
        {value !== 0 && change < 1 ? '< 1%' : `${formatNumber(change)}%`}
      </ChangeLabel>
    );
  };

  const handleChange = (id: any) => {
    router.push(renderPath(id));
  };

  return (
    <Column gap>
      <Row width="200px">
        <Field>
          <FieldLabel>{t(labels.compare)}</FieldLabel>
          <Select
            items={items.map(({ id, label }) => ({ value: id, label }))}
            value={view}
            onValueChange={handleChange}
          >
            <SelectTrigger style={{ width: '100%' }}>
              <SelectValue />
            </SelectTrigger>
            <ScrollableSelectContent alignItemWithTrigger={false} style={{ maxHeight: 400 }}>
              {groups.map(({ key, label, items: groupItems }) => (
                <SelectGroup key={key}>
                  <SelectGroupLabel>{label}</SelectGroupLabel>
                  {groupItems.map(({ id, label: itemLabel, optionLabel }) => (
                    <SelectItem key={id} value={id}>
                      {optionLabel ?? itemLabel}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </ScrollableSelectContent>
          </Select>
        </Field>
      </Row>
      <Grid columns={{ base: '1fr', lg: '1fr 1fr' }} gap={SECTION_GAP}>
        <Column gap="2">
          <Row alignItems="center" justifyContent="space-between">
            <Heading size="base">{t(labels.current)}</Heading>
            <DateDisplay startDate={dateRange.startDate} endDate={dateRange.endDate} muted />
          </Row>
          <MetricsTable
            websiteId={websiteId}
            type={view}
            title={title}
            metric={metric}
            limit={20}
            showMore={false}
            renderChange={renderChange}
          />
        </Column>
        <Column gap="2">
          <Row alignItems="center" justifyContent="space-between">
            <Heading size="base">{t(labels.previous)}</Heading>
            <DateDisplay startDate={startDate} endDate={endDate} muted />
          </Row>
          <MetricsTable
            websiteId={websiteId}
            type={view}
            title={title}
            metric={metric}
            limit={20}
            showMore={false}
            params={params}
          />
        </Column>
      </Grid>
    </Column>
  );
}
