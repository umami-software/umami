import { Column, FormButtons, LoadingButton, Text, useToast } from '@umami/react-zen';
import { useState } from 'react';
import { useDateRangeQuery, useMessages, useTimezone } from '@/components/hooks';
import { DateFilter } from '@/components/input/DateFilter';
import { getApiUrl } from '@/lib/api-url';
import { getClientAuthToken } from '@/lib/client';
import { getDateRangeValue, parseDateRange } from '@/lib/date';
import { useApp } from '@/store/app';

export function WebsiteExportForm({
  websiteId,
  onClose,
}: {
  websiteId: string;
  onClose: () => void;
}) {
  const { t, labels, messages } = useMessages();
  const { toast } = useToast();
  const [dateRange, setDateRange] = useState('24hour');
  const [isLoading, setIsLoading] = useState(false);
  const { localToUtc } = useTimezone();
  const websiteDateRange = useDateRangeQuery(websiteId);
  const hasData = !!(websiteDateRange?.startDate && websiteDateRange?.endDate);
  const shareId = useApp(state => state.share?.shareId);
  const shareToken = useApp(state => state.shareToken?.token);

  const handleDateChange = (value: string) => {
    if (value === 'all' && hasData) {
      setDateRange(
        `${getDateRangeValue(websiteDateRange.startDate, websiteDateRange.endDate)}:all`,
      );
    } else {
      setDateRange(value);
    }
  };

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const parsed = parseDateRange(dateRange);
      if (parsed) {
        const startAt = +localToUtc(parsed.startDate);
        const endAt = +localToUtc(parsed.endDate);

        const suggestedName = `umami_export_${websiteId}.zip`;
        let fileHandle: FileSystemFileHandle | null = null;

        if ('showSaveFilePicker' in window) {
          try {
            fileHandle = await (window as any).showSaveFilePicker({
              suggestedName,
              types: [{ description: 'ZIP archive', accept: { 'application/zip': ['.zip'] } }],
            });
          } catch (err: any) {
            if (err?.name === 'AbortError') {
              return;
            }
            throw err;
          }
        }

        const url = getApiUrl(`/websites/${websiteId}/export?startAt=${startAt}&endAt=${endAt}`);
        const token = getClientAuthToken();
        const headers: Record<string, string> = {};
        if (token) headers.authorization = `Bearer ${token}`;
        if (shareId && shareToken) {
          headers['x-umami-share-token'] = shareToken;
          headers['x-umami-share-context'] = '1';
        }

        const tokenRes = await fetch(
          getApiUrl(`/websites/${websiteId}/export/token?startAt=${startAt}&endAt=${endAt}`),
          { method: 'POST', headers },
        );

        if (!tokenRes.ok) {
          const text = await tokenRes.text();
          let msg = 'Export failed';
          try {
            msg = JSON.parse(text).error?.message || msg;
          } catch {
            /* ignore */
          }
          throw new Error(msg);
        }

        const { downloadToken } = await tokenRes.json();
        const exportUrl = `${url}&downloadToken=${encodeURIComponent(downloadToken)}`;

        if (fileHandle) {
          const exportRes = await fetch(exportUrl);

          if (!exportRes.ok || !exportRes.body) {
            const text = await exportRes.text().catch(() => '');
            let msg = 'Export failed';
            try {
              msg = JSON.parse(text).error?.message || msg;
            } catch {
              /* ignore */
            }
            throw new Error(msg);
          }

          const writable = await fileHandle.createWritable();
          try {
            await exportRes.body.pipeTo(writable);
          } catch (err) {
            await writable.abort().catch(() => {});
            throw err;
          }
        } else {
          // Fallback for browsers without the File System Access API (e.g. Firefox/Safari).
          const a = document.createElement('a');
          a.href = exportUrl;
          a.download = suggestedName;
          a.style.display = 'none';
          document.body.appendChild(a);
          a.click();
          a.remove();
        }

        onClose();
      }
    } catch (error: any) {
      toast(error?.message || t(messages.error));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleExport}>
      <Column gap="4" paddingBottom="4">
        <Text weight="bold">{t(labels.dateRange)}</Text>
        <DateFilter value={dateRange} onChange={handleDateChange} showAllTime={hasData} />
      </Column>
      <FormButtons>
        <LoadingButton type="submit" variant="default" loading={isLoading}>
          {t(labels.export)}
        </LoadingButton>
        <LoadingButton type="button" onClick={onClose} variant="ghost">
          {t(labels.cancel)}
        </LoadingButton>
      </FormButtons>
    </form>
  );
}
