import { FILTER_COLUMNS } from './constants';
import type { ShareParameters, ShareTheme } from './types';

const FILTER_QUERY_PARAMS = new Set(['cohort', 'excludeBounce', 'match', 'segment']);
const PROPERTY_FILTER_PARAM = /^(pf_|[es]pf\d+$)/;
const VISITOR_FILTER_PARAM = /^(distinctId\d*|spf\d+)$/;

export function allowShareFilter(parameters?: ShareParameters | null) {
  return parameters?.allowFilter !== false;
}

// distinctId values identify individual visitors, so a share only shows them when it exposes
// the Sessions section. The metrics, breakdown and values routes enforce the same rule.
export function allowShareDistinctId(parameters?: ShareParameters | null) {
  return parameters?.sessions === true;
}

// Filters on values that identify individual visitors. The counts they return reveal the values,
// so a share only accepts them when it exposes the Sessions section.
export function isVisitorFilterParam(key: string) {
  return VISITOR_FILTER_PARAM.test(key);
}

export function getShareTheme(parameters?: ShareParameters | null): ShareTheme | undefined {
  return parameters?.theme === 'light' || parameters?.theme === 'dark'
    ? parameters.theme
    : undefined;
}

export function excludeShareFilterParam(key: string) {
  const baseName = key.replace(/\d+$/, '');

  return (
    baseName in FILTER_COLUMNS || FILTER_QUERY_PARAMS.has(key) || PROPERTY_FILTER_PARAM.test(key)
  );
}
