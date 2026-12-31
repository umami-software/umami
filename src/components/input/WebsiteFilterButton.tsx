import { Checkbox, Field, FieldLabel, Row } from '@umami/react-zen';
import { useId, useState } from 'react';
import { useMessages, useNavigation, useShare } from '@/components/hooks';
import { ListFilter } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';
import { FilterEditForm } from '@/components/input/FilterEditForm';
import { type FilterSet, replaceFilters } from '@/lib/filter-set';
import { getSharePath } from '@/lib/share-sections';
import styles from './WebsiteFilterButton.module.css';

export function WebsiteFilterButton({
  websiteId,
  allowBounceFilter,
}: {
  websiteId?: string;
  allowBounceFilter?: boolean;
  position?: 'bottom' | 'top' | 'left' | 'right';
  alignment?: 'end' | 'center' | 'start';
}) {
  const { t, labels } = useMessages();
  const checkboxId = useId();
  const { updateParams, pathname, router, query } = useNavigation();
  const [excludeBounce, setExcludeBounce] = useState(!!query.excludeBounce);
  const share = useShare();
  const isOverview = share
    ? ['', 'overview'].includes(getSharePath(pathname))
    : /^\/teams\/[^/]+\/websites\/[^/]+$/.test(pathname);

  const handleChange = (next: FilterSet) => {
    router.push(updateParams(replaceFilters(query, pathname, { ...next, excludeBounce })));
  };

  return (
    <DialogButton
      onOpenChange={open => {
        if (open) setExcludeBounce(!!query.excludeBounce);
      }}
      icon={<ListFilter />}
      label={t(labels.filter)}
      variant="outline"
      dialogClassName={styles.dialog}
    >
      {({ close }) => {
        return (
          <>
            {(isOverview || allowBounceFilter) && (
              <Row position="absolute" top="22px" right="24px">
                <Field orientation="horizontal" style={{ marginTop: '3px' }}>
                  <Checkbox
                    id={checkboxId}
                    value={excludeBounce ? 'true' : ''}
                    onCheckedChange={setExcludeBounce}
                  />
                  <FieldLabel htmlFor={checkboxId}>{t(labels.excludeBounce)}</FieldLabel>
                </Field>
              </Row>
            )}
            <FilterEditForm websiteId={websiteId} onChange={handleChange} onClose={close} />
          </>
        );
      }}
    </DialogButton>
  );
}
