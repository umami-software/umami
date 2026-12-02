import { Badge, Box, Column, Grid, Icon, Progress, Row, Text } from '@umami/react-zen';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { FunnelStepsSkeleton } from '@/components/common/LoadingSkeletons';
import { useFunnelQuery, useMessages, useNavigation, useOperatorLabels } from '@/components/hooks';
import { File, User } from '@/components/icons';
import { ChangeLabel } from '@/components/metrics/ChangeLabel';
import { Lightning } from '@/components/svg';
import { formatLongNumber } from '@/lib/format';
import type { FunnelResult } from '@/queries/sql/funnels/getFunnel';
import { FunnelEditButton } from './FunnelEditButton';
import { formatPercent } from './format';

interface FunnelProps {
  id: string;
  name: string;
  type: string;
  parameters: Record<string, any>;
  websiteId: string;
  allowEdit?: boolean;
}

export function Funnel({ id, name, parameters, websiteId, allowEdit = true }: FunnelProps) {
  const { t, labels } = useMessages();
  const { pathname } = useNavigation();
  const isSharePage = pathname.includes('/share/');
  const { data, error, isLoading } = useFunnelQuery({
    websiteId,
    id,
    ...parameters,
  });

  const operatorLabels = useOperatorLabels();

  return (
    <Grid gap>
      <Grid columns="1fr auto" gap>
        <Column gap>
          <Row alignItems="center" gap>
            <Text size="lg" weight="bold">
              {name}
            </Text>
            {parameters?.strict && (
              <Badge variant="outline">
                {t(labels.strictOrder)}
              </Badge>
            )}
          </Row>
        </Column>
        <Row alignItems="center" gap="1">
          {allowEdit && !isSharePage && (
            <FunnelEditButton websiteId={websiteId} id={id} name={name} />
          )}
        </Row>
      </Grid>
      <LoadingPanel
        data={data}
        isLoading={isLoading}
        error={error}
        renderLoading={() => <FunnelStepsSkeleton steps={parameters?.steps?.length || 3} />}
      >
        {data?.map(
          (
            { type, value, filters, visitors, previous, dropped, dropoff, remaining }: FunnelResult,
            index: number,
          ) => {
            const isPage = type === 'path';
            return (
              <Grid key={index} columns="auto 1fr" gap="6">
                <Column alignItems="center" position="relative">
                  <Row
                    borderRadius="full"
                    backgroundColor="muted"
                    width="40px"
                    height="40px"
                    justifyContent="center"
                    alignItems="center"
                    style={{ zIndex: 1 }}
                  >
                    <Text weight="bold" size="base">
                      {index + 1}
                    </Text>
                  </Row>
                  {index > 0 && (
                    <Box
                      position="absolute"
                      backgroundColor="muted"
                      width="2px"
                      height="120px"
                      top="-100%"
                    />
                  )}
                </Column>
                <Column gap>
                  <Row alignItems="center" justifyContent="space-between" gap>
                    <Text color="muted">
                      {t(isPage ? labels.viewedPage : labels.triggeredEvent)}
                    </Text>
                    <Text color="muted">{t(labels.conversionRate)}</Text>
                  </Row>
                  <Row alignItems="center" justifyContent="space-between" gap>
                    <Column gap="1">
                      <Row alignItems="center" gap>
                        <Icon>{type === 'path' ? <File /> : <Lightning />}</Icon>
                        <Text>{value}</Text>
                      </Row>
                      {filters?.map((f, i) => (
                        <Row key={i} gap="1" style={{ paddingLeft: 28 }}>
                          <Text color="muted">{f.property}</Text>
                          <Text color="muted" transform="lowercase">
                            {operatorLabels[f.operator] ?? f.operator}
                          </Text>
                          <Text color="muted">{f.value}</Text>
                        </Row>
                      ))}
                    </Column>
                    <Row alignItems="center" gap>
                      {index > 0 && (
                        <ChangeLabel value={-dropped} title={`-${formatPercent(dropoff)}`}>
                          {formatLongNumber(dropped)}
                        </ChangeLabel>
                      )}
                      <Icon>
                        <User />
                      </Icon>
                      <Text title={visitors.toString()} transform="lowercase">
                        {`${formatLongNumber(visitors)} ${t(labels.visitors)}`}
                      </Text>
                    </Row>
                  </Row>
                  <Row alignItems="center" gap="6">
                    <Progress
                      value={visitors || 0}
                      min={0}
                      max={previous || 1}
                      style={{ width: '100%' }}
                    />
                    <Row minWidth="90px" justifyContent="end">
                      <Text weight="bold" size="4xl">
                        {formatPercent(remaining)}
                      </Text>
                    </Row>
                  </Row>
                </Column>
              </Grid>
            );
          },
        )}
      </LoadingPanel>
    </Grid>
  );
}
