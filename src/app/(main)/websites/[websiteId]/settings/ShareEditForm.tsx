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
  ListItem,
  ListSeparator,
  Row,
  Select,
  Skeleton,
  Text,
  TextField,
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
import { SHARE_NAV_ITEMS } from './constants';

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
    SHARE_NAV_ITEMS.forEach(section => {
      section.items.forEach(item => {
        parameters[item.id] = data[item.id] ?? false;
      });
    });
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
        <ListSeparator />
        <Column gap="4">
          <Row alignItems="center" justifyContent="space-between" gap="3">
            <Skeleton style={{ width: 48, height: 16 }} />
            <Skeleton style={{ width: 80, height: 32 }} />
          </Row>
          <Grid columns={{ base: '1fr', sm: 'repeat(2, 1fr)' }} gapX="4" gapY="4">
            {SHARE_NAV_ITEMS.map(section => (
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
  SHARE_NAV_ITEMS.forEach(section => {
    section.items.forEach(item => {
      const defaultSelected = item.id === 'overview' || item.id === 'events';
      defaultValues[item.id] = share?.parameters?.[item.id] ?? defaultSelected;
    });
  });

  // Get all item ids for validation
  const allItemIds = SHARE_NAV_ITEMS.flatMap(section => section.items.map(item => item.id));

  return (
    <Form onSubmit={handleSubmit} error={getErrorMessage(error)} defaultValues={defaultValues}>
      {({ watch, setValue }) => {
        const values = watch();
        const hasSelection = allItemIds.some(id => values[id]);
        const allSelected = allItemIds.every(id => values[id]);

        const handleToggleAll = () => {
          const next = !allSelected;
          allItemIds.forEach(id => {
            setValue(id, next, { shouldDirty: true });
          });
        };

        return (
          <Column gap="6">
            {url && <TextField label={t(labels.shareUrl)} value={url} readOnly allowCopy />}
            <FormField label={t(labels.name)} name="name" rules={{ required: t(labels.required) }}>
              <TextField autoComplete="off" autoFocus={!isEditing} />
            </FormField>
            <ShareSettingsFields />
            <ListSeparator />
            <Column gap="4">
              <Row alignItems="center" justifyContent="space-between" gap="3">
                <FieldTitle>{t(labels.pages)}</FieldTitle>
                <Button type="button" variant="outline" size="sm" onClick={handleToggleAll}>
                  {t(allSelected ? labels.clearAll : labels.selectAll)}
                </Button>
              </Row>
              <Grid columns={{ base: '1fr', sm: 'repeat(2, 1fr)' }} gapX="4" gapY="4">
                {SHARE_NAV_ITEMS.map(section => (
                  <Column key={section.section} gap="2">
                    <Text size="xs" weight="medium" color="muted">
                      {t((labels as any)[section.section])}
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
                                  className={cn(
                                    'w-full cursor-pointer items-center gap-2.5 rounded-md border px-2.5 py-1.5 text-sm font-normal text-foreground transition-colors',
                                    checked
                                      ? 'border-primary/40 bg-primary/5 dark:border-primary/30 dark:bg-primary/10'
                                      : 'border-border bg-background hover:bg-muted/50',
                                  )}
                                >
                                  <Checkbox
                                    id={checkboxId}
                                    checked={checked}
                                    onCheckedChange={field.onChange}
                                  />
                                  {t((labels as any)[item.label])}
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
                <ListSeparator />
                <FormField label={t(labels.segment)} name="segment">
                  <Select>
                    <ListItem id="">{t(labels.none)}</ListItem>
                    {segmentsData?.data?.map((item: { id: string; name: string }) => (
                      <ListItem key={item.id} id={item.id}>
                        {item.name}
                      </ListItem>
                    ))}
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
