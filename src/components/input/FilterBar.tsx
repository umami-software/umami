import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Icon,
  Row,
  Text,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@umami/react-zen';
import { type ReactNode, useState } from 'react';
import { SegmentEditForm } from '@/app/(main)/websites/[websiteId]/segments/SegmentEditForm';
import {
  useFilters,
  useFormat,
  useMessages,
  useMobile,
  useNavigation,
  useWebsiteSegmentQuery,
} from '@/components/hooks';
import { Bookmark, X } from '@/components/icons';
import { getReplayMinDuration } from '@/components/input/FilterEditForm';
import {
  isSearchOperator,
  serializeSessionPropertyFilters,
  serializeUniversalEventPropertyFilters,
} from '@/lib/params';

export function FilterBar({ websiteId }: { websiteId?: string }) {
  const { t, labels } = useMessages();
  const { isMobile } = useMobile();
  const { formatValue } = useFormat();
  const { router, pathname, updateParams, replaceParams, query } = useNavigation();
  const { segment, cohort, minDuration } = query;
  const isReplaysPath = pathname.endsWith('/replays');
  const replayMinDuration = isReplaysPath ? getReplayMinDuration(minDuration) : '';
  const {
    filters,
    lockedFilters,
    lockedSegment,
    eventPropertyFilters,
    sessionPropertyFilters,
    operatorLabels,
  } = useFilters();
  const { data, isLoading } = useWebsiteSegmentQuery(websiteId, segment || cohort);
  const { data: lockedSegmentData, isLoading: isLockedSegmentLoading } = useWebsiteSegmentQuery(
    websiteId,
    lockedSegment,
  );
  const [showSaveSegment, setShowSaveSegment] = useState(false);
  const hasRemovableFilters =
    filters.length > 0 ||
    eventPropertyFilters.length > 0 ||
    sessionPropertyFilters.length > 0 ||
    !!segment ||
    !!cohort ||
    !!replayMinDuration;
  const hasLockedFilters = lockedFilters.length > 0 || !!lockedSegment;
  const canSaveSegment =
    !!websiteId &&
    (filters.length > 0 || sessionPropertyFilters.length > 0) &&
    eventPropertyFilters.length === 0 &&
    !segment &&
    !cohort &&
    !pathname.includes('/share');

  const handleCloseFilter = (param: string) => {
    router.push(updateParams({ [param]: undefined }));
  };

  const handleMinDurationRemove = () => {
    router.push(updateParams({ minDuration: 0, page: 1 }));
  };

  const handleResetFilter = () => {
    router.push(replaceParams(isReplaysPath ? { minDuration: 0 } : undefined));
  };

  const handleSessionPropertyFilterRemove = (index: number) => {
    const clearedSessionPropertyFilters = Object.fromEntries(
      Object.keys(query)
        .filter(key => /^spf\d+$/.test(key))
        .map(key => [key, undefined]),
    );
    const nextSessionPropertyFilters = sessionPropertyFilters.filter((_, i) => i !== index);

    router.push(
      updateParams({
        ...clearedSessionPropertyFilters,
        ...serializeSessionPropertyFilters(nextSessionPropertyFilters),
      }),
    );
  };

  const handleEventPropertyFilterRemove = (index: number) => {
    const clearedEventPropertyFilters = Object.fromEntries(
      Object.keys(query)
        .filter(key => /^epf\d+$/.test(key))
        .map(key => [key, undefined]),
    );
    const nextEventPropertyFilters = eventPropertyFilters.filter((_, i) => i !== index);

    router.push(
      updateParams({
        ...clearedEventPropertyFilters,
        ...serializeUniversalEventPropertyFilters(nextEventPropertyFilters),
      }),
    );
  };

  const handleSegmentRemove = (type: string) => {
    router.push(updateParams({ [type]: undefined }));
  };

  if (!hasRemovableFilters && !hasLockedFilters) {
    return null;
  }

  return (
    <FilterBarContainer>
      <Row
        alignItems="center"
        gap="2"
        wrap="wrap"
        minWidth="0"
        width={{ base: '100%', md: 'auto' }}
      >
        {lockedSegment && !isLockedSegmentLoading && (
          <FilterItem
            name="locked-segment"
            label={t(labels.segment)}
            value={[lockedSegmentData?.name || lockedSegment]}
            operator={operatorLabels.eq}
          />
        )}
        {lockedFilters.map((filter, index) => {
          const { name, type, label, operator, value } = filter;
          const paramValue = isSearchOperator(operator)
            ? [String(value)]
            : splitValues(value).map(v => formatValue(v, type || name));

          return (
            <FilterItem
              key={`locked-${name}-${index}`}
              name={name}
              label={label}
              operator={operatorLabels[operator]}
              value={paramValue}
            />
          );
        })}
        {segment && !isLoading && (
          <FilterItem
            name="segment"
            label={t(labels.segment)}
            value={[data?.name || segment]}
            operator={operatorLabels.eq}
            removeLabel={t(labels.remove)}
            onRemove={() => handleSegmentRemove('segment')}
          />
        )}
        {cohort && !isLoading && (
          <FilterItem
            name="cohort"
            label={t(labels.cohort)}
            value={[data?.name || cohort]}
            operator={operatorLabels.eq}
            removeLabel={t(labels.remove)}
            onRemove={() => handleSegmentRemove('cohort')}
          />
        )}
        {filters.map(filter => {
          const { name, type, label, operator, value } = filter;
          const paramValue = isSearchOperator(operator)
            ? [String(value)]
            : splitValues(value).map(v => formatValue(v, type || name));

          return (
            <FilterItem
              key={name}
              name={name}
              label={label}
              operator={operatorLabels[operator]}
              value={paramValue}
              removeLabel={t(labels.remove)}
              onRemove={(name: string) => handleCloseFilter(name)}
            />
          );
        })}
        {eventPropertyFilters.map((filter, index) => (
          <FilterItem
            key={`epf${index}`}
            name={`epf${index}`}
            label={`${t(labels.eventProperties)}: ${filter.propertyName}`}
            operator={operatorLabels[filter.operator]}
            value={
              isSearchOperator(filter.operator) ? [String(filter.value)] : splitValues(filter.value)
            }
            removeLabel={t(labels.remove)}
            onRemove={() => handleEventPropertyFilterRemove(index)}
          />
        ))}
        {sessionPropertyFilters.map((filter, index) => (
          <FilterItem
            key={`spf${index}`}
            name={`spf${index}`}
            label={`${t(labels.sessionData)}: ${filter.propertyName}`}
            operator={operatorLabels[filter.operator]}
            value={
              isSearchOperator(filter.operator) ? [String(filter.value)] : splitValues(filter.value)
            }
            removeLabel={t(labels.remove)}
            onRemove={() => handleSessionPropertyFilterRemove(index)}
          />
        ))}
        {replayMinDuration && (
          <FilterItem
            name="minDuration"
            label={t(labels.minDurationSeconds)}
            operator="≥"
            value={[`${replayMinDuration}s`]}
            removeLabel={t(labels.remove)}
            onRemove={handleMinDurationRemove}
          />
        )}
      </Row>
      <Row alignItems="center">
        {canSaveSegment && (
          <Tooltip>
            <TooltipTrigger
              delay={0}
              render={
                <Button
                  variant="ghost"
                  size="sm"
                  className="hover:bg-transparent"
                  aria-label={t(labels.saveSegment)}
                  onClick={() => setShowSaveSegment(true)}
                />
              }
            >
              <Icon>
                <Bookmark />
              </Icon>
            </TooltipTrigger>
            <TooltipContent>
              <Text>{t(labels.saveSegment)}</Text>
            </TooltipContent>
          </Tooltip>
        )}
        <Dialog open={showSaveSegment} onOpenChange={setShowSaveSegment}>
          <DialogContent
            showCloseButton={false}
            style={{
              // Sized to the form, which sets its own width, like the filter dialog.
              width: isMobile ? '100%' : 'fit-content',
              height: isMobile ? '100%' : undefined,
              minHeight: 300,
              maxWidth: isMobile ? '100%' : 'calc(100% - 2rem)',
              maxHeight: isMobile ? '100%' : 'calc(100dvh - 40px)',
              borderRadius: isMobile ? 0 : undefined,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <DialogHeader>
              <DialogTitle>{t(labels.segment)}</DialogTitle>
            </DialogHeader>
            <SegmentEditForm
              websiteId={websiteId}
              onClose={() => setShowSaveSegment(false)}
              filters={filters}
              sessionPropertyFilters={sessionPropertyFilters}
            />
          </DialogContent>
        </Dialog>
        {hasRemovableFilters && (
          <Tooltip>
            <TooltipTrigger
              delay={0}
              render={
                <Button
                  variant="ghost"
                  size="sm"
                  className="hover:bg-transparent"
                  onClick={handleResetFilter}
                />
              }
            >
              <Icon>
                <X />
              </Icon>
            </TooltipTrigger>
            <TooltipContent>
              <Text>{t(labels.clearAll)}</Text>
            </TooltipContent>
          </Tooltip>
        )}
      </Row>
    </FilterBarContainer>
  );
}

export function FilterBarContainer({ children }: { children: ReactNode }) {
  return (
    <Row
      data-slot="filter-bar"
      gap
      padding="1.5"
      border
      borderRadius
      alignItems="center"
      justifyContent="space-between"
      wrap="wrap"
    >
      {children}
    </Row>
  );
}

function splitValues(value: unknown): string[] {
  return String(value ?? '')
    .split(',')
    .map(v => v.trim())
    .filter(Boolean);
}

export interface FilterItemProps {
  name: string;
  label?: string;
  operator?: string;
  value?: string[];
  removeLabel?: string;
  onRemove?: (name: string) => void;
}

export function FilterItem({
  name,
  label,
  operator,
  value = [],
  removeLabel,
  onRemove,
}: FilterItemProps) {
  const values = value.filter(v => v !== undefined && v !== '');

  return (
    <div
      className={`inline-flex h-8 max-w-[min(500px,100%)] items-center gap-1.5 rounded-md border border-border bg-card pl-2.5 ${onRemove ? 'pr-1' : 'pr-2.5'} text-sm shadow-xs`}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="max-w-[220px] shrink-0 truncate text-foreground" title={label}>
          {label}
        </span>
        {operator && (
          <span className="shrink-0 whitespace-nowrap text-muted-foreground">{operator}</span>
        )}
        {values.length > 0 && (
          <span className="flex min-w-0 items-center gap-1" title={values.join(', ')}>
            {values.map(v => (
              <span
                key={v}
                className="inline-flex h-6 min-w-0 items-center rounded-sm bg-muted px-2 font-medium text-foreground"
              >
                <span className="truncate">{v}</span>
              </span>
            ))}
          </span>
        )}
      </span>
      {onRemove && (
        <button
          type="button"
          onClick={() => onRemove(name)}
          aria-label={`${removeLabel} ${label ?? name}`}
          className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <Icon>
            <X />
          </Icon>
        </button>
      )}
    </div>
  );
}
