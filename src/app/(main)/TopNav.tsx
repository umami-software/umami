'use client';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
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

  // Phones split trails below the section level into two rows: team + section, then the rest.
  const twoRows = isPhone && items.length >= 2;
  const firstRowItems = twoRows ? items.slice(0, 1) : items;
  const secondRowItems = twoRows ? items.slice(1) : [];
  const currentItem = items[items.length - 1];
  // Below md (same boundary as isPhone) every crumb may shrink and truncate.
  const getItemClassName = (entry: BreadcrumbEntry) =>
    entry.type === 'selector' ? 'shrink-0 max-md:shrink max-md:min-w-0' : 'min-w-0';

  const getSelectorButtonProps = (isCurrent: boolean) => ({
    variant: 'ghost' as const,
    size: 'sm' as const,
    className: [
      'gap-1.5 max-md:min-w-0 max-md:shrink max-w-[240px] hover:bg-input dark:hover:bg-input',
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
          className="inline-flex h-8 items-center rounded-[min(var(--radius-md),10px)] px-2.5 text-sm font-medium transition-all hover:bg-input dark:hover:bg-input hover:text-foreground max-md:min-w-0 max-w-[200px]"
        >
          <span className="truncate">{entry.label}</span>
        </BreadcrumbLink>
      );
    }

    if (entry.type === 'page') {
      return (
        <BreadcrumbPage className="inline-flex h-8 items-center px-2.5 text-sm font-medium max-md:min-w-0 max-w-[220px]">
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
          <BreadcrumbItem className="shrink-0 max-md:shrink max-md:min-w-0">
            <TeamsButton />
          </BreadcrumbItem>
          {firstRowItems.map(entry => (
            <Fragment key={entry.id}>
              <BreadcrumbSeparator className="shrink-0" />
              <BreadcrumbItem className={getItemClassName(entry)}>
                {renderEntry(entry, entry === currentItem)}
              </BreadcrumbItem>
            </Fragment>
          ))}
        </BreadcrumbList>
        {secondRowItems.length > 0 && (
          <BreadcrumbList className="flex-nowrap gap-0.5 min-w-0 mt-0.5">
            {secondRowItems.map((entry, index) => (
              <Fragment key={entry.id}>
                {index > 0 && <BreadcrumbSeparator className="shrink-0" />}
                <BreadcrumbItem className={getItemClassName(entry)}>
                  {renderEntry(entry, entry === currentItem)}
                </BreadcrumbItem>
              </Fragment>
            ))}
          </BreadcrumbList>
        )}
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
