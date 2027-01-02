import {
  Button,
  Checkbox,
  Column,
  cn,
  DialogFooter,
  FieldLabel,
  FieldTitle,
  Form,
  FormController,
  FormField,
  FormSubmitButton,
  Grid,
  Row,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Skeleton,
  Text,
  TextInput,
} from '@umami/react-zen';
import { useEffect, useId, useState } from 'react';
import {
  useApi,
  useConfig,
  useMessages,
  useModified,
  useWebsiteSegmentsQuery,
} from '@/components/hooks';
import { FieldFilters } from '@/components/input/FieldFilters';
import { ShareFormSkeleton } from '@/components/share/ShareFormSkeleton';
import { ShareSettingsFields } from '@/components/share/ShareSettingsFields';
import { ENTITY_TYPE } from '@/lib/constants';
import {
  DEFAULT_SHARE_SECTIONS,
  getShareSectionIds,
  SHARE_GROUPS,
  SHARE_SECTION_IDS,
} from '@/lib/share-sections';
import styles from './ShareEditForm.module.css';

export function ShareEditForm({
  shareId,
  websiteId,
  onSave,
  onClose,
}: {
  shareId?: string;
  websiteId?: string;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { t, labels, getErrorMessage } = useMessages();
  const { cloudMode } = useConfig();
  const { get, post } = useApi();
  const { touch } = useModified();
  const { modified } = useModified('shares');
  const [share, setShare] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(!!shareId);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<any>(null);
  const [currentMatch, setCurrentMatch] = useState<string>('all');

  const idPrefix = useId();
  const isEditing = !!shareId;
  const targetWebsiteId =
    websiteId || (share?.shareType === ENTITY_TYPE.website ? share?.entityId : undefined);
  const { data: segmentsData } = useWebsiteSegmentsQuery(targetWebsiteId, { type: 'segment' });

  const getUrl = (slug: string) => {
    return `${cloudMode ? process.env.cloudUrl : window?.location.origin}${process.env.basePath || ''}/share/${slug}`;
  };

  useEffect(() => {
    setCurrentMatch(share?.parameters?.match || 'all');
  }, [share]);

  useEffect(() => {
    if (!shareId) return;

    const loadShare = async () => {
      setIsLoading(true);
      try {
        const data = await get(`/share/id/${shareId}`);
        setShare(data);
      } finally {
        setIsLoading(false);
      }
    };
    loadShare();
  }, [shareId, modified]);

  const handleSubmit = async (data: any) => {
    const parameters: Record<string, any> = {};
    for (const id of SHARE_SECTION_IDS) {
      parameters[id] = data[id] ?? false;
    }
    parameters.allowFilter = data.allowFilter ?? true;
    parameters.theme = data.theme === 'system' ? undefined : data.theme;

    if (targetWebsiteId) {
      parameters.segment = data.segment || undefined;
      parameters.filters = data.filters?.length ? data.filters : undefined;
      parameters.match = currentMatch !== 'all' ? currentMatch : undefined;
    }

    setIsPending(true);
    setError(null);

    try {
      if (isEditing) {
        await post(`/share/id/${shareId}`, {
          name: data.name,
          slug: share.slug,
          parameters,
        });
      } else {
        await post(`/websites/${websiteId}/shares`, {
          name: data.name,
          parameters,
        });
      }
      touch('shares');
      onSave?.();
      onClose?.();
    } catch (e) {
      setError(e);
    } finally {
      setIsPending(false);
    }
  };

  if (isLoading) {
    return (
      <ShareFormSkeleton fields={2} showCancel={!!onClose} data-test="share-edit-form-skeleton">
        <Separator />
        <Column gap="4">
          <Row alignItems="center" justifyContent="space-between" gap="3">
            <Skeleton style={{ width: 48, height: 16 }} />
            <Skeleton style={{ width: 80, height: 32 }} />
          </Row>
          <Grid columns={{ base: '1fr', sm: 'repeat(2, 1fr)' }} gapX="4" gapY="4">
            {SHARE_GROUPS.map(section => (
              <Column key={section.section} gap="2">
                <Skeleton style={{ width: 64, height: 12 }} />
                <Column gap="1.5">
                  {section.items.map(item => (
                    <Skeleton key={item.id} style={{ width: '100%', height: 34 }} />
                  ))}
                </Column>
              </Column>
            ))}
          </Grid>
        </Column>
      </ShareFormSkeleton>
    );
  }

  const url = isEditing ? getUrl(share?.slug || '') : null;

  // Build default values from share parameters
  const defaultValues: Record<string, any> = {
    name: share?.name || '',
    allowFilter: share?.parameters?.allowFilter ?? true,
    theme: share?.parameters?.theme || 'system',
    segment: share?.parameters?.segment || '',
    filters: share?.parameters?.filters || [],
    match: share?.parameters?.match || 'all',
  };
  const selected = getShareSectionIds(isEditing ? share?.parameters : DEFAULT_SHARE_SECTIONS);
  for (const id of SHARE_SECTION_IDS) {
    defaultValues[id] = selected.includes(id);
  }
  const segmentItems = [
    { value: '', label: t(labels.none) },
    ...(segmentsData?.data?.map((item: { id: string; name: string }) => ({
      value: item.id,
      label: item.name,
    })) ?? []),
  ];

  return (
    <Form onSubmit={handleSubmit} error={getErrorMessage(error)} defaultValues={defaultValues}>
      {({ watch, setValue }) => {
        const values = watch();
        const hasSelection = SHARE_SECTION_IDS.some(id => values[id]);
        const allSelected = SHARE_SECTION_IDS.every(id => values[id]);

        const handleToggleAll = () => {
          const next = !allSelected;
          SHARE_SECTION_IDS.forEach(id => {
            setValue(id, next, { shouldDirty: true });
          });
        };

        return (
          <Column gap="6">
            {url && <TextInput label={t(labels.shareUrl)} value={url} readOnly allowCopy />}
            <FormField label={t(labels.name)} name="name" rules={{ required: t(labels.required) }}>
              <TextInput autoComplete="off" autoFocus={!isEditing} />
            </FormField>
            <ShareSettingsFields />
            <Separator />
            <Column gap="4">
              <Row alignItems="center" justifyContent="space-between" gap="3">
                <FieldTitle>{t(labels.pages)}</FieldTitle>
                <Button type="button" variant="outline" size="sm" onClick={handleToggleAll}>
                  {t(allSelected ? labels.clearAll : labels.selectAll)}
                </Button>
              </Row>
              <Grid columns={{ base: '1fr', sm: 'repeat(2, 1fr)' }} gapX="4" gapY="4">
                {SHARE_GROUPS.map(section => (
                  <Column key={section.section} gap="2">
                    <Text size="xs" weight="medium" color="muted">
                      {t(labels[section.section])}
                    </Text>
                    <Column gap="1.5">
                      {section.items.map(item => {
                        const checkboxId = `${idPrefix}-${item.id}`;
                        return (
                          <FormController key={item.id} name={item.id}>
                            {({ field }) => {
                              const checked = !!field.value;
                              return (
                                <FieldLabel
                                  htmlFor={checkboxId}
                                  className={cn(styles.option, checked && styles.checked)}
                                >
                                  <Checkbox
                                    id={checkboxId}
                                    checked={checked}
                                    onCheckedChange={field.onChange}
                                  />
                                  {t(labels[item.id])}
                                </FieldLabel>
                              );
                            }}
                          </FormController>
                        );
                      })}
                    </Column>
                  </Column>
                ))}
              </Grid>
            </Column>
            {targetWebsiteId && (
              <>
                <Separator />
                <FormField label={t(labels.segment)} name="segment">
                  <Select items={segmentItems}>
                    <SelectTrigger style={{ width: '100%' }}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent alignItemWithTrigger={false}>
                      <SelectGroup>
                        {segmentItems.map(item => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </FormField>
                <Column gap="1">
                  <Text weight="bold">{t(labels.filters)}</Text>
                  <FormField name="filters">
                    <FieldFilters
                      websiteId={targetWebsiteId}
                      match={currentMatch}
                      onMatchChange={setCurrentMatch}
                    />
                  </FormField>
                </Column>
              </>
            )}
            <DialogFooter>
              {onClose && (
                <Button variant="outline" disabled={isPending} onClick={onClose}>
                  {t(labels.cancel)}
                </Button>
              )}
              <FormSubmitButton disabled={isPending || !hasSelection || !values.name}>
                {t(labels.save)}
              </FormSubmitButton>
            </DialogFooter>
          </Column>
        );
      }}
    </Form>
  );
}
