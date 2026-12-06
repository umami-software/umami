'use client';
import { useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  AlertTitle,
  Button,
  Column,
  DataColumn,
  DataTable,
  Grid,
  Heading,
  Row,
  Text,
} from '@umami/react-zen';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/common/Badge';
import { DataGrid } from '@/components/common/DataGrid';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { SECTION_GAP } from '@/components/common/GridRow';
import { IconLabel } from '@/components/common/IconLabel';
import { LinkButton } from '@/components/common/LinkButton';
import { FieldsSkeleton, TextSkeleton } from '@/components/common/LoadingSkeletons';
import { Panel } from '@/components/common/Panel';
import { TextLink } from '@/components/common/TextLink';
import { TypeIcon } from '@/components/common/TypeIcon';
import { useMessages } from '@/components/hooks';
import { useApi } from '@/components/hooks/useApi';
import { useFormat } from '@/components/hooks/useFormat';
import { useNavigation } from '@/components/hooks/useNavigation';
import { useTimezone } from '@/components/hooks/useTimezone';
import { ArrowLeft, Bug, User, Video } from '@/components/icons';
import { SessionModal } from '../../sessions/SessionModal';
import { ErrorControls, ErrorStats, useErrorFilters, useErrorQuery } from '../ErrorShared';

export function ErrorIssuePage({ websiteId, issueId }: { websiteId: string; issueId: string }) {
  const t = useTranslations('errorTracking');
  const { t: tm, messages } = useMessages();
  const filters = useErrorFilters();
  const issue = useErrorQuery(websiteId, `/${issueId}`, filters);
  const events = useErrorQuery(websiteId, `/${issueId}/events`, filters, !issue.error);
  const { query, renderUrl, updateParams } = useNavigation();
  const { formatTimezoneDate } = useTimezone();
  const { formatValue } = useFormat();
  const eventId = events.data?.data.some((row: any) => row.id === query.occurrence)
    ? query.occurrence
    : events.data?.data[0]?.id;
  const occurrence = useErrorQuery(
    websiteId,
    `/${issueId}/events/${eventId}`,
    {},
    !!eventId && !issue.error,
  );
  const { patch, useMutation } = useApi();
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: (status: string) => patch(`/websites/${websiteId}/errors/${issueId}`, { status }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['errors', websiteId] }),
  });

  const isIssuePending = issue.isLoading || issue.isFetching;
  const isOccurrencePending = occurrence.isLoading || occurrence.isFetching;
  const event = occurrence.data;

  return (
    <Column gap={SECTION_GAP}>
      <Column gap>
        <Row>
          <LinkButton
            href={renderUrl(`/websites/${websiteId}/errors`, {
              page: undefined,
              occurrence: undefined,
              search: undefined,
            })}
            variant="ghost"
            size="sm"
          >
            <IconLabel icon={<ArrowLeft />} label={t('title')} />
          </LinkButton>
        </Row>
        <ErrorControls websiteId={websiteId} issueId={issueId} />
        {issue.error && !isIssuePending ? (
          <ErrorMessage />
        ) : (
          <>
            {isIssuePending && !issue.data ? (
              <TextSkeleton title lines={0} />
            ) : (
              issue.data && (
                <Row justifyContent="space-between" alignItems="flex-start" gap="3" wrap="wrap">
                  <Row
                    alignItems="center"
                    gap="3"
                    wrap="wrap"
                    minWidth="0"
                    style={{ flex: '1 1 320px' }}
                  >
                    <Heading size={{ base: 'lg', md: 'xl' }} style={{ overflowWrap: 'anywhere' }}>
                      {issue.data.title}
                    </Heading>
                    <Badge
                      variant={
                        issue.data.status === 'resolved'
                          ? 'good'
                          : issue.data.status === 'ignored'
                            ? 'gray'
                            : 'warning'
                      }
                    >
                      {t(issue.data.status)}
                    </Badge>
                  </Row>
                  {issue.data.canUpdate && (
                    <Row gap="2" alignItems="center" wrap="wrap">
                      {['unresolved', 'resolved', 'ignored']
                        .filter(status => status !== issue.data.status)
                        .map(status => (
                          <Button
                            variant="outline"
                            key={status}
                            disabled={mutation.isPending}
                            onClick={() => mutation.mutate(status)}
                          >
                            {t(`action-${status}`)}
                          </Button>
                        ))}
                    </Row>
                  )}
                </Row>
              )
            )}
            {mutation.error && (
              <Alert variant="destructive">
                <AlertTitle>{tm(messages.error)}</AlertTitle>
              </Alert>
            )}
            <ErrorStats
              data={issue.data}
              startAt={filters.startAt}
              endAt={filters.endAt}
              isLoading={isIssuePending}
              error={issue.error}
              showIssues={false}
            />
          </>
        )}
      </Column>

      {!issue.error && (
        <Column gap="2">
          <Heading size="base">{t('occurrences')}</Heading>
          <DataGrid
            query={events}
            allowSearch
            searchWidth={280}
            autoFocus={false}
            allowCardView={false}
            renderEmpty={() => (
              <EmptyPlaceholder
                icon={<Bug />}
                title={t('empty')}
                description={t('emptyDescription')}
              />
            )}
          >
            {({ data }) => (
              <DataTable data={data}>
                <DataColumn id="createdAt" label={t('time')} width="minmax(190px, 1fr)">
                  {row => (
                    <TextLink
                      href={updateParams({ occurrence: row.id })}
                      scroll={false}
                      aria-current={row.id === eventId ? 'true' : undefined}
                    >
                      <Text
                        weight={row.id === eventId ? 'semibold' : undefined}
                        className="tabular-nums"
                      >
                        {formatTimezoneDate(row.createdAt, 'PPpp')}
                      </Text>
                    </TextLink>
                  )}
                </DataColumn>
                <DataColumn id="urlPath" label={t('urlPath')} width="minmax(160px, 2fr)">
                  {row => <Text style={{ overflowWrap: 'anywhere' }}>{row.urlPath || '—'}</Text>}
                </DataColumn>
                <DataColumn id="release" label={t('release')} width="120px">
                  {row => (
                    <Text truncate title={row.release || undefined}>
                      {row.release || '—'}
                    </Text>
                  )}
                </DataColumn>
                <DataColumn id="environment" label={t('environment')} width="120px">
                  {row => (
                    <Text truncate title={row.environment || undefined}>
                      {row.environment || '—'}
                    </Text>
                  )}
                </DataColumn>
                <DataColumn id="browser" label={t('browser')} width="140px">
                  {row =>
                    row.browser ? (
                      <TypeIcon type="browser" value={row.browser}>
                        <Text truncate title={formatValue(row.browser, 'browser')}>
                          {formatValue(row.browser, 'browser')}
                        </Text>
                      </TypeIcon>
                    ) : (
                      '—'
                    )
                  }
                </DataColumn>
              </DataTable>
            )}
          </DataGrid>
        </Column>
      )}

      {!issue.error && eventId && (
        <Column gap="2">
          <Heading size="base">{t('details')}</Heading>
          <Panel>
            {occurrence.error && !isOccurrencePending ? (
              <ErrorMessage />
            ) : isOccurrencePending && !event ? (
              <Column gap="4">
                <FieldsSkeleton count={6} columns={3} />
                <TextSkeleton lines={4} />
              </Column>
            ) : (
              event && (
                <>
                  <Row gap="2" alignItems="center" wrap="wrap">
                    <LinkButton
                      href={updateParams({ session: event.sessionId })}
                      scroll={false}
                      variant="outline"
                      size="sm"
                    >
                      <IconLabel icon={<User />} label={t('viewSession')} />
                    </LinkButton>
                    {event.replayId ? (
                      <LinkButton
                        href={renderUrl(`/websites/${websiteId}/replays/${event.replayId}`, {
                          occurrence: undefined,
                        })}
                        variant="outline"
                        size="sm"
                      >
                        <IconLabel icon={<Video />} label={t('viewReplay')} />
                      </LinkButton>
                    ) : (
                      <Text size="sm" color="muted">
                        {t('noReplay')}
                      </Text>
                    )}
                  </Row>
                  <Column gap="1">
                    <Text size="xs" color="muted">
                      {t('urlPath')}
                    </Text>
                    <Text style={{ overflowWrap: 'anywhere' }}>{event.urlPath || '—'}</Text>
                  </Column>
                  <Grid columns="repeat(auto-fit, minmax(160px, 1fr))" gap>
                    {(['release', 'environment'] as const).map(key => (
                      <Column key={key} gap="1">
                        <Text size="xs" color="muted">
                          {t(key)}
                        </Text>
                        <Text style={{ overflowWrap: 'anywhere' }}>{event[key] || '—'}</Text>
                      </Column>
                    ))}
                    {(['browser', 'os', 'device'] as const).map(key => (
                      <Column key={key} gap="1">
                        <Text size="xs" color="muted">
                          {t(key)}
                        </Text>
                        {event[key] ? (
                          <TypeIcon type={key} value={event[key]}>
                            <Text>{formatValue(event[key], key)}</Text>
                          </TypeIcon>
                        ) : (
                          <Text>—</Text>
                        )}
                      </Column>
                    ))}
                    <Column gap="1">
                      <Text size="xs" color="muted">
                        {t('capture')}
                      </Text>
                      <Text>{event.handled ? t('handled') : t('unhandled')}</Text>
                    </Column>
                  </Grid>
                  <Text weight="semibold" style={{ overflowWrap: 'anywhere' }}>
                    {event.name}: {event.message}
                  </Text>
                  <pre className="overflow-x-auto rounded-md border border-border bg-muted p-4 font-mono text-sm whitespace-pre-wrap break-words">
                    {event.stack || t('noStack')}
                  </pre>
                  {Object.keys(event.tags).length > 0 && (
                    <Column gap="2">
                      <Text size="xs" color="muted">
                        {t('tags')}
                      </Text>
                      <pre className="overflow-x-auto rounded-md border border-border bg-muted p-4 font-mono text-sm whitespace-pre-wrap break-words">
                        {JSON.stringify(event.tags, null, 2)}
                      </pre>
                    </Column>
                  )}
                </>
              )
            )}
          </Panel>
        </Column>
      )}
      <SessionModal websiteId={websiteId} />
    </Column>
  );
}
