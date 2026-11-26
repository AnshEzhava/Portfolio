import { Move, offscreen, plan } from './cursors';

describe('cursor plan', () => {
  const vw = 1000;
  const vh = 800;
  const r = (x: number, w = 200) => ({ x, y: 100, w, h: 100 });
  const el = {} as Element;
  const frame: Move = { el, from: r(0, 0), to: r(0) };
  const text: Move = {
    el,
    from: r(20, 50),
    to: r(20, 50),
    after: frame,
    chars: [{ el, at: { x: 30, y: 180 } }, { el, at: { x: 40, y: 180 } }],
  };
  // 3 cursors: the text goes to an idle one, which has to wait for its frame.
  const moves: Move[] = [frame, text, { el, from: r(1200), to: r(600) }, { el, from: r(400), to: r(50, 300) }];
  const bots = plan(moves, 3, vw, vh);
  const steps = bots.flatMap((b) => b.steps);
  const outside = (p: { x: number; y: number }) => p.x < 0 || p.x > vw || p.y < 0 || p.y > vh;

  it('schedules every move exactly once, never before what it waits on', () => {
    expect(steps.length).toBe(moves.length);
    expect(moves.every((m) => steps.some((s) => s.move === m))).toBeTrue();
    const of = (m: Move) => steps.find((s) => s.move === m)!;
    expect(of(text).grab).toBeGreaterThanOrEqual(of(frame).end);
    expect(bots.find((b) => b.steps.includes(of(text)))).not.toBe(bots.find((b) => b.steps.includes(of(frame))));
  });

  it('never overlaps steps on one cursor', () => {
    for (const b of bots) {
      b.steps.forEach((s, k) => {
        expect(s.start).toBeLessThan(s.grab);
        expect(s.grab).toBeLessThanOrEqual(s.lift);
        expect(s.lift).toBeLessThan(s.end);
        if (k) expect(s.start).toBeGreaterThanOrEqual(b.steps[k - 1].end);
      });
      expect(b.leave).toBeGreaterThanOrEqual(b.steps[b.steps.length - 1].end);
    }
  });

  it('spawns and exits just outside the nearest edge', () => {
    expect(offscreen({ x: 10, y: 400 }, vw, vh).x).toBeLessThan(0);
    expect(offscreen({ x: 990, y: 400 }, vw, vh).x).toBeGreaterThan(vw);
    expect(offscreen({ x: 500, y: 5 }, vw, vh).y).toBeLessThan(0);
    expect(offscreen({ x: 500, y: 790 }, vw, vh).y).toBeGreaterThan(vh);
    for (const b of bots) {
      expect(outside(b.spawn)).toBeTrue();
      expect(outside(b.exit)).toBeTrue();
    }
  });
});
