import { adjustColors, NO_ADJUST } from '../colorAdjust';

const px = (...rgba: number[]) => new Uint8ClampedArray(rgba);

describe('adjustColors', () => {
  it('leaves pixels alone with no adjustment', () => {
    const d = px(200, 30, 40, 255);
    adjustColors(d, NO_ADJUST);
    expect(Array.from(d)).toEqual([200, 30, 40, 255]);
  });

  it('hue 120 turns red into green', () => {
    const d = px(255, 0, 0, 255);
    adjustColors(d, { ...NO_ADJUST, hue: 120 });
    expect(Array.from(d)).toEqual([0, 255, 0, 255]);
  });

  it('saturation -100 makes grey', () => {
    const d = px(255, 0, 0, 255);
    adjustColors(d, { ...NO_ADJUST, saturation: -100 });
    expect(d[0]).toBe(d[1]);
    expect(d[1]).toBe(d[2]);
  });

  it('lightness ±100 goes to white / black', () => {
    const w = px(120, 60, 30, 255);
    adjustColors(w, { ...NO_ADJUST, lightness: 100 });
    expect(Array.from(w)).toEqual([255, 255, 255, 255]);
    const b = px(120, 60, 30, 255);
    adjustColors(b, { ...NO_ADJUST, lightness: -100 });
    expect(Array.from(b)).toEqual([0, 0, 0, 255]);
  });

  it('darkness shades toward black and keeps alpha; transparent pixels untouched', () => {
    const d = px(200, 100, 50, 128, 255, 255, 255, 0);
    adjustColors(d, { ...NO_ADJUST, darkness: 50 });
    expect(Array.from(d)).toEqual([100, 50, 25, 128, 255, 255, 255, 0]);
  });
});
