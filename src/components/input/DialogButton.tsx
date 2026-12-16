import {
  Button,
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@umami/react-zen';
import { type ComponentProps, type CSSProperties, type ReactNode, useState } from 'react';
import { IconLabel } from '@/components/common/IconLabel';
import { ScrollableDialogContent } from '@/components/common/ScrollableDialogContent';
import { useMobile } from '@/components/hooks';
import styles from './DialogButton.module.css';

export interface DialogRenderProps {
  close: () => void;
}

export interface DialogButtonProps
  extends Omit<ComponentProps<typeof Button>, 'children' | 'title'> {
  icon?: ReactNode;
  label?: ReactNode;
  title?: ReactNode;
  tooltip?: ReactNode;
  width?: string;
  height?: string;
  minWidth?: string;
  minHeight?: string;
  dialogClassName?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode | ((props: DialogRenderProps) => ReactNode);
}

export function DialogButton({
  icon,
  label,
  title,
  tooltip,
  width,
  height,
  minWidth,
  minHeight,
  dialogClassName,
  open,
  onOpenChange,
  variant = 'outline',
  children,
  ...props
}: DialogButtonProps) {
  const { isMobile } = useMobile();
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : internalOpen;

  const setOpen = (value: boolean) => {
    if (!isControlled) {
      setInternalOpen(value);
    }
    onOpenChange?.(value);
  };

  const close = () => setOpen(false);

  const style: CSSProperties = {
    width: width ?? 'fit-content',
    height,
    minWidth,
    minHeight,
    maxWidth: 'calc(100% - 2rem)',
    maxHeight: 'min(80dvh, calc(100dvh - 40px))',
  };

  if (isMobile) {
    style.width = '100%';
    style.height = '100%';
    style.minWidth = undefined;
    style.minHeight = undefined;
    style.maxWidth = '100%';
    style.maxHeight = '100%';
    style.borderRadius = 0;
  }

  const dialogTitle = title === undefined ? label : title;

  const triggerButton = <Button {...props} variant={variant} />;
  const triggerContent = <IconLabel icon={icon} label={label} />;

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      {!isControlled &&
        (tooltip ? (
          <Tooltip>
            <DialogTrigger render={<TooltipTrigger delay={0} render={triggerButton} />}>
              {triggerContent}
            </DialogTrigger>
            <TooltipContent>{tooltip}</TooltipContent>
          </Tooltip>
        ) : (
          <DialogTrigger render={triggerButton}>{triggerContent}</DialogTrigger>
        ))}
      <ScrollableDialogContent
        showCloseButton={false}
        className={[styles.dialog, dialogClassName].filter(Boolean).join(' ')}
        style={style}
      >
        {dialogTitle && (
          <DialogHeader>
            <DialogTitle>{dialogTitle}</DialogTitle>
          </DialogHeader>
        )}
        {typeof children === 'function' ? children({ close }) : children}
      </ScrollableDialogContent>
    </Dialog>
  );
}
