'use client';
import { Column, Field, FieldLabel, Grid } from '@umami/react-zen';
import { useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { Panel } from '@/components/common/Panel';
import { useDateRange, useMessages, useTimezone } from '@/components/hooks';
import { ActionToggle } from '@/components/input/ActionToggle';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import { WebsiteValueComboBox } from '@/components/input/WebsiteValueComboBox';
import { Network } from '@/components/svg';
import { Attribution } from './Attribution';

export function AttributionPage({ websiteId }: { websiteId: string }) {
  const [model, setModel] = useState('first-click');
  const [type, setType] = useState('path');
  const [step, setStep] = useState('');
  const { t, labels } = useMessages();
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate, endDate },
  } = useDateRange({ timezone });

  const handleTypeChange = (value: string) => {
    setType(value);
    setStep('');
  };

  const modelItems = [
    { value: 'first-click', label: t(labels.firstClick) },
    { value: 'last-click', label: t(labels.lastClick) },
  ];

  const controls = (
    <>
      <WebsiteControls websiteId={websiteId} />
      <Grid columns={{ base: '1fr', lg: 'auto auto minmax(200px, 1fr)' }} gap alignItems="end">
        <Field>
          <FieldLabel>{t(labels.model)}</FieldLabel>
          <SegmentedControl
            value={model}
            onChange={setModel}
            items={modelItems}
            aria-label={t(labels.model)}
          />
        </Field>
        <Field>
          <FieldLabel>{t(labels.type)}</FieldLabel>
          <ActionToggle value={type} onValueChange={handleTypeChange} />
        </Field>
        <WebsiteValueComboBox
          label={t(labels.conversionStep)}
          websiteId={websiteId}
          type={type}
          startDate={startDate}
          endDate={endDate}
          value={step}
          onChange={setStep}
          showClear={!!step}
        />
      </Grid>
    </>
  );

  if (!step) {
    return (
      <Column gap>
        {controls}
        <Panel>
          <EmptyPlaceholder
            icon={<Network />}
            title={t(labels.attribution)}
            description={t(labels.attributionDescription)}
            minHeight="400px"
          />
        </Panel>
      </Column>
    );
  }

  return (
    <Attribution
      websiteId={websiteId}
      startDate={startDate}
      endDate={endDate}
      model={model}
      type={type}
      step={step}
      controls={controls}
    />
  );
}
