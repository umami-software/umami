import { describe, expect, test } from 'vitest';
import { BOARD_ENTITY_TYPES } from '@/lib/boards';
import {
  getComponentDefinition,
  getComponentDefinitions,
  getComponentGroups,
  getDefaultConfigValues,
  isBoardComponentSupported,
} from './boardComponentRegistry';

describe('EventProperties board component', () => {
  test('is registered with event, property and rows fields on a self-framed surface', () => {
    const definition = getComponentDefinition('EventProperties');

    expect(definition?.group).toBe('Events');
    expect(definition?.surface).toBe('none');
    expect(definition?.defaultProps).toEqual({ limit: 10 });
    expect(
      definition?.configFields?.map(({ name, type, required }) => [name, type, !!required]),
    ).toEqual([
      ['eventName', 'event', true],
      ['propertyName', 'eventProperty', true],
      ['limit', 'segmented', false],
    ]);
    expect(definition?.configFields?.[2].options?.map(({ value }) => value)).toEqual([
      '5',
      '10',
      '20',
    ]);
  });
});

describe('WeeklyTraffic board component', () => {
  test('is registered with WeeklyTrafficChart on a flush panel surface', () => {
    const definition = getComponentDefinition('WeeklyTraffic');

    expect(definition?.group).toBe('Traffic');
    expect(definition?.surface).toBe('panel-flush');
    expect(definition?.configFields).toBeUndefined();
  });
});

test('definitions are unique and the picker respects each entity restriction', () => {
  const definitions = getComponentDefinitions();
  const shared = ['WebsiteMetricsBar', 'WebsiteChart', 'MetricsTable', 'WorldMap', 'TextBlock'];
  for (const def of definitions) {
    expect(getComponentDefinition(def.type)).toBe(def);
    expect(isBoardComponentSupported(def, 'website', 'mixed')).toBe(true);
    expect(isBoardComponentSupported(def, 'website', 'website')).toBe(
      !['Goal', 'Funnel'].includes(def.type),
    );
    for (const entity of [BOARD_ENTITY_TYPES.link, BOARD_ENTITY_TYPES.pixel]) {
      expect(isBoardComponentSupported(def, entity, 'mixed'), def.type).toBe(
        shared.includes(def.type),
      );
    }
  }
  expect(getComponentDefinition('Unknown')).toBeUndefined();
});

test('keeps an incompatible saved selection visible but unavailable to add', () => {
  const groups = getComponentGroups('pixel', 'pixel', ' events ', 'EventsChart');
  expect(groups.flatMap(g => g.definitions.map(def => def.type))).toEqual(['EventsChart']);
  expect(isBoardComponentSupported(groups[0].definitions[0], 'pixel', 'pixel')).toBe(false);
  expect(getComponentGroups('pixel', 'pixel', 'events')).toEqual([]);
});

test('metrics table defaults follow the entity and preserve saved values', () => {
  const def = getComponentDefinition('MetricsTable');
  expect(getDefaultConfigValues(def, undefined, 'website').type).toBe('path');
  expect(getDefaultConfigValues(def, undefined, 'link').type).toBe('referrer');
  expect(
    getDefaultConfigValues(def, { type: def.type, props: { type: 'country' } }, 'pixel').type,
  ).toBe('country');
});

test('metrics table limits pixel and link boards to overview-page metric types', () => {
  const definition = getComponentDefinition('MetricsTable');
  const options = definition?.configFields?.find(
    field => field.name === 'type',
  )?.optionsByEntityType;

  expect(options?.pixel?.map(option => option.value)).toEqual([
    'referrer',
    'channel',
    'country',
    'region',
    'city',
    'browser',
    'os',
    'device',
  ]);
  expect(options?.link?.map(option => option.value)).toEqual([
    'referrer',
    'channel',
    'country',
    'region',
    'city',
    'browser',
    'os',
    'device',
  ]);
});
