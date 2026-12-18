import {
  Box,
  Button,
  Column,
  DialogFooter,
  Field,
  FieldLabel,
  Icon,
  ListSeparator,
  Row,
  SearchField,
  SearchSelect,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
  TextField,
  ToggleGroup,
  ToggleGroupItem,
} from '@umami/react-zen';
import { useEffect, useMemo, useState } from 'react';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import { useApi, useEventDataPropertiesQuery, useMessages } from '@/components/hooks';
import { useModified } from '@/components/hooks/useModified';
import { Globe, Grid2x2, LayoutGrid, Link } from '@/components/icons';
import { LinkSelect } from '@/components/input/LinkSelect';
import { PixelSelect } from '@/components/input/PixelSelect';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import { WebsiteSelect } from '@/components/input/WebsiteSelect';
import {
  BOARD_ENTITY_TYPES,
  type BoardEntityType,
  type BoardType,
  getComponentEntity,
  isBoardComponentSupported,
  isOpenBoardType,
} from '@/lib/boards';
import type { BoardComponentConfig, PageResult } from '@/lib/types';
import { BoardEventPropertyField } from '../BoardEventPropertyField';
import {
  type ComponentDefinition,
  type ConfigField,
  getComponentDefinitions,
} from '../boardComponentRegistry';
import { resetEventPropertyValues } from '../eventPropertyConfig';
import { BoardComponentPreview } from './BoardComponentPreview';

const COMPONENT_GROUP_ORDER: string[] = [
  'Traffic',
  'Events',
  'Behavior',
  'Realtime',
  'Growth',
  'Revenue',
  'Content',
];

function getDefaultConfigValues(
  def: ComponentDefinition,
  config?: BoardComponentConfig,
  entityType?: BoardEntityType,
) {
  const defaults: Record<string, any> = {};

  for (const field of def.configFields ?? []) {
    defaults[field.name] = field.defaultValue;
  }

  if (def.defaultProps) {
    Object.assign(defaults, def.defaultProps);
  }

  for (const field of def.configFields ?? []) {
    if (field.type !== 'select' && field.type !== 'segmented') {
      continue;
    }

    const options = (entityType && field.optionsByEntityType?.[entityType]) ?? field.options;
    const currentValue = defaults[field.name];

    if (options?.length && !options.some(option => String(option.value) === String(currentValue))) {
      defaults[field.name] = options[0].value;
    }
  }

  if (config?.props) {
    Object.assign(defaults, config.props);
  }

  return defaults;
}

