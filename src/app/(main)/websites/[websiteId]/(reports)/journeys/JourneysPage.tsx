'use client';
import {
  Column,
  Field,
  FieldLabel,
  Grid,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@umami/react-zen';
import { useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { Panel } from '@/components/common/Panel';
import { useDateRange, useMessages, useTimezone } from '@/components/hooks';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import { WebsiteValueComboBox } from '@/components/input/WebsiteValueComboBox';
import { Journey } from './Journey';

const JOURNEY_STEPS = [2, 3, 4, 5, 6, 7];
const DEFAULT_STEP = 3;

export function JourneysPage({ websiteId }: { websiteId: string }) {
  const { t, labels } = useMessages();
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate, endDate },
  } = useDateRange({ timezone });
  const [view, setView] = useState('all');
  const [steps, setSteps] = useState(DEFAULT_STEP);
  const [startStep, setStartStep] = useState('');
  const [endStep, setEndStep] = useState('');
  const stepType = view === 'events' ? 'event' : 'path';
  const additionalStepType = view === 'all' ? 'event' : undefined;

  const viewItems = [
    {
      value: 'all',
      label: t(labels.all),
    },
    {
      value: 'views',
      label: t(labels.views),
    },
    {
      value: 'events',
      label: t(labels.events),
    },
  ];

  return (
    <Column gap>
      <WebsiteControls websiteId={websiteId} />
      <Grid columns="repeat(3, 1fr)" gap>
        <Field>
          <FieldLabel>{t(labels.steps)}</FieldLabel>
          <Select value={steps} onValueChange={value => setSteps(Number(value))}>
            <SelectTrigger style={{ width: '100%' }}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              <SelectGroup>
                {JOURNEY_STEPS.map(step => (
                  <SelectItem key={step} value={step}>
                    {step}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
        <Column>
          <WebsiteValueComboBox
            label={t(labels.startStep)}
            websiteId={websiteId}
            type={stepType}
            additionalType={additionalStepType}
            startDate={startDate}
            endDate={endDate}
            value={startStep}
            onChange={setStartStep}
          />
        </Column>
        <Column>
          <WebsiteValueComboBox
            label={t(labels.endStep)}
            websiteId={websiteId}
            type={stepType}
            additionalType={additionalStepType}
            startDate={startDate}
            endDate={endDate}
            value={endStep}
            onChange={setEndStep}
          />
        </Column>
      </Grid>
      <Panel
        height="900px"
        allowFullscreen
        // Small, to match the panel's own toolbar buttons.
        toolbar={<SegmentedControl items={viewItems} value={view} onChange={setView} size="sm" />}
      >
        <Journey
          websiteId={websiteId}
          startDate={startDate}
          endDate={endDate}
          steps={steps}
          startStep={startStep}
          endStep={endStep}
          view={view}
        />
      </Panel>
    </Column>
  );
}
