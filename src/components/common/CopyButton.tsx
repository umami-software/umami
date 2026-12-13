import { Button, Icon, Tooltip, TooltipContent, TooltipTrigger } from '@umami/react-zen';
import { type ComponentProps, useEffect, useRef, useState } from 'react';
import { Check, Copy } from '@/components/icons';

export function CopyButton({
  value,
  label = 'Copy',
  size,
  className,
}: {
  value: string;
  label?: string;
  size?: ComponentProps<typeof Button>['size'];
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    if (!navigator?.clipboard) {
      return;
    }

    await navigator.clipboard.writeText(value);
    setCopied(true);

    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current);
    }

    timeoutRef.current = window.setTimeout(() => {
      setCopied(false);
    }, 1500);
  };

  return (
    <Tooltip>
      <TooltipTrigger
        delay={0}
        render={
          <Button
            variant="ghost"
            size={size}
            className={className}
            onClick={handleCopy}
            aria-label={label}
          />
        }
      >
        <Icon size="sm">{copied ? <Check /> : <Copy />}</Icon>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
