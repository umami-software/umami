import { Row, type RowProps } from '@umami/react-zen';
import { useMessages } from '@/components/hooks';

export interface EmptyProps extends RowProps {
  message?: string;
}

export function Empty({ message, ...props }: EmptyProps) {
  const { t, messages } = useMessages();

  return (
    <Row
      color="muted"
      alignItems="center"
      justifyContent="center"
      textAlign="center"
      width="100%"
      height="100%"
      minHeight="70px"
      flexGrow={1}
      {...props}
    >
      {message || t(messages.noDataAvailable)}
    </Row>
  );
}
