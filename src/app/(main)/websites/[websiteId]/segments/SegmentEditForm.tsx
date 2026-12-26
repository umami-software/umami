import {
  Button,
  Column,
  DialogFooter,
  Form,
  FormController,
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
import { useEffect, useState } from 'react';
import { FieldFiltersSkeleton } from '@/components/common/LoadingSkeletons';
import { useMessages, useUpdateQuery, useWebsiteSegmentQuery } from '@/components/hooks';
import { ListFilter, User } from '@/components/icons';
import { FieldFilters } from '@/components/input/FieldFilters';
import { useFilterFormLayout } from '@/components/input/useFilterFormLayout';
import { PropertyFilters } from '@/components/property-data/PropertyFilters';
import type { SessionPropertyFilter } from '@/lib/types';

// Laid out like the filter dialog (FilterEditForm), which shares these tabs and panels.
const tabsStyle = { flex: 1, minHeight: 0, gridTemplateRows: 'auto 1fr', overflow: 'hidden' };

export function SegmentEditForm({
  segmentId,
  websiteId,
  match = 'all',
  filters = [],
  sessionPropertyFilters = [],
  showFilters = true,
  onSave,
  onClose,
}: {
  segmentId?: string;
  websiteId: string;
  match?: string;
  filters?: any[];
  sessionPropertyFilters?: SessionPropertyFilter[];
  showFilters?: boolean;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { data } = useWebsiteSegmentQuery(websiteId, segmentId);
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { formStyle, panelStyle } = useFilterFormLayout();
  const [currentMatch, setCurrentMatch] = useState<string>(match);

  useEffect(() => {
    setCurrentMatch((data?.parameters as any)?.match || match);
  }, [data, match]);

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
      style={formStyle}
    >
      <FormField name="name" label={t(labels.name)} rules={{ required: t(labels.required) }}>
        <TextField autoFocus={!segmentId} />
      </FormField>
      {showFilters && (
        <Tabs defaultValue="filters" className="gap-6" style={tabsStyle}>
          <TabsList>
            <TabsTrigger value="filters">
              <ListFilter />
              {t(labels.filters)}
            </TabsTrigger>
            <TabsTrigger value="sessionData">
              <User />
              {t(labels.sessionData)}
            </TabsTrigger>
          </TabsList>
          {/* Bound without a wrapper, so the field list and the filters scroll on their own. */}
          <TabsContent value="filters" style={panelStyle}>
            <FormController name="parameters.filters">
              {({ field }) => (
                <FieldFilters
                  websiteId={websiteId}
                  value={field.value}
                  onChange={field.onChange}
                  match={currentMatch}
                  onMatchChange={setCurrentMatch}
                />
              )}
            </FormController>
          </TabsContent>
          <TabsContent value="sessionData" style={panelStyle}>
            <FormController name="parameters.sessionPropertyFilters">
              {({ field }) => (
                <PropertyFilters
                  source="session"
                  websiteId={websiteId}
                  value={field.value ?? []}
                  onChange={field.onChange}
                />
              )}
            </FormController>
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
  const { formStyle, panelStyle } = useFilterFormLayout();
  const button = <Skeleton style={{ width: 80, height: 36 }} />;

  // The same sizes as the form, so nothing moves when it loads.
  return (
    <Column aria-busy="true" data-test="segment-edit-form-skeleton" gap="6" style={formStyle}>
      <Column gap="2">
        <Skeleton style={{ width: 72, height: 14 }} />
        <Skeleton style={{ width: '100%', height: 36 }} />
      </Column>
      {showFilters && (
        <Column gap="6" style={{ flex: 1, minHeight: 0 }}>
          <Skeleton style={{ width: 260, height: 36, borderRadius: 10 }} />
          <div style={panelStyle}>
            <FieldFiltersSkeleton />
          </div>
        </Column>
      )}
      <Row justifyContent="flex-end" gap="2">
        {button}
        {button}
      </Row>
    </Column>
  );
}
