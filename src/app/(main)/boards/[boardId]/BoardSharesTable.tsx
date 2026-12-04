import type { DataTableProps } from '@umami/react-zen';
import { SimpleSharesTable } from '@/components/share/SimpleSharesTable';

export function BoardSharesTable(props: DataTableProps & { teamId?: string | null }) {
  return <SimpleSharesTable {...props} />;
}
