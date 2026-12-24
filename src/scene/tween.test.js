import { advance, clipPlane, plan } from './tween';

const lo = [-1, -1, -1];
const hi = [1, 1, 1];

test('clipPlane returns the cut polygon on the plane and inside the box', () => {
  expect(clipPlane([0, 1, 0], 0.5, lo, hi)).toHaveLength(4);
  expect(clipPlane([1, 1, 1], 0, lo, hi)).toHaveLength(6);
  expect(clipPlane([0, 1, 0], 2, lo, hi)).toHaveLength(0);
  clipPlane([0.4, 1, -0.3], 0.2, lo, hi).forEach((p) => {
    expect(0.4 * p[0] + p[1] - 0.3 * p[2]).toBeCloseTo(0.2, 9);
    p.forEach((v) => expect(Math.abs(v)).toBeLessThanOrEqual(1 + 1e-9));
  });
});

test('plan animates from what is on screen and removes leftovers', () => {
  let list = plan('points', [], [{ p: [0, 0, 0], color: '#ffffff' }, { p: [1, 0, 0], color: '#ffffff' }]);
  expect(list[0].v[6]).toBe(0);
  advance(list, 1);
  list = plan('points', list, [{ p: [0, 1, 0], color: '#ffffff' }]);
  advance(list, 0.5);
  expect(list[0].v[1]).toBeCloseTo(0.5);
  expect(list[1]).toMatchObject({ gone: true });
  expect(list[1].v[6]).toBeCloseTo(0.5);
});
