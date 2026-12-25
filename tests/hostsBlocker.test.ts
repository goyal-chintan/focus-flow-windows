import { describe, expect, it } from 'vitest';
import {
  applyFocusFlowHostsBlock,
  BLOCK_END_MARKER,
  BLOCK_START_MARKER,
  buildHostsBlockEntries,
  stripFocusFlowHostsBlock,
} from '../src/main/services/platform/hostsBlocker';

describe('hostsBlocker', () => {
  it('builds unique domain + www entries', () => {
    const entries = buildHostsBlockEntries(['https://www.YouTube.com', 'reddit.com']);
    expect(entries).toContain('127.0.0.1 youtube.com');
    expect(entries).toContain('127.0.0.1 www.youtube.com');
    expect(entries).toContain('127.0.0.1 reddit.com');
    expect(entries).toContain('127.0.0.1 www.reddit.com');
  });

  it('applies and cleanly strips FocusFlow marker block without harming existing entries', () => {
    const original = '127.0.0.1 localhost\n::1 localhost\n';
    const blocked = applyFocusFlowHostsBlock(original, ['x.com']);
    expect(blocked).toContain('127.0.0.1 localhost');
    expect(blocked).toContain(BLOCK_START_MARKER);
    expect(blocked).toContain('127.0.0.1 x.com');
    expect(blocked).toContain(BLOCK_END_MARKER);

    const restored = stripFocusFlowHostsBlock(blocked);
    expect(restored).toContain('127.0.0.1 localhost');
    expect(restored).not.toContain(BLOCK_START_MARKER);
    expect(restored).not.toContain('x.com');
  });
});
