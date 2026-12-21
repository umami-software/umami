import { create } from 'zustand';
import { DASHBOARD_CONFIG, DEFAULT_WEBSITE_LIMIT } from '@/lib/constants';
import { getUserConfig, onUserConfigChange, setUserConfig } from '@/store/user-config';

export const initialState = {
  showCharts: true,
  limit: DEFAULT_WEBSITE_LIMIT,
  websiteOrder: [],
  websiteActive: [],
  editing: false,
  isEdited: false,
};

const store = create(() => ({ ...initialState, ...getUserConfig(DASHBOARD_CONFIG) }));

export function saveDashboard(settings) {
  store.setState(settings);

  setUserConfig(DASHBOARD_CONFIG, store.getState());
}

onUserConfigChange(DASHBOARD_CONFIG, value => store.setState({ ...initialState, ...value }));

export const useDashboard = store;
