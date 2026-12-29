import { Box, Column, Grid, Icon, Row, Text } from '@umami/react-zen';
import { useFields, useMessages, useMobile, useOperatorLabels } from '@/components/hooks';
import { Clock, Eye, TrendingDown } from '@/components/icons';
import { Lightning } from '@/components/svg';
import { formatLongNumber } from '@/lib/format';
import type { FunnelResult, FunnelStepFilter } from '@/queries/sql/funnels/getFunnel';
import { formatDuration, formatPercent } from './format';

/**
 * Each step's visitors as a share of the first step, on a numbered rail. Each bar shows, behind it,
 * how far the previous step reached, so the visitors lost in between read as the shaded gap.
 */
export function FunnelSteps({
  data,
  stepTimes,
}: {
  data: FunnelResult[];
  stepTimes?: (number | null)[];
}) {
  const { t, labels } = useMessages();
  const { isMobile } = useMobile();
  const operatorLabels = useOperatorLabels();
  const { fields } = useFields();
  const first = data[0]?.visitors || 0;

  // An event step's unmarked filters are event properties, whose names are shown as they are.
  const getFilterName = (stepType: string, { source, property }: FunnelStepFilter) =>
    stepType === 'path' || source === 'field'
      ? (fields.find(({ name }) => name === property)?.label ?? property)
      : property;

  return (
    <Column>
      {data.map((step, index) => {
        const { type, value, filters, visitors, previous, dropped, dropoff, remaining } = step;
        const isLast = index === data.length - 1;
        const time = stepTimes?.[index];

        return (
          <Grid key={index} columns="auto minmax(0, 1fr)" gapX={isMobile ? '3' : '5'}>
            {/* The rail: the step's number, joined to the next step's by a line. */}
            <Column alignItems="center">
              <Row
                border
                backgroundColor="secondary"
                borderRadius="full"
                width="32px"
                height="32px"
                justifyContent="center"
                alignItems="center"
                flexShrink="0"
              >
                <Text weight="bold" size="sm">
                  {index + 1}
                </Text>
              </Row>
              {!isLast && (
                <Box
                  style={{ backgroundColor: 'var(--border-default)' }}
                  width="2px"
                  flexGrow="1"
                />
              )}
            </Column>
            <Column gap="3" paddingBottom={isLast ? undefined : '8'} minWidth="0">
              <Row justifyContent="space-between" alignItems="flex-start" gap="4">
                <Column gap="1" minWidth="0">
                  <Text size="xs" color="muted">
                    {t(type === 'path' ? labels.viewedPage : labels.triggeredEvent)}
                  </Text>
                  <Row alignItems="center" gap="2" minWidth="0">
                    <Icon size="sm" color="muted">
                      {type === 'path' ? <Eye /> : <Lightning />}
                    </Icon>
                    <Text size="sm" weight="semibold" truncate title={value}>
                      {value}
                    </Text>
                  </Row>
                  {filters?.map((filter, filterIndex) => (
                    <Text key={filterIndex} size="sm" color="muted" truncate>
                      {`${getFilterName(type, filter)} ${operatorLabels[filter.operator] ?? filter.operator} ${filter.value}`}
                    </Text>
                  ))}
                </Column>
                <Column alignItems="end" flexShrink="0">
                  <Text weight="bold" size={isMobile ? 'xl' : '2xl'}>
                    {formatPercent(remaining || 0)}
                  </Text>
                  <Text color="muted" title={visitors.toString()} transform="lowercase">
                    {`${formatLongNumber(visitors)} ${t(labels.visitors)}`}
                  </Text>
                </Column>
              </Row>
              <FunnelStepBar
                width={remaining || 0}
                previousWidth={index > 0 && first ? previous / first : 0}
                hasVisitors={visitors > 0}
              />
              {index > 0 && previous > 0 && (
                <Row alignItems="center" gap="4" wrap="wrap">
                  <Row alignItems="center" gap="1">
                    <Icon size="sm" color="muted">
                      <TrendingDown />
                    </Icon>
                    <Text size="sm" color="muted">
                      {t(labels.dropoff)}
                    </Text>
                    <Text size="sm" weight="medium" title={dropped.toString()}>
                      {`${formatLongNumber(dropped)} (${formatPercent(dropoff)})`}
                    </Text>
                  </Row>
                  {time != null && (
                    <Row alignItems="center" gap="1" title={t(labels.medianTimeToConvert)}>
                      <Icon size="sm" color="muted">
                        <Clock />
                      </Icon>
                      <Text size="sm" color="muted">
                        {formatDuration(time)}
                      </Text>
                    </Row>
                  )}
                </Row>
              )}
            </Column>
          </Grid>
        );
      })}
    </Column>
  );
}

/**
 * A step's bar on a shaded track, left aligned so steps compare by length. The tinted bar behind it
 * is the previous step's length.
 */
export function FunnelStepBar({
  width,
  previousWidth,
  hasVisitors,
}: {
  width: number;
  previousWidth: number;
  hasVisitors: boolean;
}) {
  const { isMobile } = useMobile();

  return (
    <Box
      position="relative"
      backgroundColor="secondary"
      borderRadius
      overflow="hidden"
      height={isMobile ? '20px' : '28px'}
    >
      {previousWidth > 0 && (
        <Box
          position="absolute"
          top="0"
          bottom="0"
          left="0"
          borderRadius
          style={{
            width: `${previousWidth * 100}%`,
            background: 'var(--surface-accent)',
            opacity: 0.2,
          }}
        />
      )}
      <Box
        position="absolute"
        top="0"
        bottom="0"
        left="0"
        borderRadius
        style={{
          width: `${width * 100}%`,
          // A step with visitors never draws as nothing, however small its share.
          minWidth: hasVisitors ? '3px' : 0,
          background: 'var(--surface-accent)',
        }}
      />
    </Box>
  );
}
