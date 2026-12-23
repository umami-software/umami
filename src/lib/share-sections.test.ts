import { describe, expect, test } from 'vitest';
import { ENTITY_TYPE } from './constants';
import {
  allowShareSection,
  getShareGroups,
  getSharePath,
  getWebsiteGroups,
  resolveSharePage,
  SHARE_SECTION_IDS,
  shareSectionUrl,
} from './share-sections';

describe('website share sections', () => {
  test.each(SHARE_SECTION_IDS)('%s alone grants its own page and children', id => {
    const parameters = { [id]: true };
    const items = getShareGroups(parameters).flatMap(group => group.items);
    expect(items.map(item => item.id)).toEqual([id]);
    expect(resolveSharePage(id, parameters)).toEqual({ page: id });
    expect(resolveSharePage('', parameters)).toEqual(
      id === 'overview' ? { page: id } : { redirect: `/${id}` },
    );
    for (const section of SHARE_SECTION_IDS) {
      expect(allowShareSection({ parameters }, section)).toBe(section === id);
    }
    const item = items[0];
    if ('children' in item) {
      for (const { path } of item.children) {
        expect(resolveSharePage(path, parameters)).toEqual({ page: path });
        expect(resolveSharePage(path, { overview: true })).toEqual({ redirect: '' });
      }
    }
  });

  test('private pages never become share sections, even if a flag is set', () => {
    const ids = (cloud: boolean) => getWebsiteGroups(cloud).flatMap(g => g.items.map(i => i.id));
    expect(ids(true)).toEqual(expect.arrayContaining(['google-ads', 'search-console']));
    expect(ids(false)).not.toContain('google-ads');
    expect(ids(false)).not.toContain('search-console');
    for (const id of ids(true).filter(id => !SHARE_SECTION_IDS.some(key => key === id))) {
      expect(resolveSharePage(id, { [id]: true, overview: true })).toEqual({ redirect: '' });
    }
  });

  test('uses display order for unknown or disabled paths, including metrics', () => {
    const parameters = { realtime: true, goals: true, sessions: true };
    for (const path of [
      '',
      'overview',
      'metrics',
      'events/activity',
      'sessions/missing',
      'constructor',
    ]) {
      expect(resolveSharePage(path, parameters)).toEqual({ redirect: '/sessions' });
    }
    expect(resolveSharePage('metrics', { overview: true })).toEqual({ page: 'metrics' });
  });

  test('no enabled section yields no page or redirect loop', () => {
    expect(resolveSharePage('', { overview: false, events: false })).toBeNull();
    expect(resolveSharePage('metrics', { retired: true })).toBeNull();
    expect(allowShareSection({ parameters: { retired: true } }, 'sessions')).toBe(false);
  });

  test('legacy tokens keep their access and overview-only navigation', () => {
    for (const parameters of [undefined, null, {}, { allowFilter: false }]) {
      expect(resolveSharePage('', parameters)).toEqual({ page: 'overview' });
      expect(resolveSharePage('metrics', parameters)).toEqual({ page: 'metrics' });
      expect(resolveSharePage('sessions', parameters)).toEqual({ redirect: '' });
      expect(allowShareSection({ parameters }, 'sessions')).toBe(true);
      expect(allowShareSection({ shareType: ENTITY_TYPE.board, parameters }, 'sessions')).toBe(
        false,
      );
    }
  });

  test('handles optional domains, aliases and trailing slashes', () => {
    expect(getSharePath('/share/slug/example.org/events/activity/')).toBe('events/activity');
    expect(getSharePath('/share/slug/example.org/overview')).toBe('overview');
    expect(getSharePath('/share/slug/metrics/')).toBe('metrics');
  });

  test('navigation keeps date and allowed filters, clearing page-local state', () => {
    const query = {
      date: '7day',
      page: '2',
      search: 'old',
      view: 'title',
      unit: 'day',
      theme: 'light',
      compare: 'prev',
      excludeBounce: '1',
      minDuration: '30',
      event: 'signup',
      country1: 'eq.US',
      segment: 'segment',
      epf0: '1.eq.plan.pro',
      spf1: '1.eq.plan.pro',
    };
    expect(shareSectionUrl({ slug: 'slug' }, '/events', query)).toBe(
      '/share/slug/events?date=7day&country1=eq.US&segment=segment&epf0=1.eq.plan.pro&spf1=1.eq.plan.pro',
    );
    expect(
      shareSectionUrl({ slug: 'slug', parameters: { allowFilter: false } }, '/events', query),
    ).toBe('/share/slug/events?date=7day');
  });
});
