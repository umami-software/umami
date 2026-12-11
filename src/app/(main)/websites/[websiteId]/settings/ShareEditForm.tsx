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
  ListSeparator,
  Loading,
  Row,
  Switch,
  Text,
  TextField,
} from '@umami/react-zen';
import { useEffect, useId, useState } from 'react';
import { useApi, useConfig, useMessages, useModified } from '@/components/hooks';
import { ThemeModeSelector } from '@/components/input/ThemeModeSelector';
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
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { cloudMode } = useConfig();
  const { get, post } = useApi();
  const { touch } = useModified();
  const { modified } = useModified('shares');
  const [share, setShare] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(!!shareId);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<any>(null);

  const idPrefix = useId();
  const isEditing = !!shareId;

  const getUrl = (slug: string) => {
    return `${cloudMode ? process.env.cloudUrl : window?.location.origin}${process.env.basePath || ''}/share/${slug}`;
  };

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
    const parameters: Record<string, boolean | string | undefined> = {};
    SHARE_NAV_ITEMS.forEach(section => {
      section.items.forEach(item => {
        parameters[item.id] = data[item.id] ?? false;
      });
    });
    parameters.allowFilter = data.allowFilter ?? true;
    parameters.theme = data.theme === 'system' ? undefined : data.theme;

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
    return <Loading placement="absolute" />;
  }

  const url = isEditing ? getUrl(share?.slug || '') : null;

  // Build default values from share parameters
  const defaultValues: Record<string, any> = {
    name: share?.name || '',
    allowFilter: share?.parameters?.allowFilter ?? true,
    theme: share?.parameters?.theme || 'system',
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
            <Column gap="4">
              <FormField name="theme">
                {() => (
                  <Row alignItems="center" justifyContent="space-between" gap="4" wrap="wrap">
                    <Column gap="1" className="min-w-[180px] flex-1">
                      <FieldTitle>{t(labels.theme)}</FieldTitle>
                      <Text size="sm" color="muted">
                        {t(messages.shareThemeDescription)}
                      </Text>
                    </Column>
                    <ThemeModeSelector
                      value={watch('theme')}
                      aria-label={t(labels.theme)}
                      onChange={value => setValue('theme', value, { shouldDirty: true })}
                    />
                  </Row>
                )}
              </FormField>
              <FormField name="allowFilter">
                {({ controlProps }) => (
                  <Row alignItems="center" justifyContent="space-between" gap="4">
                    <Column gap="1" className="min-w-0 flex-1">
                      <FieldLabel htmlFor={controlProps.id}>{t(labels.filters)}</FieldLabel>
                      <Text size="sm" color="muted">
                        {t(messages.shareFiltersDescription)}
                      </Text>
                    </Column>
                    <Switch
                      id={controlProps.id}
                      checked={watch('allowFilter')}
                      onCheckedChange={value =>
                        setValue('allowFilter', value, { shouldDirty: true })
                      }
                    />
                  </Row>
                )}
              </FormField>
            </Column>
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