export function BoardComponentSelect({
  teamId,
  boardType,
  boardEntityType,
  boardEntityId,
  initialConfig,
  onSelect,
  onClose,
}: {
  teamId?: string;
  boardType: BoardType;
  boardEntityType?: BoardEntityType;
  boardEntityId?: string;
  initialConfig?: BoardComponentConfig;
  onSelect: (config: BoardComponentConfig) => void;
  onClose: () => void;
}) {
  const { t, labels, messages } = useMessages();
  const { get, useQuery } = useApi();
  const initialEntity = getComponentEntity(initialConfig);
  const [selectedDef, setSelectedDef] = useState<ComponentDefinition | null>(null);
  const [configValues, setConfigValues] = useState<Record<string, any>>({});
  const [selectedEntityType, setSelectedEntityType] = useState<BoardEntityType>(
    initialEntity.entityType || boardEntityType || BOARD_ENTITY_TYPES.website,
  );
  const [selectedEntityId, setSelectedEntityId] = useState(initialEntity.entityId || boardEntityId);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [search, setSearch] = useState('');

  const allDefinitions = useMemo(() => getComponentDefinitions(), []);
  const isOpenType = isOpenBoardType(boardType);
  const activeEntityType = isOpenType ? selectedEntityType : boardEntityType;
  const isSelectedDefSupported = selectedDef
    ? isBoardComponentSupported(selectedDef.type, activeEntityType, boardType)
    : false;

  useEffect(() => {
    if (!initialConfig) {
      return;
    }

    const definition = allDefinitions.find(def => def.type === initialConfig.type);

    if (!definition) {
      return;
    }

    setSelectedDef(definition);
    const entityType = initialEntity.entityType || boardEntityType || BOARD_ENTITY_TYPES.website;
    setConfigValues(getDefaultConfigValues(definition, initialConfig, entityType));
    setSelectedEntityType(entityType);
    setSelectedEntityId(initialEntity.entityId || boardEntityId);
    setTitle(initialConfig.title ?? definition.name);
    setDescription(initialConfig.description || '');
  }, [
    initialConfig,
    allDefinitions,
    boardEntityId,
    boardEntityType,
    initialEntity.entityId,
    initialEntity.entityType,
  ]);

  const handleSelectComponent = (def: ComponentDefinition) => {
    setSelectedDef(def);
    setConfigValues(getDefaultConfigValues(def, undefined, activeEntityType));
    setTitle(def.name);
    setDescription('');
  };

  const handleConfigChange = (name: string, value: any) => {
    setConfigValues(prev => ({ ...prev, [name]: value }));
  };

  const handleConfigPatch = (patch: Record<string, any>) => {
    setConfigValues(prev => ({ ...prev, ...patch }));
  };

  // Only the website picker calls this. Loading a saved config sets the website from the effect
  // above, so a saved event, property and dataType are kept.
  const handleWebsiteChange = (value: string) => {
    setConfigValues(prev => {
      const next = resetEventPropertyValues(prev, selectedEntityId, value);
      if (selectedEntityId === value || !next.segmentId) return next;
      const { segmentId: _segmentId, ...rest } = next;
      return rest;
    });
    setSelectedEntityId(value);
  };

  const handleEntityTypeChange = (value: string) => {
    const nextEntityType = value as BoardEntityType;
    setSelectedEntityType(nextEntityType);
    setSelectedEntityId(undefined);

    if (selectedDef && isBoardComponentSupported(selectedDef.type, nextEntityType, boardType)) {
      setConfigValues(getDefaultConfigValues(selectedDef, undefined, nextEntityType));
    } else {
      setSelectedDef(null);
      setConfigValues({});
      setTitle('');
      setDescription('');
    }
  };

  const needsWebsite = selectedDef?.requiresWebsite !== false;
  const resolvedEntityType = needsWebsite
    ? isOpenType
      ? selectedEntityType
      : boardEntityType
    : undefined;
  const resolvedEntityId = needsWebsite
    ? isOpenType
      ? selectedEntityId
      : boardEntityId
    : undefined;

  const showSegment =
    isOpenType &&
    selectedDef?.type === 'WebsiteMetricsBar' &&
    resolvedEntityType === BOARD_ENTITY_TYPES.website;
  const { modified: segmentsModified } = useModified('segments');
  const { data: segments, isLoading: loadingSegments } = useQuery({
    queryKey: ['board-segment-options', resolvedEntityId, segmentsModified],
    enabled: showSegment && !!resolvedEntityId,
    queryFn: async () => {
      const items: { id: string; name: string }[] = [];
      for (let page = 1; ; page++) {
        const result: PageResult<typeof items> = await get(
          `/websites/${resolvedEntityId}/segments`,
          { type: 'segment', page, pageSize: 100 },
        );
        if (!result.data.length || result.page !== page) break;
        items.push(...result.data.map(({ id, name }) => ({ id, name })));
        if (items.length >= result.count) break;
      }
      return items;
    },
  });

  const reportFields = selectedDef?.configFields?.filter(
    field => field.type === 'report' && field.reportType,
  );
  const { modified: funnelsModified } = useModified('websites:funnels');
  const { modified: goalsModified } = useModified('websites:goals');
  const { data: reportOptionsData, isLoading: isLoadingReportOptions } = useQuery({
    queryKey: [
      'board-component-report-options',
      funnelsModified,
      goalsModified,
      {
        websiteId: resolvedEntityId,
        reportTypes: reportFields?.map(field => field.reportType).join(','),
      },
    ],
    queryFn: async () => {
      const types = [...new Set(reportFields?.map(field => field.reportType).filter(Boolean))];

      const entries = await Promise.all(
        types.map(async type => {
          const response = await get(`/websites/${resolvedEntityId}/${type}s`, {
            pageSize: 1000,
          });

          return [type, response.data] as const;
        }),
      );

      return Object.fromEntries(entries);
    },
    enabled: !!resolvedEntityId && !!reportFields?.length,
  });
  const reportOptionsByType = reportOptionsData ?? {};

  const hasEventFields = !!selectedDef?.configFields?.some(
    field => field.type === 'event' || field.type === 'eventProperty',
  );
  const { data: eventDataProperties, isLoading: isLoadingEventDataProperties } =
    useEventDataPropertiesQuery(resolvedEntityId, {
      enabled: hasEventFields && !!resolvedEntityId,
    });

  const hasRequiredConfig = selectedDef
    ? (selectedDef.configFields ?? []).every(field => {
        if (!field.required) {
          return true;
        }

        const value = configValues[field.name];
        return value !== undefined && value !== null && value !== '';
      })
    : false;

  const entityTypeItems = [
    { value: BOARD_ENTITY_TYPES.website, label: t(labels.website), icon: <Globe /> },
    { value: BOARD_ENTITY_TYPES.pixel, label: t(labels.pixel), icon: <Grid2x2 /> },
    { value: BOARD_ENTITY_TYPES.link, label: t(labels.link), icon: <Link /> },
  ];

  const handleAdd = () => {
    if (
      !selectedDef ||
      !isSelectedDefSupported ||
      (needsWebsite && isOpenType && !resolvedEntityId)
    )
      return;

    const props: Record<string, any> = {};

    if (selectedDef.defaultProps) {
      Object.assign(props, selectedDef.defaultProps);
    }

    Object.assign(props, configValues);

    for (const field of selectedDef.configFields ?? []) {
      if (field.type === 'number' && props[field.name] != null && props[field.name] !== '') {
        props[field.name] = Number(props[field.name]);
      }
    }

    const config: BoardComponentConfig = {
      type: selectedDef.type,
      ...(needsWebsite && isOpenType && resolvedEntityId
        ? { entityType: resolvedEntityType, entityId: resolvedEntityId }
        : {}),
      title,
      description,
    };

    if (Object.keys(props).length > 0) {
      config.props = props;
    }

    onSelect(config);
  };

  const previewConfig: BoardComponentConfig | null = useMemo(
    () =>
      selectedDef
        ? {
            type: selectedDef.type,
            props: { ...selectedDef.defaultProps, ...configValues },
          }
        : null,
    [selectedDef, configValues],
  );

  const selectedReportLabel = useMemo(() => {
    const reportField = reportFields?.[0];
    if (!reportField?.reportType) {
      return undefined;
    }

    const selectedId = configValues[reportField.name];
    if (!selectedId) {
      return undefined;
    }

    const options = reportOptionsByType[reportField.reportType] ?? [];
    return options.find((option: { id: string; name: string }) => option.id === selectedId)?.name;
  }, [reportFields, configValues, reportOptionsByType]);

  const missingEntity = !!selectedDef && needsWebsite && isOpenType && !resolvedEntityId;
  const canSave = !!selectedDef && isSelectedDefSupported && hasRequiredConfig && !missingEntity;

  const availableDefinitions = useMemo(
    () =>
      allDefinitions.filter(
        def =>
          def.type === selectedDef?.type ||
          isBoardComponentSupported(def.type, activeEntityType, boardType),
      ),
    [allDefinitions, selectedDef?.type, activeEntityType, boardType],
  );

  const filteredDefinitions = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return availableDefinitions;
    }

    return availableDefinitions.filter(
      def =>
        def.name.toLowerCase().includes(query) ||
        def.description.toLowerCase().includes(query) ||
        (def.group ?? '').toLowerCase().includes(query),
    );
  }, [availableDefinitions, search]);

  const groupedDefinitions = useMemo(() => {
    const order = new Map(COMPONENT_GROUP_ORDER.map((group, index) => [group, index]));
    const groups = new Map<string, ComponentDefinition[]>();

    for (const def of filteredDefinitions) {
      const group = def.group ?? 'Other';
      const items = groups.get(group) ?? [];
      items.push(def);
      groups.set(group, items);
    }

    return Array.from(groups.entries())
      .sort(([a], [b]) => {
        const left = order.get(a) ?? Number.MAX_SAFE_INTEGER;
        const right = order.get(b) ?? Number.MAX_SAFE_INTEGER;

        if (left !== right) {
          return left - right;
        }

        return a.localeCompare(b);
      })
      .map(([group, definitions]) => ({
        group,
        definitions,
      }));
  }, [filteredDefinitions]);

  const configFields = selectedDef?.configFields ?? [];

  const renderConfigField = (field: ConfigField) => {
    const reportItems =
      field.type === 'report'
        ? (reportOptionsByType[field.reportType ?? ''] ?? []).map(
            (option: { id: string; name: string }) => ({
              id: option.id,
              name: option.name,
            }),
          )
        : [];

    return (
      <Field key={field.name} className="min-w-0 gap-1.5">
        <FieldLabel>{field.label}</FieldLabel>

        {field.type === 'select' && (
          <Select
            items={field.optionsByEntityType?.[activeEntityType] ?? field.options}
            value={String(configValues[field.name] ?? field.defaultValue ?? '')}
            onValueChange={value => handleConfigChange(field.name, value as string)}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false} style={{ maxHeight: 300 }}>
              <SelectGroup>
                {(field.optionsByEntityType?.[activeEntityType] ?? field.options)?.map(option => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        )}

        {field.type === 'segmented' && (
          <SegmentedControl
            fullWidth
            items={field.optionsByEntityType?.[activeEntityType] ?? field.options ?? []}
            value={String(configValues[field.name] ?? field.defaultValue ?? '')}
            onChange={value => handleConfigChange(field.name, value)}
          />
        )}

        {field.type === 'text' && (
          <TextField
            value={String(configValues[field.name] ?? field.defaultValue ?? '')}
            onValueChange={(value: string) => handleConfigChange(field.name, value)}
          />
        )}

        {field.type === 'number' && (
          <TextField
            type="number"
            value={String(configValues[field.name] ?? field.defaultValue ?? '')}
            onValueChange={(value: string) => handleConfigChange(field.name, value)}
          />
        )}

        {field.type === 'textarea' && (
          <TextField
            asTextArea
            resize="vertical"
            value={String(configValues[field.name] ?? field.defaultValue ?? '')}
            onValueChange={(value: string) => handleConfigChange(field.name, value)}
            style={{ minHeight: 96 }}
          />
        )}

        {(field.type === 'event' || field.type === 'eventProperty') && (
          <BoardEventPropertyField
            fieldType={field.type}
            data={eventDataProperties}
            values={configValues}
            onChange={handleConfigPatch}
            isLoading={isLoadingEventDataProperties}
          />
        )}

        {field.type === 'report' && (
          <SearchSelect
            items={reportItems}
            value={(configValues[field.name] ?? field.defaultValue) || null}
            onValueChange={value => handleConfigChange(field.name, value)}
            placeholder={t(labels.select)}
            searchPlaceholder={t(labels.search)}
            emptyMessage={t(messages.noResultsFound)}
            isLoading={isLoadingReportOptions}
            disabled={!resolvedEntityId}
            maxHeight={300}
            triggerProps={{ className: 'w-full justify-between' }}
          />
        )}
      </Field>
    );
  };

  return (
    <Column gap="4">
      {isOpenType && (
        <Row alignItems="center" justifyContent="space-between" gap="3" wrap="wrap">
          <Row alignItems="center" gap="3" wrap="wrap" style={{ minWidth: 0 }}>
            <Text size="sm" color="muted">
              {t(labels.source)}
            </Text>
            <ToggleGroup
              size="sm"
              value={[selectedEntityType]}
              onValueChange={values => {
                const next = values[0];
                if (next && next !== selectedEntityType) {
                  handleEntityTypeChange(next);
                }
              }}
            >
              {entityTypeItems.map(item => (
                <ToggleGroupItem key={item.value} value={item.value}>
                  <Row alignItems="center" gap="1.5">
                    <Icon size="xs">{item.icon}</Icon>
                    <Text size="sm">{item.label}</Text>
                  </Row>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <Box style={{ width: 240, maxWidth: '100%' }}>
              {selectedEntityType === BOARD_ENTITY_TYPES.pixel ? (
                <PixelSelect
                  pixelId={selectedEntityId}
                  teamId={teamId}
                  placeholder={t(labels.selectPixel)}
                  buttonProps={{ className: 'w-full' }}
                  onChange={value => setSelectedEntityId(value as string)}
                />
              ) : selectedEntityType === BOARD_ENTITY_TYPES.link ? (
                <LinkSelect
                  linkId={selectedEntityId}
                  teamId={teamId}
                  placeholder={t(labels.selectLink)}
                  buttonProps={{ className: 'w-full' }}
                  onChange={value => setSelectedEntityId(value as string)}
                />
              ) : (
                <WebsiteSelect
                  websiteId={selectedEntityId}
                  teamId={teamId}
                  placeholder={t(labels.selectWebsite)}
                  buttonProps={{ className: 'w-full' }}
                  onChange={value => handleWebsiteChange(value as string)}
                />
              )}
            </Box>
          </Row>
          {selectedDef && !needsWebsite && (
            <Text size="xs" color="muted">
              No source required
            </Text>
          )}
        </Row>
      )}

      <Row
        gap="4"
        style={{
          height: isOpenType
            ? 'min(680px, calc(100dvh - 200px))'
            : 'min(740px, calc(100dvh - 140px))',
          minHeight: 520,
        }}
      >
        {/* Left Rail: Component Catalog */}
        <Column gap="3" height="100%" style={{ width: 212, flexShrink: 0, minWidth: 0 }}>
          <SearchField
            value={search}
            onValueChange={setSearch}
            delay={0}
            placeholder={t(labels.search)}
          />
          <OverlayScrollArea showScrollIndicators style={{ flex: 1, minHeight: 0 }}>
            {groupedDefinitions.length > 0 ? (
              <Column gap="3">
                {groupedDefinitions.map(({ group, definitions }) => (
                  <Column key={group} gap="1">
                    <Box paddingX="2" paddingY="1">
                      <Text size="xs" color="muted" weight="semibold">
                        {group}
                      </Text>
                    </Box>
                    {definitions.map(def => {
                      const ComponentIcon = def.icon;
                      const isSelected = selectedDef?.type === def.type;

                      return (
                        <button
                          key={def.type}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => handleSelectComponent(def)}
                          className={`flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            isSelected
                              ? 'bg-muted text-foreground'
                              : 'text-foreground hover:bg-muted/60'
                          }`}
                        >
                          <Box
                            paddingTop="0.5"
                            style={{ flexShrink: 0 }}
                            color={isSelected ? 'primary' : 'muted'}
                          >
                            <ComponentIcon size={16} />
                          </Box>
                          <Column gap="0.5" style={{ minWidth: 0, flex: 1 }}>
                            <Text size="sm" weight={isSelected ? 'semibold' : 'medium'} truncate>
                              {def.name}
                            </Text>
                            <Text size="xs" color="muted" truncate title={def.description}>
                              {def.description}
                            </Text>
                          </Column>
                        </button>
                      );
                    })}
                  </Column>
                ))}
              </Column>
            ) : (
              <Column alignItems="center" justifyContent="center" height="100%" padding="4">
                <Text size="sm" color="muted">
                  {t(messages.noResultsFound)}
                </Text>
              </Column>
            )}
          </OverlayScrollArea>
        </Column>

        {/* Center Stage: Live Preview */}
        <Column flexGrow={1} height="100%" style={{ minWidth: 0, minHeight: 0 }}>
          {selectedDef && previewConfig ? (
            <Column
              border
              borderRadius
              backgroundColor="page"
              flexGrow={1}
              overflow="hidden"
              style={{ minHeight: 0, minWidth: 0 }}
            >
              <OverlayScrollArea showScrollIndicators style={{ flex: 1, minHeight: 0 }}>
                <BoardComponentPreview
                  config={previewConfig}
                  title={title}
                  description={description}
                  fallbackTitle={selectedDef.name}
                  entityType={activeEntityType}
                  reportLabel={selectedReportLabel}
                />
              </OverlayScrollArea>
            </Column>
          ) : (
            <Column
              border
              borderRadius
              backgroundColor="muted"
              alignItems="center"
              justifyContent="center"
              gap="2"
              flexGrow={1}
              padding="6"
            >
              <Icon size="lg" color="muted">
                <LayoutGrid />
              </Icon>
              <Text color="muted">{t(messages.selectComponentPreview)}</Text>
            </Column>
          )}
        </Column>

        {/* Right Rail: Settings Inspector */}
        {selectedDef && previewConfig && (
          <Column height="100%" style={{ width: 248, flexShrink: 0, minWidth: 0, minHeight: 0 }}>
            <OverlayScrollArea showScrollIndicators style={{ flex: 1, minHeight: 0 }}>
              <Column gap="4" padding="1">
                <Field className="min-w-0 gap-1.5">
                  <FieldLabel>{t(labels.title)}</FieldLabel>
                  <TextField
                    value={title}
                    onValueChange={setTitle}
                    placeholder={selectedDef.name}
                    autoComplete="off"
                  />
                </Field>
                <Field className="min-w-0 gap-1.5">
                  <FieldLabel>{t(labels.description)}</FieldLabel>
                  <TextField
                    asTextArea
                    resize="vertical"
                    value={description}
                    onValueChange={setDescription}
                    placeholder={t(labels.addDescription)}
                    autoComplete="off"
                  />
                </Field>
                {showSegment && (
                  <Field>
                    <FieldLabel>{t(labels.segment)}</FieldLabel>
                    <SearchSelect
                      items={[{ id: 'default', name: t(labels.none) }, ...(segments ?? [])]}
                      value={configValues.segmentId || 'default'}
                      onValueChange={id =>
                        handleConfigChange('segmentId', id === 'default' ? undefined : id)
                      }
                      searchPlaceholder={t(labels.search)}
                      emptyMessage={t(messages.noResultsFound)}
                      isLoading={loadingSegments}
                      disabled={!resolvedEntityId}
                      triggerProps={{ className: 'w-full justify-between' }}
                    />
                  </Field>
                )}
                {configFields.length > 0 && (
                  <>
                    <ListSeparator />
                    <Column gap="4">{configFields.map(renderConfigField)}</Column>
                  </>
                )}
              </Column>
            </OverlayScrollArea>
          </Column>
        )}
      </Row>

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          {t(labels.cancel)}
        </Button>
        <Button onClick={handleAdd} disabled={!canSave}>
          {t(labels.save)}
        </Button>
      </DialogFooter>
    </Column>
  );
}
