import {
  Button,
  DataColumn,
  DataTable,
  type DataTableProps,
  Icon,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Row,
  Text,
} from '@umami/react-zen';
import { Avatar } from '@/components/common/Avatar';
import { DateDistance } from '@/components/common/DateDistance';
import { IconLabel } from '@/components/common/IconLabel';
import Link from '@/components/common/Link';
import { TypeIcon } from '@/components/common/TypeIcon';
import { useFormat, useMessages, useNavigation } from '@/components/hooks';
import { Eye, FileText } from '@/components/icons';
import { EventData } from '@/components/metrics/EventData';
import { Lightning } from '@/components/svg';

export function EventsTable(props: DataTableProps) {
  const { t, labels } = useMessages();
  const { updateParams } = useNavigation();
  const { formatValue } = useFormat();

  const renderLink = (label: string, hostname: string) => {
    return (
      <a
        href={`//${hostname}${label}`}
        style={{ fontWeight: 'bold' }}
        target="_blank"
        rel="noreferrer noopener"
      >
        {label}
      </a>
    );
  };

  return (
    <DataTable {...props} className="min-w-[960px]">
      <DataColumn id="event" label={t(labels.event)} width="2fr">
        {(row: any) => {
          return (
            <Row
              alignItems="center"
              gap="2"
              wrap={props.displayMode === 'cards' ? 'wrap' : 'nowrap'}
              style={{ minWidth: 0 }}
            >
              <Row style={{ flexShrink: 0 }}>
                <IconLabel
                  icon={row.eventName ? <Lightning /> : <Eye />}
                  label={t(row.eventName ? labels.triggeredEvent : labels.viewedPage)}
                  labelProps={{ wrap: 'nowrap' }}
                />
              </Row>
              <Row alignItems="center" gap wrap="nowrap" style={{ minWidth: 0 }}>
                <Text
                  weight="bold"
                  style={{ maxWidth: '300px' }}
                  title={row.eventName || row.urlPath}
                  truncate
                >
                  {row.eventName || renderLink(row.urlPath, row.hostname)}
                </Text>
                {row.hasData > 0 && <PropertiesButton websiteId={row.websiteId} eventId={row.id} />}
              </Row>
            </Row>
          );
        }}
      </DataColumn>
      <DataColumn id="session" label={t(labels.session)} width="80px">
        {(row: any) => {
          return (
            <Link href={updateParams({ session: row.sessionId })}>
              <Avatar seed={row.sessionId} size={32} />
            </Link>
          );
        }}
      </DataColumn>
      <DataColumn id="location" label={t(labels.location)}>
        {(row: any) => (
          <TypeIcon type="country" value={row.country}>
            {row.city ? `${row.city}, ` : ''} {formatValue(row.country, 'country')}
          </TypeIcon>
        )}
      </DataColumn>
      <DataColumn id="browser" label={t(labels.browser)} width="140px">
        {(row: any) => (
          <TypeIcon type="browser" value={row.browser}>
            {formatValue(row.browser, 'browser')}
          </TypeIcon>
        )}
      </DataColumn>
      <DataColumn id="device" label={t(labels.device)} width="140px">
        {(row: any) => (
          <TypeIcon type="device" value={row.device}>
            {formatValue(row.device, 'device')}
          </TypeIcon>
        )}
      </DataColumn>
      <DataColumn id="created" width="140px" label={t(labels.created)}>
        {(row: any) => <DateDistance date={new Date(row.createdAt)} />}
      </DataColumn>
    </DataTable>
  );
}

const PropertiesButton = props => {
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="ghost" />}>
        <Row alignItems="center" gap>
          <Icon>
            <FileText />
          </Icon>
        </Row>
      </PopoverTrigger>
      <PopoverContent side="right" sideOffset={8}>
        <EventData {...props} />
      </PopoverContent>
    </Popover>
  );
};
