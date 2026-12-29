'use client';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  cn,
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
import styles from './TopNav.module.css';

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
    entry.type === 'selector' ? styles.selectorItem : styles.item;

  const getSelectorButtonProps = (isCurrent: boolean) => ({
    variant: 'ghost' as const,
    size: 'sm' as const,
    className: cn(styles.selector, isCurrent && styles.current),
  });

  const renderEntry = (entry: BreadcrumbEntry, isCurrent: boolean) => {
    if (entry.type === 'link') {
      return (
        <BreadcrumbLink render={<Link href={entry.href} />} className={styles.link}>
          <span className={styles.label}>{entry.label}</span>
        </BreadcrumbLink>
      );
    }

    if (entry.type === 'page') {
      return (
        <BreadcrumbPage className={styles.page}>
          <span className={styles.label}>{entry.label}</span>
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
      style={{ backgroundColor: 'var(--surface-canvas)' }}
    >
      <Breadcrumb className={styles.breadcrumb}>
        <BreadcrumbList className={styles.list}>
          <BreadcrumbItem className={styles.selectorItem}>
            <TeamsButton />
          </BreadcrumbItem>
          {firstRowItems.map(entry => (
            <Fragment key={entry.id}>
              <BreadcrumbSeparator className={styles.separator} />
              <BreadcrumbItem className={getItemClassName(entry)}>
                {renderEntry(entry, entry === currentItem)}
              </BreadcrumbItem>
            </Fragment>
          ))}
        </BreadcrumbList>
        {secondRowItems.length > 0 && (
          <BreadcrumbList className={styles.secondRow}>
            {secondRowItems.map((entry, index) => (
              <Fragment key={entry.id}>
                {index > 0 && <BreadcrumbSeparator className={styles.separator} />}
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
          background: 'linear-gradient(to bottom, var(--surface-canvas), transparent)',
          pointerEvents: 'none',
        }}
      />
    </Row>
  );
}
