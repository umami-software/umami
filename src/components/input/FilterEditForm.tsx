import {
  Button,
  Column,
  DialogFooter,
  Field,
  FieldLabel,
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
  Text,
  TextInput,
} from '@umami/react-zen';
import { useId, useState } from 'react';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import {
  useBoard,
  useFilters,
  useMessages,
  useMobile,
  useNavigation,
  useShare,
} from '@/components/hooks';
import { ChartPie, ListFilter, User, UserPlus, Video } from '@/components/icons';
import { FieldFilters } from '@/components/input/FieldFilters';
import { SegmentFilters } from '@/components/input/SegmentFilters';
import { useFilterFormLayout } from '@/components/input/useFilterFormLayout';
import { PropertyFilters } from '@/components/property-data/PropertyFilters';
import { Lightning } from '@/components/svg';
import { getBoardEntityIds, getBoardType, isOpenBoardType } from '@/lib/boards';
import {
  DEFAULT_REPLAY_MIN_DURATION,
  type FilterSet,
  getReplayMinDuration,
} from '@/lib/filter-set';
import { allowShareSection } from '@/lib/share-sections';
import { isEventsPagePath } from '@/lib/url';

export interface FilterEditFormProps {
  websiteId?: string;
  onChange?: (params: FilterSet) => void;
  onClose?: () => void;
}

