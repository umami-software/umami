import { describe, expect, test } from 'vitest';
import { getComponentDefinition } from './boardComponentRegistry';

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
