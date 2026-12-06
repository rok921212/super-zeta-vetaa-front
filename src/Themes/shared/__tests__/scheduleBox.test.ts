import { fitGrid, fitScale } from '../scheduleBox';

describe('schedule box fitting', () => {
  test('uniform scale fits both sides, up or down', () => {
    expect(fitScale(1000, 500, { w: 500, h: 500 })).toBe(0.5);
    expect(fitScale(100, 50, { w: 400, h: 400 })).toBe(4);
  });

  test('vertical list in a tall narrow box stays one column', () => {
    const f = fitGrid(4, 600, 210, 20, { w: 600, h: 1000 }, 'vertical');
    expect([f.cols, f.rows]).toEqual([1, 4]);
  });

  test('vertical list in a wide short box wraps into columns', () => {
    const f = fitGrid(6, 600, 210, 20, { w: 1800, h: 450 }, 'vertical');
    expect([f.cols, f.rows]).toEqual([3, 2]);
    expect(f.width * f.scale).toBeLessThanOrEqual(1800 + 1e-6);
    expect(f.height * f.scale).toBeLessThanOrEqual(450 + 1e-6);
  });

  test('horizontal row in a tall box wraps onto rows', () => {
    const f = fitGrid(6, 528, 284, 24, { w: 1100, h: 900 }, 'horizontal');
    expect(f.cols).toBe(2);
    expect(f.rows).toBe(3);
  });
});
