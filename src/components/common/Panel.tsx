import {
  Button,
  Column,
  type ColumnProps,
  Heading,
  Icon,
  Row,
  Text,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@umami/react-zen';
import { type ReactNode, useState } from 'react';
import { useMessages } from '@/components/hooks';
import { Maximize, X } from '@/components/icons';

export interface PanelProps extends ColumnProps {
  title?: string;
  description?: string;
  allowFullscreen?: boolean;
  toolbar?: ReactNode;
}

const fullscreenStyles = {
  position: 'fixed',
  width: '100vw',
  height: '100vh',
  top: 0,
  left: 0,
  border: 'none',
  zIndex: 45,
} as any;

// Fullscreen always gets the default padding, even when a caller turns padding off.
const fullscreenProps: Partial<ColumnProps> = {
  paddingY: '6',
  paddingX: { base: '3', md: '6' },
};

export function Panel({
  title,
  description,
  allowFullscreen,
  toolbar,
  style,
  children,
  height,
  width,
  ...props
}: PanelProps) {
  const { t, labels } = useMessages();
  const [isFullscreen, setIsFullscreen] = useState(false);

  const handleFullscreen = () => {
    setIsFullscreen(!isFullscreen);
  };

  return (
    <Column
      paddingY="6"
      paddingX={{ base: '3', md: '6' }}
      border
      borderRadius
      backgroundColor="card"
      position="relative"
      gap
      {...props}
      {...(isFullscreen && fullscreenProps)}
      style={{ ...style, ...(isFullscreen ? fullscreenStyles : { height, width }) }}
    >
      {title && <Heading>{title}</Heading>}
      {description && <Text color="muted">{description}</Text>}
      {(allowFullscreen || toolbar) && (
        <Row justifyContent="flex-end" alignItems="center" gap>
          {toolbar}
          {allowFullscreen &&
            (isFullscreen ? (
              <Button size="sm" variant="ghost" onClick={handleFullscreen}>
                <Icon>
                  <X />
                </Icon>
              </Button>
            ) : (
              <Tooltip>
                <TooltipTrigger
                  delay={0}
                  render={<Button size="sm" variant="ghost" onClick={handleFullscreen} />}
                >
                  <Icon>
                    <Maximize />
                  </Icon>
                </TooltipTrigger>
                <TooltipContent>{t(labels.maximize)}</TooltipContent>
              </Tooltip>
            ))}
        </Row>
      )}
      {children}
    </Column>
  );
}