export function FilterEditForm({ websiteId, onChange, onClose }: FilterEditFormProps) {
  const minDurationId = useId();
  const {
    query: { minDuration },
    pathname,
  } = useNavigation();
  const { filters, eventPropertyFilters, sessionPropertyFilters, segment, cohort, match } =
    useFilters();
  const { t, labels, messages } = useMessages();
  const [currentFilters, setCurrentFilters] = useState(filters);
  const [currentEventPropertyFilters, setCurrentEventPropertyFilters] =
    useState(eventPropertyFilters);
  const [currentSessionPropertyFilters, setCurrentSessionPropertyFilters] =
    useState(sessionPropertyFilters);
  const [currentSegment, setCurrentSegment] = useState(segment);
  const [currentCohort, setCurrentCohort] = useState(cohort);
  const [currentMatch, setCurrentMatch] = useState<string>(match || 'all');
  const [currentMinDuration, setCurrentMinDuration] = useState(() =>
    getReplayMinDuration(minDuration),
  );
  const { isMobile } = useMobile();
  const share = useShare();
  const allowVisitorFilters = !share || allowShareSection(share, 'sessions');
  const isPixelLink = !websiteId || pathname.includes('/pixels') || pathname.includes('/links');
  const board = useBoard()?.board;
  // A segment or cohort belongs to one website, so on a mixed board that covers several sources it
  // would break the panels of all the others.
  const showSegments =
    !isPixelLink &&
    !(
      isOpenBoardType(getBoardType(board)) &&
      Object.values(getBoardEntityIds(board)).flat().length > 1
    );
  const isEventsPath = isEventsPagePath(pathname);
  const isReplaysPath = pathname.endsWith('/replays');
  const excludeEvent =
    !isEventsPagePath(pathname) && !isReplaysPath && !pathname.endsWith('/heatmaps');
  const isPerformance = pathname.includes('/performance');

  const excludedFields = isPixelLink
    ? ['path', 'title', 'hostname', 'distinctId', 'tag', 'event']
    : isPerformance
      ? [
          'referrer',
          'query',
          'event',
          'tag',
          'distinctId',
          'utmSource',
          'utmMedium',
          'utmCampaign',
          'utmContent',
          'utmTerm',
        ]
      : excludeEvent
        ? ['event']
        : [];

  if (!allowVisitorFilters) {
    excludedFields.push('distinctId');
  }

  const handleReset = () => {
    setCurrentFilters([]);
    setCurrentEventPropertyFilters([]);
    setCurrentSessionPropertyFilters([]);
    setCurrentSegment(undefined);
    setCurrentCohort(undefined);
    setCurrentMatch('all');
    setCurrentMinDuration(DEFAULT_REPLAY_MIN_DURATION);
  };

  const handleSave = () => {
    const parsedMinDuration = currentMinDuration ? Number(currentMinDuration) : 0;
    const nextMinDuration = isReplaysPath
      ? parsedMinDuration === Number(DEFAULT_REPLAY_MIN_DURATION)
        ? undefined
        : parsedMinDuration
      : undefined;

    onChange?.({
      filters: currentFilters.filter(f => f.value),
      eventPropertyFilters: currentEventPropertyFilters.filter(f => f.value),
      sessionPropertyFilters: currentSessionPropertyFilters.filter(f => f.value),
      segment: currentSegment,
      cohort: currentCohort,
      match: currentMatch !== 'all' ? currentMatch : undefined,
      minDuration: nextMinDuration,
    });
    onClose?.();
  };

  const handleSegmentChange = (id: string, type: string) => {
    setCurrentSegment(type === 'segment' ? id : undefined);
    setCurrentCohort(type === 'cohort' ? id : undefined);
  };

  const { formStyle, panelStyle } = useFilterFormLayout();
  const panelBodyStyle = { display: 'grid', minHeight: '100%' } as const;
  const mobileTabListStyle = isMobile
    ? ({
        overflowX: 'auto',
        overflowY: 'hidden',
        flexWrap: 'nowrap',
        scrollbarWidth: 'none',
        WebkitOverflowScrolling: 'touch',
      } as const)
    : undefined;
  const mobileTabStyle = isMobile
    ? ({ flex: '0 0 auto', whiteSpace: 'nowrap' } as const)
    : undefined;

  return (
    <Column gap="6" style={formStyle}>
      {/* The same gap as the dialog puts above the tabs (its header to this form). */}
      <Tabs
        style={{
          gap: 'var(--space-6)',
          flex: 1,
          minHeight: 0,
          gridTemplateRows: 'auto 1fr',
          overflow: 'hidden',
        }}
      >
        <TabsList style={mobileTabListStyle}>
          <TabsTab value="fields" style={mobileTabStyle}>
            <ListFilter />
            {t(labels.fields)}
          </TabsTab>
          {showSegments && (
            <>
              <TabsTab value="segments" style={mobileTabStyle}>
                <ChartPie />
                {t(labels.segments)}
              </TabsTab>
              <TabsTab value="cohorts" style={mobileTabStyle}>
                <UserPlus />
                {t(labels.cohorts)}
              </TabsTab>
            </>
          )}
          {!isPixelLink && (
            <>
              {websiteId && isEventsPath && (
                <TabsTab value="event-properties" style={mobileTabStyle}>
                  <Lightning />
                  {t(labels.eventProperties)}
                </TabsTab>
              )}
              {websiteId && allowVisitorFilters && (
                <TabsTab value="session-data" style={mobileTabStyle}>
                  <User />
                  {t(labels.sessionData)}
                </TabsTab>
              )}
              {websiteId && isReplaysPath && (
                <TabsTab value="replay" style={mobileTabStyle}>
                  <Video />
                  {t(labels.replay)}
                </TabsTab>
              )}
            </>
          )}
        </TabsList>
        {/* Fields and properties scroll their nav and their filters separately. */}
        <TabsPanel value="fields" style={panelStyle}>
          <FieldFilters
            websiteId={websiteId}
            value={currentFilters}
            match={currentMatch}
            onChange={setCurrentFilters}
            onMatchChange={setCurrentMatch}
            exclude={excludedFields}
          />
        </TabsPanel>
        {showSegments && websiteId && (
          <TabsPanel value="segments" style={panelStyle}>
            <OverlayScrollArea>
              <div style={panelBodyStyle}>
                <SegmentFilters
                  websiteId={websiteId}
                  segmentId={currentSegment}
                  onChange={handleSegmentChange}
                />
              </div>
            </OverlayScrollArea>
          </TabsPanel>
        )}
        {showSegments && websiteId && (
          <TabsPanel value="cohorts" style={panelStyle}>
            <OverlayScrollArea>
              <div style={panelBodyStyle}>
                <SegmentFilters
                  type="cohort"
                  websiteId={websiteId}
                  segmentId={currentCohort}
                  onChange={handleSegmentChange}
                />
              </div>
            </OverlayScrollArea>
          </TabsPanel>
        )}
        {!isPixelLink && websiteId && isEventsPath && (
          <TabsPanel value="event-properties" style={panelStyle}>
            <PropertyFilters
              source="event"
              websiteId={websiteId}
              value={currentEventPropertyFilters}
              onChange={setCurrentEventPropertyFilters}
            />
          </TabsPanel>
        )}
        {!isPixelLink && websiteId && allowVisitorFilters && (
          <TabsPanel value="session-data" style={panelStyle}>
            <PropertyFilters
              source="session"
              websiteId={websiteId}
              value={currentSessionPropertyFilters}
              onChange={setCurrentSessionPropertyFilters}
            />
          </TabsPanel>
        )}
        {!isPixelLink && websiteId && isReplaysPath && (
          <TabsPanel value="replay" style={panelStyle}>
            <OverlayScrollArea>
              <Column gap="2" style={{ maxWidth: 420 }}>
                <Field>
                  <FieldLabel htmlFor={minDurationId}>{t(labels.minDurationSeconds)}</FieldLabel>
                  <TextInput
                    id={minDurationId}
                    value={currentMinDuration}
                    onValueChange={next => {
                      if (/^\d*$/.test(next)) {
                        setCurrentMinDuration(next);
                      }
                    }}
                    autoComplete="off"
                    inputMode="numeric"
                    placeholder="10"
                    style={{ width: 'var(--space-28)' }}
                  />
                  <Text size="sm" color="muted">
                    {t(messages.replayMinDurationDescription)}
                  </Text>
                </Field>
              </Column>
            </OverlayScrollArea>
          </TabsPanel>
        )}
      </Tabs>
      <DialogFooter>
        <Button
          variant="outline"
          onClick={handleReset}
          style={isMobile ? undefined : { marginRight: 'auto' }}
        >
          {t(labels.reset)}
        </Button>
        <Button variant="outline" onClick={onClose}>
          {t(labels.cancel)}
        </Button>
        <Button onClick={handleSave}>{t(labels.apply)}</Button>
      </DialogFooter>
    </Column>
  );
}
