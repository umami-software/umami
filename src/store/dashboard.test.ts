import { beforeEach, describe, expect, test } from 'vitest';
import { DASHBOARD_CONFIG } from '@/lib/constants';
import { initialState, saveDashboard, useDashboard } from './dashboard';
import { getUserConfig } from './user-config';

beforeEach(() => {
  useDashboard.setState({ ...initialState }, true);
});

describe('saveDashboard', () => {
  test('merges the provided settings into state', () => {
    saveDashboard({ editing: true });

    const state = useDashboard.getState() as any;
    expect(state.editing).toBe(true);
    expect(state.showCharts).toBe(initialState.showCharts);
  });

  test('updates multiple fields at once', () => {
    saveDashboard({ limit: 20, isEdited: true, websiteOrder: ['a', 'b'] });

    const state = useDashboard.getState() as any;
    expect(state.limit).toBe(20);
    expect(state.isEdited).toBe(true);
    expect(state.websiteOrder).toEqual(['a', 'b']);
  });

  // The dashboard layout is a user setting, so it must reach the user config to follow the user
  // to other browsers.
  test('saves the resulting state to the user config', () => {
    saveDashboard({ editing: true });

    expect(getUserConfig(DASHBOARD_CONFIG).editing).toBe(true);
  });
});
