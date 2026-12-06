import { describe, expect, it } from 'vitest';
import { parseConfigArgs } from './config-cli.ts';

describe('config command', () => {
  it('reads list, restore and clear', () => {
    expect(parseConfigArgs(['list'])).toEqual({ command: 'list' });
    expect(parseConfigArgs(['restore', 'POSTMARK_TOKEN'])).toEqual({ command: 'restore', key: 'POSTMARK_TOKEN' });
    expect(parseConfigArgs(['clear', 'SITE_URL'])).toEqual({ command: 'clear', key: 'SITE_URL' });
  });
  it('refuses unknown settings and commands', () => {
    expect(() => parseConfigArgs(['restore', 'DATABASE_URL'])).toThrow(/isn't a setting/);
    expect(() => parseConfigArgs(['set', 'SITE_URL'])).toThrow(/Usage/);
    expect(() => parseConfigArgs([])).toThrow(/Usage/);
  });
});
