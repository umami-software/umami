'use client';
import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Row,
} from '@umami/react-zen';
import { Fragment } from 'react';
import Link from '@/components/common/Link';
import { type BreadcrumbEntry, useBreadcrumbs, useMobile, useNavigation } from '@/components/hooks';
import { BoardSelect } from '@/components/input/BoardSelect';
import { LinkSelect } from '@/components/input/LinkSelect';
import { PixelSelect } from '@/components/input/PixelSelect';
import { TeamsButton } from '@/components/input/TeamsButton';
import { WebsiteSelect } from '@/components/input/WebsiteSelect';

export function TopNav() {
  const { router, renderUrl } = useNavigation();
  const { items, workspaceTeamId } = useBreadcrumbs();
  const { isPhone } = useMobile();

  const navigateToEntity = (basePath: string, value: string | number | null) => {
    if (value === null || value === undefined || value === '') {
      return;
    }

    router.push(renderUrl(`${basePath}/${value}`, false));
  };

  const handleWebsiteChange = (value: string | number | null) => {
    navigateToEntity('/websites', value);
  };

  const handleLinkChange = (value: string | number | null) => {
    navigateToEntity('/links', value);
  };

  const handlePixelChange = (value: string | number | null) => {
    navigateToEntity('/pixels', value);
  };

  const handleBoardChange = (value: string | number | null) => {
    navigateToEntity('/boards', value);
  };

  const shouldCollapse = isPhone && items.length >= 3;
  const collapsedItems = shouldCollapse
    ? items.slice(0, items.length - 2).filter(item => item.type === 'link')
    : [];
  const visibleItems = shouldCollapse ? items.slice(items.length - 2) : items;

  const getSelectorButtonProps = (isCurrent: boolean) => ({
    variant: 'ghost' as const,
    size: 'sm' as const,
    className: [
      'gap-1.5 max-w-[160px] sm:max-w-[240px] hover:bg-input dark:hover:bg-input',
      isCurrent ? 'text-foreground' : '',
    ]
      .filter(Boolean)
      .join(' '),
  });

  const renderEntry = (entry: BreadcrumbEntry, isCurrent: boolean) => {
    if (entry.type === 'link') {
      return (
        <BreadcrumbLink
          render={<Link href={entry.href} />}
          className="inline-flex h-8 items-center rounded-[min(var(--radius-md),10px)] px-2.5 text-sm font-medium transition-all hover:bg-input dark:hover:bg-input hover:text-foreground max-w-[140px] sm:max-w-[200px]"
        >
          <span className="truncate">{entry.label}</span>
        </BreadcrumbLink>
      );
    }

    if (entry.type === 'page') {
      return (
        <BreadcrumbPage className="inline-flex h-8 items-center px-2.5 text-sm font-medium max-w-[140px] sm:max-w-[220px]">
          <span className="truncate">{entry.label}</span>
        </BreadcrumbPage>
      );
    }

    const selectorButtonProps = getSelectorButtonProps(isCurrent);

    if (entry.entityType === 'website') {
      return (
        <WebsiteSelect
          websiteId={entry.entityId}
          teamId={workspaceTeamId}
          includeTeams={!workspaceTeamId}
          onChange={handleWebsiteChange}
          buttonProps={selectorButtonProps}
        />
      );
    }

    if (entry.entityType === 'link') {
      return (
        <LinkSelect
          linkId={entry.entityId}
          teamId={workspaceTeamId}
          onChange={handleLinkChange}
          buttonProps={selectorButtonProps}
        />
      );
    }

    if (entry.entityType === 'pixel') {
      return (
        <PixelSelect
          pixelId={entry.entityId}
          teamId={workspaceTeamId}
          onChange={handlePixelChange}
          buttonProps={selectorButtonProps}
        />
      );
    }

    return (
      <BoardSelect
        boardId={entry.entityId}
        teamId={workspaceTeamId}
        onChange={handleBoardChange}
        buttonProps={selectorButtonProps}
      />
    );
  };

  return (
    <Row
      position="sticky"
      top="0"
      alignItems="center"
      justifyContent="flex-start"
      paddingY="2"
      paddingX="3"
      paddingRight="5"
      width="100%"
      zIndex={30}
      style={{ backgroundColor: 'var(--page)' }}
    >
      <Breadcrumb className="min-w-0 max-w-full">
        <BreadcrumbList className="flex-nowrap gap-0.5 sm:gap-1 min-w-0">
          <BreadcrumbItem className="shrink-0">
            <TeamsButton />
          </BreadcrumbItem>
          {collapsedItems.length > 0 && (
            <>
              <BreadcrumbSeparator className="shrink-0" />
              <BreadcrumbItem className="shrink-0">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="sm"
                        className="px-1.5 hover:bg-input dark:hover:bg-input"
                        aria-label="More breadcrumbs"
                      />
                    }
                  >
                    <BreadcrumbEllipsis />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    {collapsedItems.map(item => (
                      <DropdownMenuItem key={item.id} render={<Link href={item.href} />}>
                        {item.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </BreadcrumbItem>
            </>
          )}
          {visibleItems.map((entry, index) => (
            <Fragment key={entry.id}>
              <BreadcrumbSeparator className="shrink-0" />
              <BreadcrumbItem className={entry.type === 'selector' ? 'shrink-0' : 'min-w-0'}>
                {renderEntry(entry, index === visibleItems.length - 1)}
              </BreadcrumbItem>
            </Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
      <div
        style={{
          position: 'absolute',
          bottom: -16,
          left: 0,
          right: 0,
          height: 16,
          background: 'linear-gradient(to bottom, var(--page), transparent)',
          pointerEvents: 'none',
        }}
      />
    </Row>
  );
}
