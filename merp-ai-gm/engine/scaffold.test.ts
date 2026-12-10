import { describe, expect, it } from 'vitest';
import { ENGINE_MODULE } from './index';

describe('engine scaffold', () => {
  it('module loads', () => {
    expect(ENGINE_MODULE).toBe('merp-engine');
  });
});
