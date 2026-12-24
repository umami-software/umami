import { create } from 'zustand';

interface SessionsStore {
  websiteId?: string;
  sessions: any[];
}

const store = create<SessionsStore>(() => ({
  sessions: [],
}));

export function setSessions(websiteId: string, sessions: any[]) {
  store.setState({ websiteId, sessions });
}

export function clearSessions(websiteId: string) {
  const state = store.getState();

  if (state.websiteId === websiteId) {
    store.setState({ websiteId: undefined, sessions: [] });
  }
}

export const useSessions = store;
