import {
  Column,
  Field,
  FieldLabel,
  Grid,
  Heading,
  Row,
  Select,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@umami/react-zen';
import { useState } from 'react';
import { DateDisplay } from '@/components/common/DateDisplay';
import { ScrollableSelectContent } from '@/components/common/ScrollableSelectContent';
import { useDateRange, useMessages, useNavigation, useTimezone } from '@/components/hooks';
import { ChangeLabel } from '@/components/metrics/ChangeLabel';
import { MetricsTable } from '@/components/metrics/MetricsTable';
import { formatNumber } from '@/lib/format';

export function CompareTables({ websiteId }: { websiteId: string }) {
  const [data, setData] = useState([]);
  const { timezone, toUtc } = useTimezone();
  const { dateRange, dateCompare } = useDateRange({ timezone });
  const { t, labels } = useMessages();
  const {
    router,
    updateParams,
    query: { view = 'path' },
  } = useNavigation();
  const { startDate, endDate } = dateCompare;

  const params = {
    startAt: +toUtc(startDate),
    endAt: +toUtc(endDate),
  };

  const renderPath = (view: string) => {
    return updateParams({ view });
  };

  const items = [
    {
      id: 'path',
      label: t(labels.path),
      title: t(labels.path),
      path: renderPath('path'),
    },
    {
      id: 'channel',
      label: t(labels.channels),
      title: t(labels.channel),
      path: renderPath('channel'),
    },
    {
      id: 'referrer',
      label: t(labels.referrers),
      title: t(labels.referrer),
      path: renderPath('referrer'),
    },
    {
      id: 'browser',
      label: t(labels.browsers),
      title: t(labels.browser),
      path: renderPath('browser'),
    },
    {
      id: 'os',
      label: t(labels.os),
      title: t(labels.os),
      path: renderPath('os'),
    },
    {
      id: 'device',
      label: t(labels.devices),
      title: t(labels.device),
      path: renderPath('device'),
    },
    {
      id: 'country',
      label: t(labels.countries),
      title: t(labels.country),
      path: renderPath('country'),
    },
    {
      id: 'region',
      label: t(labels.regions),
      title: t(labels.region),
      path: renderPath('region'),
    },
    {
      id: 'city',
      label: t(labels.cities),
      title: t(labels.city),
      path: renderPath('city'),
    },
    {
      id: 'language',
      label: t(labels.languages),
      title: t(labels.language),
      path: renderPath('language'),
    },
    {
      id: 'screen',
      label: t(labels.screens),
      title: t(labels.screen),
      path: renderPath('screen'),
    },
    {
      id: 'event',
      label: t(labels.events),
      title: t(labels.event),
      path: renderPath('event'),
    },
    {
      id: 'utmSource',
      label: t(labels.utmSource),
      title: t(labels.utmSource),
      path: renderPath('utmSource'),
    },
    {
      id: 'utmMedium',
      label: t(labels.utmMedium),
      title: t(labels.utmMedium),
      path: renderPath('utmMedium'),
    },
    {
      id: 'utmCampaign',
      label: t(labels.utmCampaign),
      title: t(labels.utmCampaign),
      path: renderPath('utmCampaign'),
    },
    {
      id: 'utmContent',
      label: t(labels.utmContent),
      title: t(labels.utmContent),
      path: renderPath('utmContent'),
    },
    {
      id: 'utmTerm',
      label: t(labels.utmTerm),
      title: t(labels.utmTerm),
      path: renderPath('utmTerm'),
    },
    {
      id: 'hostname',
      label: t(labels.hostname),
      title: t(labels.hostname),
      path: renderPath('hostname'),
    },
    {
      id: 'distinctId',
      label: t(labels.distinctId),
      title: t(labels.distinctId),
      path: renderPath('distinctId'),
    },
    {
      id: 'tag',
      label: t(labels.tags),
      title: t(labels.tag),
      path: renderPath('tag'),
    },
  ];

  const { title } = items.find(({ id }) => id === view) ?? items[0];
  // Events are counted per occurrence; every other view counts unique visitors.
  const metric = view === 'event' ? t(labels.count) : t(labels.visitors);

  const renderChange = ({ label, count }) => {
    const prev = data.find(d => d.x === label)?.y;
    const value = count - prev;
    const change = Math.abs(((count - prev) / prev) * 100);

    return (
      !Number.isNaN(change) && (
        <Row alignItems="center" marginRight="3">
          <ChangeLabel value={value}>{formatNumber(change)}%</ChangeLabel>
        </Row>
      )
    );
  };

  const handleChange = (id: any) => {
    router.push(renderPath(id));
  };

  return (
    <>
      <Row width="300px">
        <Field>
          <FieldLabel>{t(labels.compare)}</FieldLabel>
          <Select
            items={items.map(({ id, label }) => ({ value: id, label }))}
            value={view}
            onValueChange={handleChange}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <ScrollableSelectContent alignItemWithTrigger={false} style={{ maxHeight: 400 }}>
              <SelectGroup>
                {items.map(({ id, label }) => (
                  <SelectItem key={id} value={id}>
                    {label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </ScrollableSelectContent>
          </Select>
        </Field>
      </Row>
      <Grid columns={{ base: '1fr', lg: '1fr 1fr' }} gap="6">
        <Column gap="6">
          <Row alignItems="center" justifyContent="space-between">
            <Heading size="base">{t(labels.current)}</Heading>
            <DateDisplay startDate={dateRange.startDate} endDate={dateRange.endDate} />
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
        <Column gap="6">
          <Row alignItems="center" justifyContent="space-between">
            <Heading size="base">{t(labels.previous)}</Heading>
            <DateDisplay startDate={startDate} endDate={endDate} />
          </Row>
          <MetricsTable
            websiteId={websiteId}
            type={view}
            title={title}
            metric={metric}
            limit={20}
            showMore={false}
            params={params}
            onDataLoad={setData}
          />
        </Column>
      </Grid>
    </>
  );
}
