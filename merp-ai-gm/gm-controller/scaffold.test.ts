import { describe, expect, it } from 'vitest';
import { GM_CONTROLLER_MODULE } from './index';

describe('gm-controller scaffold', () => {
  it('module loads', () => {
    expect(GM_CONTROLLER_MODULE).toBe('merp-gm-controller');
  });
});
