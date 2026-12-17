'use client';

import { Button, Column, Row, Text } from '@umami/react-zen';
import { useState } from 'react';
import type { AiTrafficReport } from '@/app/api/websites/[websiteId]/ai-traffic/schema';
import { Empty } from '@/components/common/Empty';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { SECTION_GAP } from '@/components/common/GridRow';
import { useChartType, useDateRange, useMessages, useTimezone } from '@/components/hooks';
import { useAnalyticsQuery } from '@/components/hooks/queries/useAnalyticsQuery';
import { Plus, Target } from '@/components/icons';
import { ChartTypeToggle } from '@/components/input/ChartTypeToggle';
import { DialogButton } from '@/components/input/DialogButton';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import { WebsiteValueComboBox } from '@/components/input/WebsiteValueComboBox';
import { MetricsChartPanel } from '@/components/metrics/MetricsChartPanel';
import { FIELD_LENGTH } from '@/lib/constants';
import { WebsiteControls } from '../../WebsiteControls';
import { AgentRequests } from './AgentRequests';
import { AiBreakdowns } from './AiBreakdowns';
import { AiMetrics, ProviderChart } from './ProviderChart';

export function AiTrafficPage({ websiteId }: { websiteId: string }) {
  const { t } = useMessages();
  const [view, setView] = useState('referrals');
  return (
    <Column gap>
      <WebsiteControls websiteId={websiteId} allowFilter={view === 'referrals'}>
        <SegmentedControl
          value={view}
          onChange={setView}
          aria-label={t('aiTraffic.title')}
          items={[
            { value: 'referrals', label: t('aiTraffic.referrals') },
            { value: 'requests', label: t('aiTraffic.requests') },
          ]}
        />
      </WebsiteControls>
      {view === 'requests' ? (
        <AgentRequests websiteId={websiteId} />
      ) : (
        <Referrals websiteId={websiteId} />
      )}
    </Column>
  );
}

function Referrals({ websiteId }: { websiteId: string }) {
  const { t, labels } = useMessages();
  const [chartType, setChartType] = useChartType();
  const [conversion, setConversion] = useState('');
  const { data, isLoading, error } = useAnalyticsQuery<AiTrafficReport>('ai-traffic', {
    websiteId,
    conversion: conversion || undefined,
  });
  const [draft, setDraft] = useState('');
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate, endDate },
  } = useDateRange({ timezone });
  const controls = (
    <>
      <DialogButton
        size="sm"
        width="400px"
        title={t(labels.conversions)}
        icon={conversion ? <Target /> : <Plus />}
        label={
          conversion ? (
            <Text className="max-w-[180px]" truncate title={conversion}>
              {conversion}
            </Text>
          ) : (
            t('aiTraffic.addConversion')
          )
        }
        onOpenChange={open => {
          if (open) setDraft(conversion);
        }}
      >
        {({ close }) => (
          <Column gap>
            <Text color="muted">{t('aiTraffic.conversionHelp')}</Text>
            <WebsiteValueComboBox
              websiteId={websiteId}
              type="event"
              startDate={startDate}
              endDate={endDate}
              label={t(labels.eventName)}
              placeholder={t(labels.selectEvent)}
              value={draft}
              onChange={setDraft}
              showClear={!!draft}
            />
            <Row justifyContent="flex-end" gap="2">
              {conversion && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setConversion('');
                    close();
                  }}
                >
                  {t(labels.remove)}
                </Button>
              )}
              <Button variant="outline" onClick={close}>
                {t(labels.cancel)}
              </Button>
              <Button
                disabled={!draft.trim() || draft.length > FIELD_LENGTH.eventName}
                onClick={() => {
                  setConversion(draft);
                  close();
                }}
              >
                {t(labels.apply)}
              </Button>
            </Row>
          </Column>
        )}
      </DialogButton>
      {!!data?.summary.visits && <ChartTypeToggle value={chartType} onChange={setChartType} />}
    </>
  );

  return (
    <Column gap={SECTION_GAP}>
      <MetricsChartPanel
        metrics={!error && <AiMetrics summary={data?.summary} loading={isLoading} />}
        controls={controls}
      >
        {error ? (
          <ErrorMessage />
        ) : !isLoading && !data?.summary.visits ? (
          <Empty minHeight="200px" message={t('aiTraffic.empty')} />
        ) : (
          <ProviderChart chartType={chartType} report={data} loading={isLoading} />
        )}
      </MetricsChartPanel>
      {data?.summary.visits > 0 && <AiBreakdowns report={data} />}
    </Column>
  );
}
