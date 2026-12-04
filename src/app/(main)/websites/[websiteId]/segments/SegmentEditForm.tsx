import {
  Button,
  Column,
  DialogFooter,
  Form,
  FormField,
  FormSubmitButton,
  Row,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TextField,
} from '@umami/react-zen';
import { type CSSProperties, useEffect, useState } from 'react';
import { FieldFiltersSkeleton } from '@/components/common/LoadingSkeletons';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import { useMessages, useUpdateQuery, useWebsiteSegmentQuery } from '@/components/hooks';
import { FieldFilters } from '@/components/input/FieldFilters';
import { PropertyFilters } from '@/components/property-data/PropertyFilters';
import type { SessionPropertyFilter } from '@/lib/types';

// The tab content fills the remaining height and its scroll area takes all of it.
const tabContentStyle: CSSProperties = {
  display: 'grid',
  gridTemplateRows: 'minmax(0, 1fr)',
  minHeight: 0,
  margin: -4,
};

// The padding keeps focus rings from being clipped by the scroll area.
const scrollBodyStyle: CSSProperties = { padding: 4 };

export function SegmentEditForm({
  segmentId,
  websiteId,
  filters = [],
  sessionPropertyFilters = [],
  showFilters = true,
  onSave,
  onClose,
}: {
  segmentId?: string;
  websiteId: string;
  filters?: any[];
  sessionPropertyFilters?: SessionPropertyFilter[];
  showFilters?: boolean;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { data } = useWebsiteSegmentQuery(websiteId, segmentId);
  const { t, labels, messages, getErrorMessage } = useMessages();
  const [currentMatch, setCurrentMatch] = useState<string>('all');

  useEffect(() => {
    setCurrentMatch((data?.parameters as any)?.match || 'all');
  }, [data]);

  const { mutateAsync, error, isPending, touch, toast } = useUpdateQuery(
    `/websites/${websiteId}/segments${segmentId ? `/${segmentId}` : ''}`,
    {
      type: 'segment',
    },
  );

  const handleSubmit = async (formData: any) => {
    await mutateAsync(
      {
        ...formData,
        parameters: {
          ...formData.parameters,
          match: currentMatch !== 'all' ? currentMatch : undefined,
        },
      },
      {
        onSuccess: async () => {
          toast(t(messages.saved));
          touch('segments');
          onSave?.();
          onClose?.();
        },
      },
    );
  };

  if (segmentId && !data) {
    return <SegmentEditFormSkeleton showFilters={showFilters} />;
  }

  return (
    <Form
      onSubmit={handleSubmit}
      defaultValues={data || { name: '', parameters: { filters, sessionPropertyFilters } }}
      error={getErrorMessage(error)}
      // Fills the dialog so only the fields scroll, keeping the footer in view.
      style={{ flexGrow: 1, minHeight: 0 }}
    >
      <FormField name="name" label={t(labels.name)} rules={{ required: t(labels.required) }}>
        <TextField autoFocus={!segmentId} />
      </FormField>
      {showFilters && (
        // Only the open tab's content scrolls, so the tabs and footer stay in view.
        <Tabs defaultValue="filters" style={{ flexGrow: 1, minHeight: 0 }}>
          <TabsList>
            <TabsTrigger value="filters">{t(labels.filters)}</TabsTrigger>
            <TabsTrigger value="sessionData">{t(labels.sessionData)}</TabsTrigger>
          </TabsList>
          <TabsContent value="filters" style={tabContentStyle}>
            <OverlayScrollArea>
              <div style={scrollBodyStyle}>
                <FormField name="parameters.filters">
                  {({ field }) => (
                    <FieldFilters
                      websiteId={websiteId}
                      value={field.value}
                      onChange={field.onChange}
                      match={currentMatch}
                      onMatchChange={setCurrentMatch}
                    />
                  )}
                </FormField>
              </div>
            </OverlayScrollArea>
          </TabsContent>
          <TabsContent value="sessionData" style={tabContentStyle}>
            <OverlayScrollArea>
              <div style={scrollBodyStyle}>
                <FormField name="parameters.sessionPropertyFilters">
                  {({ field }) => (
                    <PropertyFilters
                      source="session"
                      websiteId={websiteId}
                      value={field.value ?? []}
                      onChange={field.onChange}
                    />
                  )}
                </FormField>
              </div>
            </OverlayScrollArea>
          </TabsContent>
        </Tabs>
      )}
      <DialogFooter>
        <Button variant="outline" disabled={isPending} onClick={onClose}>
          {t(labels.cancel)}
        </Button>
        <FormSubmitButton data-test="button-submit" disabled={isPending}>
          {t(labels.save)}
        </FormSubmitButton>
      </DialogFooter>
    </Form>
  );
}

function SegmentEditFormSkeleton({ showFilters }: { showFilters?: boolean }) {
  const label = <Skeleton style={{ width: 72, height: 14 }} />;
  const button = <Skeleton style={{ width: 80, height: 36 }} />;

  return (
    <Column
      aria-busy="true"
      data-test="segment-edit-form-skeleton"
      gap="6"
      style={{ flexGrow: 1, minHeight: 0 }}
    >
      <Column gap="2">
        {label}
        <Skeleton style={{ width: '100%', height: 36 }} />
      </Column>
      {showFilters && (
        <Column gap="4" style={{ flexGrow: 1, minHeight: 0 }}>
          <Row gap="4">
            <Skeleton style={{ width: 56, height: 20 }} />
            <Skeleton style={{ width: 96, height: 20 }} />
          </Row>
          <FieldFiltersSkeleton />
        </Column>
      )}
      <Row justifyContent="flex-end" gap="2">
        {button}
        {button}
      </Row>
    </Column>
  );
}
