'use client';
import { Button, Column, Popover, PopoverContent, PopoverTrigger, Row } from '@umami/react-zen';
import { useState } from 'react';
import { FieldSelectForm } from '@/app/(main)/websites/[websiteId]/(reports)/breakdown/FieldSelectForm';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { IconLabel } from '@/components/common/IconLabel';
import { Panel } from '@/components/common/Panel';
import { useBreakdownQuery, useDateRange, useMessages, useTimezone } from '@/components/hooks';
import { ListCheck } from '@/components/icons';
import { DownloadButton } from '@/components/input/DownloadButton';
import { Breakdown } from './Breakdown';

export function BreakdownPage({ websiteId }: { websiteId: string }) {
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate, endDate },
  } = useDateRange({ timezone });
  const [fields, setFields] = useState(['path']);
  const { data } = useBreakdownQuery(
    { websiteId, startDate, endDate, fields },
    { enabled: !!fields.length },
  );
  return (
    <Column gap>
      <WebsiteControls websiteId={websiteId} />
      <Panel
        backgroundColor="canvas"
        border="none"
        borderRadius="none"
        paddingX="0"
        paddingY="0"
        allowFullscreen
        toolbar={
          <Row alignItems="center" justifyContent="space-between" flexGrow={1} gap>
            <FieldsButton value={fields} onChange={setFields} />
            <DownloadButton filename="breakdown" data={data} />
          </Row>
        }
        style={{ overflowX: 'hidden', overflowY: 'auto' }}
      >
        <Breakdown
          websiteId={websiteId}
          startDate={startDate}
          endDate={endDate}
          selectedFields={fields}
        />
      </Panel>
    </Column>
  );
}

const FieldsButton = ({
  value,
  onChange,
}: {
  value: string[];
  onChange: (value: string[]) => void;
}) => {
  const { t, labels } = useMessages();
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button variant="outline" />}>
        <IconLabel icon={<ListCheck />} label={t(labels.fields)} />
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        style={{ width: 'var(--space-80)', gap: 0, overflow: 'hidden', padding: 0 }}
      >
        <FieldSelectForm
          selectedFields={value}
          onChange={onChange}
          onClose={() => setOpen(false)}
        />
      </PopoverContent>
    </Popover>
  );
};
