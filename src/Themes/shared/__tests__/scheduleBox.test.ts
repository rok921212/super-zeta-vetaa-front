import { fitGrid, fitScale, fillGrid } from '../scheduleBox';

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

describe('fillGrid (typed box = the real outer size)', () => {
  it('fills exactly W×H: cells + gaps add up to the box', () => {
    const f = fillGrid(3, 528, 284, 20, { w: 1800, h: 200 }, 'horizontal');
    expect(f.cols * f.cellW + (f.cols - 1) * 20).toBeCloseTo(1800);
    expect(f.rows * f.cellH + (f.rows - 1) * 20).toBeCloseTo(200);
    expect(f.width).toBe(1800);
    expect(f.height).toBe(200);
  });

  it('changes the card shape: a wide flat box gives wide flat cards (not a zoom)', () => {
    const f = fillGrid(2, 528, 284, 0, { w: 1600, h: 200 }, 'horizontal');
    expect(f.cellW / f.cellH).toBeGreaterThan(528 / 284 + 1);
    // card laid out at its own (stretched) size, scaled by k
    expect(f.innerW * f.k).toBeCloseTo(f.cellW);
    expect(f.innerH * f.k).toBeCloseTo(f.cellH);
  });

  it('wraps when that keeps the card shape closer', () => {
    const f = fillGrid(6, 300, 150, 0, { w: 900, h: 300 }, 'horizontal');
    expect(f.rows).toBe(2);
    expect(f.cols).toBe(3);
  });
});
