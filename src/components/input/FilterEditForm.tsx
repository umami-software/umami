import {
  Button,
  Column,
  DialogFooter,
  Field,
  FieldLabel,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Text,
  TextField,
} from '@umami/react-zen';
import { useId, useState } from 'react';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import { useBoard, useFilters, useMessages, useMobile, useNavigation } from '@/components/hooks';
import { ChartPie, ListFilter, User, UserPlus, Video } from '@/components/icons';
import { FieldFilters } from '@/components/input/FieldFilters';
import { SegmentFilters } from '@/components/input/SegmentFilters';
import { useFilterFormLayout } from '@/components/input/useFilterFormLayout';
import { PropertyFilters } from '@/components/property-data/PropertyFilters';
import { Lightning } from '@/components/svg';
import { getBoardEntityIds, getBoardType, isOpenBoardType } from '@/lib/boards';
import type { EventPropertyFilter, SessionPropertyFilter } from '@/lib/types';
import { isEventsPagePath } from '@/lib/url';

export const DEFAULT_REPLAY_MIN_DURATION = '5';

export function getReplayMinDuration(value: unknown): string {
  if (value === '0') {
    return '';
  }

  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    return DEFAULT_REPLAY_MIN_DURATION;
  }

  return Number(value) > 0 ? value : DEFAULT_REPLAY_MIN_DURATION;
}

export interface FilterEditFormProps {
  websiteId?: string;
  onChange?: (params: {
    filters: any[];
    eventPropertyFilters: EventPropertyFilter[];
    sessionPropertyFilters: SessionPropertyFilter[];
    segment?: string;
    cohort?: string;
    match?: string;
    minDuration?: number;
  }) => void;
  onClose?: () => void;
}

export function FilterEditForm({ websiteId, onChange, onClose }: FilterEditFormProps) {
  const minDurationId = useId();
  const {
    query: { segment, cohort, match, minDuration },
    pathname,
  } = useNavigation();
  const { filters, eventPropertyFilters, sessionPropertyFilters } = useFilters();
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
        className="gap-6"
        style={{
          flex: 1,
          minHeight: 0,
          gridTemplateRows: 'auto 1fr',
          overflow: 'hidden',
        }}
      >
        <TabsList style={mobileTabListStyle}>
          <TabsTrigger value="fields" style={mobileTabStyle}>
            <ListFilter />
            {t(labels.fields)}
          </TabsTrigger>
          {showSegments && (
            <>
              <TabsTrigger value="segments" style={mobileTabStyle}>
                <ChartPie />
                {t(labels.segments)}
              </TabsTrigger>
              <TabsTrigger value="cohorts" style={mobileTabStyle}>
                <UserPlus />
                {t(labels.cohorts)}
              </TabsTrigger>
            </>
          )}
          {!isPixelLink && (
            <>
              {websiteId && isEventsPath && (
                <TabsTrigger value="event-properties" style={mobileTabStyle}>
                  <Lightning />
                  {t(labels.eventProperties)}
                </TabsTrigger>
              )}
              {websiteId && (
                <TabsTrigger value="session-data" style={mobileTabStyle}>
                  <User />
                  {t(labels.sessionData)}
                </TabsTrigger>
              )}
              {websiteId && isReplaysPath && (
                <TabsTrigger value="replay" style={mobileTabStyle}>
                  <Video />
                  {t(labels.replay)}
                </TabsTrigger>
              )}
            </>
          )}
        </TabsList>
        {/* Fields and properties scroll their nav and their filters separately. */}
        <TabsContent value="fields" style={panelStyle}>
          <FieldFilters
            websiteId={websiteId}
            value={currentFilters}
            match={currentMatch}
            onChange={setCurrentFilters}
            onMatchChange={setCurrentMatch}
            exclude={excludedFields}
          />
        </TabsContent>
        {showSegments && websiteId && (
          <TabsContent value="segments" style={panelStyle}>
            <OverlayScrollArea>
              <div style={panelBodyStyle}>
                <SegmentFilters
                  websiteId={websiteId}
                  segmentId={currentSegment}
                  onChange={handleSegmentChange}
                />
              </div>
            </OverlayScrollArea>
          </TabsContent>
        )}
        {showSegments && websiteId && (
          <TabsContent value="cohorts" style={panelStyle}>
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
          </TabsContent>
        )}
        {!isPixelLink && websiteId && isEventsPath && (
          <TabsContent value="event-properties" style={panelStyle}>
            <PropertyFilters
              source="event"
              websiteId={websiteId}
              value={currentEventPropertyFilters}
              onChange={setCurrentEventPropertyFilters}
            />
          </TabsContent>
        )}
        {!isPixelLink && websiteId && (
          <TabsContent value="session-data" style={panelStyle}>
            <PropertyFilters
              source="session"
              websiteId={websiteId}
              value={currentSessionPropertyFilters}
              onChange={setCurrentSessionPropertyFilters}
            />
          </TabsContent>
        )}
        {!isPixelLink && websiteId && isReplaysPath && (
          <TabsContent value="replay" style={panelStyle}>
            <OverlayScrollArea>
              <Column gap="2" style={{ maxWidth: 420 }}>
                <Field>
                  <FieldLabel htmlFor={minDurationId}>{t(labels.minDurationSeconds)}</FieldLabel>
                  <TextField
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
                    className="w-28!"
                  />
                  <Text size="sm" color="muted">
                    {t(messages.replayMinDurationDescription)}
                  </Text>
                </Field>
              </Column>
            </OverlayScrollArea>
          </TabsContent>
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
