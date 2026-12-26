import {
  Button,
  Column,
  DialogFooter,
  Form,
  FormField,
  FormSubmitButton,
  TextField,
} from '@umami/react-zen';
import { useEffect, useState } from 'react';
import { BoardEntitySelect } from '@/app/(main)/boards/BoardEntitySelect';
import { useApi, useConfig, useMessages, useModified } from '@/components/hooks';
import { ShareFormSkeleton } from '@/components/share/ShareFormSkeleton';
import { ShareSettingsFields } from '@/components/share/ShareSettingsFields';
import { BOARD_ENTITY_TYPES, type BoardEntityType, getBoardEntityParamKey } from '@/lib/boards';

export function SimpleShareEditForm({
  shareId,
  entityType,
  teamId,
  onSave,
  onClose,
}: {
  shareId: string;
  entityType?: BoardEntityType;
  teamId?: string;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { t, labels, getErrorMessage } = useMessages();
  const config = useConfig();
  const { get, post } = useApi();
  const { touch } = useModified();
  const { modified } = useModified('shares');
  const [share, setShare] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<any>(null);

  const paramKey = getBoardEntityParamKey(entityType);
  const entityLabel =
    entityType === BOARD_ENTITY_TYPES.pixel
      ? t(labels.pixel)
      : entityType === BOARD_ENTITY_TYPES.link
        ? t(labels.link)
        : t(labels.website);

  const getUrl = (slug: string) => {
    return `${config?.cloudMode ? process.env.cloudUrl : window?.location.origin}${process.env.basePath || ''}/share/${slug}`;
  };

  useEffect(() => {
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
  }, [get, modified, shareId]);

  const handleSubmit = async (data: {
    name: string;
    entityId?: string;
    allowFilter?: boolean;
    theme?: string;
  }) => {
    setIsPending(true);
    setError(null);

    try {
      await post(`/share/id/${shareId}`, {
        name: data.name,
        slug: share.slug,
        parameters: {
          ...(share.parameters || {}),
          allowFilter: data.allowFilter ?? true,
          theme: data.theme === 'system' ? undefined : data.theme,
          ...(paramKey && data.entityId ? { [paramKey]: data.entityId } : {}),
        },
      });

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
      <ShareFormSkeleton
        fields={2}
        showEntitySelect={!!entityType}
        showCancel={!!onClose}
        data-test="simple-share-edit-form-skeleton"
      />
    );
  }

  const defaultEntityId = paramKey ? (share?.parameters?.[paramKey] ?? '') : '';

  return (
    <Form
      onSubmit={handleSubmit}
      error={getErrorMessage(error)}
      defaultValues={{
        name: share?.name || '',
        entityId: defaultEntityId,
        allowFilter: share?.parameters?.allowFilter ?? true,
        theme: share?.parameters?.theme || 'system',
      }}
    >
      {({ watch, setValue }) => (
        <Column gap="6">
          <TextField
            label={t(labels.shareUrl)}
            value={getUrl(share?.slug || '')}
            readOnly
            allowCopy
          />
          <FormField label={t(labels.name)} name="name" rules={{ required: t(labels.required) }}>
            <TextField autoComplete="off" autoFocus />
          </FormField>
          {entityType && (
            <FormField label={entityLabel} name="entityId" rules={{ required: t(labels.required) }}>
              {() => (
                <BoardEntitySelect
                  entityType={entityType}
                  entityId={watch('entityId')}
                  teamId={teamId}
                  onChange={value => setValue('entityId', value, { shouldDirty: true })}
                />
              )}
            </FormField>
          )}
          <ShareSettingsFields />
          <DialogFooter>
            {onClose && (
              <Button variant="outline" disabled={isPending} onClick={onClose}>
                {t(labels.cancel)}
              </Button>
            )}
            <FormSubmitButton disabled={isPending || (!!entityType && !watch('entityId'))}>
              {t(labels.save)}
            </FormSubmitButton>
          </DialogFooter>
        </Column>
      )}
    </Form>
  );
}
