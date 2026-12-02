import { describe, expect, it } from 'vitest';
import { chooseGraphicsCanvas, isSafari } from './poseDetector';

const UA = {
  safariMac12:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15',
  chromeMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  edgeWin:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  firefoxMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0',
};

describe('isSafari', () => {
  it('tells Safari from browsers that also say "Safari"', () => {
    expect(isSafari(UA.safariMac12)).toBe(true);
    expect(isSafari(UA.chromeMac)).toBe(false);
    expect(isSafari(UA.edgeWin)).toBe(false);
    expect(isSafari(UA.firefoxMac)).toBe(false);
  });
});

describe('chooseGraphicsCanvas', () => {
  it('uses a page canvas on Safari, where OffscreenCanvas WebGL failed on macOS 12', () => {
    expect(chooseGraphicsCanvas(UA.safariMac12, true)).toBe('page');
  });

  it('uses a page canvas anywhere OffscreenCanvas cannot get WebGL2', () => {
    expect(chooseGraphicsCanvas(UA.firefoxMac, false)).toBe('page');
  });

  it('leaves Chrome and Edge on MediaPipe’s default', () => {
    expect(chooseGraphicsCanvas(UA.chromeMac, true)).toBe('offscreen');
    expect(chooseGraphicsCanvas(UA.edgeWin, true)).toBe('offscreen');
  });
});
