import {
  Button,
  Column,
  DialogFooter,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@umami/react-zen';
import { useState } from 'react';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import { useFilters, useMessages, useMobile, useNavigation } from '@/components/hooks';
import { ChartPie, ListFilter, User, UserPlus } from '@/components/icons';
import { FieldFilters } from '@/components/input/FieldFilters';
import { SegmentFilters } from '@/components/input/SegmentFilters';
import { PropertyFilters } from '@/components/property-data/PropertyFilters';
import { Lightning } from '@/components/svg';
import type { EventPropertyFilter, SessionPropertyFilter } from '@/lib/types';
import { isEventsPagePath } from '@/lib/url';

export interface FilterEditFormProps {
  websiteId?: string;
  onChange?: (params: {
    filters: any[];
    eventPropertyFilters: EventPropertyFilter[];
    sessionPropertyFilters: SessionPropertyFilter[];
    segment?: string;
    cohort?: string;
    match?: string;
  }) => void;
  onClose?: () => void;
}

export function FilterEditForm({ websiteId, onChange, onClose }: FilterEditFormProps) {
  const {
    query: { segment, cohort, match },
    pathname,
  } = useNavigation();
  const { filters, eventPropertyFilters, sessionPropertyFilters } = useFilters();
  const { t, labels } = useMessages();
  const [currentFilters, setCurrentFilters] = useState(filters);
  const [currentEventPropertyFilters, setCurrentEventPropertyFilters] =
    useState(eventPropertyFilters);
  const [currentSessionPropertyFilters, setCurrentSessionPropertyFilters] =
    useState(sessionPropertyFilters);
  const [currentSegment, setCurrentSegment] = useState(segment);
  const [currentCohort, setCurrentCohort] = useState(cohort);
  const [currentMatch, setCurrentMatch] = useState<string>(match || 'all');
  const { isMobile } = useMobile();
  const isPixelLink = !websiteId || pathname.includes('/pixels') || pathname.includes('/links');
  const isEventsPath = isEventsPagePath(pathname);
  const excludeEvent =
    !isEventsPagePath(pathname) &&
    !pathname.endsWith('/replays') &&
    !pathname.endsWith('/heatmaps');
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
  };

  const handleSave = () => {
    onChange?.({
      filters: currentFilters.filter(f => f.value),
      eventPropertyFilters: currentEventPropertyFilters.filter(f => f.value),
      sessionPropertyFilters: currentSessionPropertyFilters.filter(f => f.value),
      segment: currentSegment,
      cohort: currentCohort,
      match: currentMatch !== 'all' ? currentMatch : undefined,
    });
    onClose?.();
  };

  const handleSegmentChange = (id: string, type: string) => {
    setCurrentSegment(type === 'segment' ? id : undefined);
    setCurrentCohort(type === 'cohort' ? id : undefined);
  };

  // On desktop every tab panel gets the same fixed height, so switching tabs doesn't resize the
  // dialog; longer content scrolls inside it. On mobile the dialog is full screen and the panel
  // fills it. The grid body stretches the content (including the loading state) to fill the panel.
  const panelStyle = {
    display: 'grid',
    gridTemplateRows: 'minmax(0, 1fr)',
    minHeight: 0,
    // TabsContent is `flex-1`, whose zero flex-basis would override the height.
    ...(isMobile ? {} : { flex: 'none', height: 'min(480px, 50dvh)' }),
  } as const;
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
    <Column width={isMobile ? 'auto' : '800px'} gap="6" style={{ flex: 1, minHeight: 0 }}>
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
          {!isPixelLink && (
            <>
              <TabsTrigger value="segments" style={mobileTabStyle}>
                <ChartPie />
                {t(labels.segments)}
              </TabsTrigger>
              <TabsTrigger value="cohorts" style={mobileTabStyle}>
                <UserPlus />
                {t(labels.cohorts)}
              </TabsTrigger>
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
        {!isPixelLink && websiteId && (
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
        {!isPixelLink && websiteId && (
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
