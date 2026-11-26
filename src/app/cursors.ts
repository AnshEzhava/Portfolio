// Figma-style multiplayer cursors that "build" the page. Layout is always final;
// every animation just plays an element in from where it used to be (or from nothing).
// Load: frames get drawn or dragged in empty, then the crew types their text in.
// Resize: the old layout is held while the window is dragged, then the crew moves every
// frame that changed. Frames that changed size are rebuilt empty and their text retyped,
// so no text ever changes size on its own.
// Tab switch: one cursor marquee-selects the items and deletes them, the rest place the new ones.

export interface Pt { x: number; y: number }
export interface Rect extends Pt { w: number; h: number }
export interface Move {
  el: Element;
  from: Rect;
  to: Rect;
  chars?: { el: Element; at: Pt }[]; // type these in, the cursor riding the caret, instead of moving el
  after?: Move; // can't start before this one is done
}
export interface Step { move: Move; a: Pt; b: Pt; start: number; grab: number; lift: number; end: number }
export interface Cursors {
  speed(rate: number): void;
  replay(): void;
  swap(change: () => void): void;
  reflow(change: () => void): void;
  destroy(): void;
}

export const CREW = [
  { name: 'ansh', color: 'var(--blue)' },
  { name: 'developer', color: 'var(--green)' },
  { name: 'designer', color: 'var(--pink)' },
  { name: 'student', color: 'var(--orange)' },
];

const HOLD = 120; // pause after grabbing, before dragging
const CARRY = 550;
const TYPE = 40; // per letter
const TYPE_MAX = 400; // longer text speeds up to fit
const MARQUEE = 700; // dragging out a selection
const EXIT = 600;
const EASE = 'cubic-bezier(.65,0,.35,1)';
const GLIDE = 'cubic-bezier(.2,.7,.3,1)';
const ARROW =
  '<svg width="18" height="20" viewBox="0 0 18 20"><path d="M1 1v15.5l4.2-4 2.9 6.5 2.6-1.2-2.8-6.3H14z" fill="var(--c)" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/></svg>';
const SEL = '<i></i><i></i><i></i><i></i><b></b>';
const MENU = '<div>Copy<kbd>⌘C</kbd></div><div>Paste here<kbd>⌘V</kbd></div><div>Delete<kbd>⌫</kbd></div>';

const resized = (m: Move) => Math.abs(m.from.w - m.to.w) + Math.abs(m.from.h - m.to.h) > 1;
const travel = (p: Pt, q: Pt) => Math.min(700, 80 + Math.hypot(p.x - q.x, p.y - q.y) * 0.35);

// Where the cursor holds a move: text at the caret, a frame by its name tag, a resize by its corner.
function grip(m: Move, end: boolean): Pt {
  if (m.chars) return end ? m.chars[m.chars.length - 1].at : { x: m.from.x, y: m.chars[0].at.y };
  const r = end ? m.to : m.from;
  return resized(m) ? { x: r.x + r.w, y: r.y + r.h } : { x: r.x + 12, y: r.y - 8 };
}

// Just outside the nearest viewport edge, far enough that the name tag is hidden too.
export function offscreen(p: Pt, vw: number, vh: number): Pt {
  const m = 160;
  const d = [p.x, vw - p.x, p.y, vh - p.y];
  const edges = [{ x: -m, y: p.y }, { x: vw + m, y: p.y }, { x: p.x, y: -m }, { x: p.x, y: vh + m }];
  return edges[d.indexOf(Math.min(...d))];
}

// Hands each move to whichever cursor frees up first and times it. Pure, so it's testable.
export function plan(moves: Move[], crew: number, vw: number, vh: number) {
  const bots = Array.from({ length: crew }, () => ({
    t: 0,
    at: null as Pt | null,
    spawn: null as Pt | null,
    steps: [] as Step[],
  }));
  const ends = new Map<Move, number>();
  for (const move of moves) {
    const bot = bots.reduce((a, b) => (b.t < a.t ? b : a));
    const a = grip(move, false);
    const b = grip(move, true);
    const from = bot.at ?? (bot.spawn = offscreen(a, vw, vh));
    const t = travel(from, a);
    const grab = Math.max(bot.t + t, (move.after && ends.get(move.after)) || 0);
    const lift = move.chars ? grab : grab + HOLD;
    const end = lift + (move.chars ? Math.min(move.chars.length * TYPE, TYPE_MAX) : CARRY);
    bot.steps.push({ move, a, b, start: grab - t, grab, lift, end });
    ends.set(move, end);
    bot.at = b;
    bot.t = end + 30;
  }
  return bots.flatMap((bot, i) =>
    bot.at && bot.spawn
      ? [{ i, spawn: bot.spawn, exit: offscreen(bot.at, vw, vh), leave: bot.t, steps: bot.steps }]
      : [],
  );
}

const rect = (el: Element): Rect => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};
const visible = (r: Rect) => r.y < innerHeight && r.y + r.h > 0 && r.x < innerWidth && r.x + r.w > 0;
// Moves are planned in viewport coordinates; the cursor layer is in page coordinates, so add
// the scroll at planning time and everything on it scrolls with the page.
const at = (p: Pt) => `translate(${p.x + scrollX}px, ${p.y + scrollY}px)`;
const box = (r: Rect) => ({ transform: at(r), width: `${r.w}px`, height: `${r.h}px`, opacity: 1 });
// Where a new frame comes from: dragged in from the nearer side, or drawn out from its corner.
const entry = (el: Element, to: Rect): Rect =>
  el.matches('[data-build=drag]')
    ? { ...to, x: to.x + to.w / 2 < innerWidth / 2 ? -to.w - 80 : innerWidth + 80 }
    : { ...to, w: 0, h: 0 };
// Every element in a frame that holds text directly: the things a cursor types.
// Not flex/grid boxes: their letter spans would each become an item and break the layout.
const texts = (frame: Element) =>
  [frame, ...frame.querySelectorAll('*')].filter(
    (e) => !e.childElementCount && e.textContent!.trim() && !/flex|grid/.test(getComputedStyle(e).display),
  );

export function startCursors(canvas: HTMLElement, layer: HTMLElement): Cursors {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let anims: Animation[] = [];
  let undos: (() => void)[] = [];
  let pending: (() => void) | undefined; // a tab swap waiting on its delete click; stopping applies it now
  let rate = 1;
  let wait: ReturnType<typeof setTimeout> | undefined;
  let width = innerWidth;
  let settled = canvas.offsetWidth;

  const tiles = () => [...canvas.querySelectorAll('[data-build]')];
  // Everything runs on Web Animations, timers included, so playbackRate scales all of it.
  const track = (a: Animation) => {
    a.playbackRate = rate;
    anims.push(a);
    return a;
  };
  const animate = (el: Element, k: Keyframe[], delay: number, duration: number, fill: FillMode, easing = 'linear') =>
    track(el.animate(k, { delay, duration, fill, easing }));
  const go = (el: Element, a: Pt, b: Pt, delay: number, ms: number, easing = GLIDE) =>
    animate(el, [{ transform: at(a) }, { transform: at(b) }], delay, ms, 'forwards', easing);
  const later = (ms: number, fn: () => void) => (track(layer.animate([], ms)).onfinish = fn);
  const add = (cls: string, color: string, html: string) => {
    const el = layer.appendChild(document.createElement('div'));
    el.className = cls;
    el.style.setProperty('--c', color);
    el.innerHTML = html;
    return el;
  };
  const pointer = (name: string, color: string, p: Pt) => {
    const el = add('cursor', color, `${ARROW}<span>${name}</span>`);
    el.style.transform = at(p);
    return el;
  };
  const stop = () => {
    anims.forEach((a) => a.cancel());
    undos.forEach((u) => u());
    anims = [];
    undos = [];
    layer.replaceChildren();
    const p = pending;
    pending = undefined;
    p?.();
  };
  const skip = (e: Event) => anims.length && !(e.target as Element).closest?.('header') && stop();

  // Puts each letter in its own span for the cursor to type; undone (original nodes back) on stop.
  function typing(el: Element, after: Move): Move {
    const original = [...el.childNodes];
    el.replaceChildren(
      ...[...el.textContent!].map((ch) => {
        if (!ch.trim()) return ch;
        const s = document.createElement('span');
        s.textContent = ch;
        return s;
      }),
    );
    undos.push(() => el.replaceChildren(...original));
    const chars = [...el.children].map((c) => {
      const r = c.getBoundingClientRect();
      return { el: c, at: { x: r.right, y: r.bottom - r.height * 0.25 } };
    });
    const r = rect(el);
    return { el, from: r, to: r, chars, after };
  }

  // Frames first, then the on-screen text of every frame retype() picks.
  const build = (frames: Move[], retype: (f: Move) => boolean) => [
    ...frames,
    ...frames.flatMap((f) => (retype(f) ? texts(f.el).filter((el) => visible(rect(el))).map((el) => typing(el, f)) : [])),
  ];

  function play(moves: Move[], crew = CREW.slice(0, innerWidth < 768 ? 2 : 4)) {
    let done = 0;
    for (const bot of plan(moves, crew.length, innerWidth, innerHeight)) {
      const { name, color } = crew[bot.i];
      const sel = add('sel', color, SEL);
      const cursor = pointer(name, color, bot.spawn);
      const size = sel.lastElementChild!;
      let prev = bot.spawn;
      for (const { move, a, b, start, grab, lift, end } of bot.steps) {
        const { el, from, to, chars } = move;
        go(cursor, prev, a, start, grab - start);
        animate(sel, [box(from), { ...box(from), offset: (lift - grab) / (end - grab), easing: EASE }, box(to)], grab, end - grab, 'none');
        later(grab, () => (size.textContent = `${Math.round(to.w)} × ${Math.round(to.h)}`));
        if (chars) {
          const per = (end - lift) / chars.length;
          animate(cursor, [{ transform: at(a) }, ...chars.map((c) => ({ transform: at(c.at) }))], lift, end - lift, 'forwards');
          chars.forEach((c, k) => animate(c.el, [{ opacity: 0 }, { opacity: 1 }], lift + k * per, 1, 'backwards'));
        } else {
          go(cursor, a, b, lift, end - lift, EASE);
          if (resized(move)) {
            // A stand-in box changes size under the cursor; the real frame lands when it's done.
            const cs = getComputedStyle(el);
            const ghost = add('ghost', color, '');
            ghost.style.background = cs.backgroundColor;
            ghost.style.border = cs.border;
            animate(ghost, [box(from), { ...box(from), offset: lift / end, easing: EASE }, box(to)], 0, end, 'none');
            animate(el, [{ opacity: 0 }, { opacity: 0 }], 0, end, 'none');
          } else {
            const shift = `translate(${from.x - to.x}px, ${from.y - to.y}px)`;
            animate(el, [{ transform: shift }, { transform: 'none' }], lift, end - lift, 'backwards', EASE);
          }
        }
        prev = b;
      }
      go(cursor, prev, bot.exit, bot.leave, EXIT);
      done = Math.max(done, bot.leave + EXIT);
    }
    later(done, stop);
  }

  function intro() {
    stop();
    const frames = tiles().flatMap((el) => {
      const to = rect(el);
      return visible(to) ? [{ el, from: entry(el, to), to }] : [];
    });
    play(build(frames, () => true));
  }

  // Applies a layout change, then the crew moves every frame that changed and brings in new ones.
  function shuffle(change: () => void, crew?: typeof CREW) {
    const before = new Map(tiles().map((el) => [el, rect(el)]));
    change();
    const frames = tiles().flatMap((el) => {
      const to = rect(el);
      const from = before.get(el);
      if (!from) return visible(to) ? [{ el, from: entry(el, to), to }] : [];
      const delta = Math.abs(from.x - to.x) + Math.abs(from.y - to.y) + Math.abs(from.w - to.w) + Math.abs(from.h - to.h);
      return delta > 4 && (visible(from) || visible(to)) ? [{ el, from, to }] : [];
    });
    play(build(frames, (f) => resized(f) || !before.has(f.el)), crew);
  }

  // One cursor drags a selection over the items and deletes them; change() then swaps in the
  // new ones, which the rest of the crew places.
  function swap(change: () => void) {
    stop();
    const items = [...canvas.querySelectorAll('[data-item]')].map(rect).filter(visible);
    if (calm) return change();
    if (!items.length) return shuffle(change);
    pending = change;
    const { name, color } = CREW[0];
    const x = Math.min(...items.map((r) => r.x));
    const y = Math.min(...items.map((r) => r.y));
    const all = { x, y, w: Math.max(...items.map((r) => r.x + r.w)) - x, h: Math.max(...items.map((r) => r.y + r.h)) - y };
    // From a little above-left of the items (clear of their name tags) to just past their far corner.
    const a = { x: Math.max(4, x - 24), y: Math.max(4, y - 32) };
    const b = { x: Math.min(innerWidth - 4, x + all.w + 16), y: Math.min(innerHeight - 4, y + all.h + 16) };
    const spawn = offscreen(a, innerWidth, innerHeight);
    const cursor = pointer(name, color, spawn);
    const press = travel(spawn, a) + 80;
    const up = press + MARQUEE;
    const open = up + 300; // right-click menu
    const hover = open + 550;
    const click = hover + 350;

    go(cursor, spawn, a, 0, press - 80);
    go(cursor, a, b, press, MARQUEE, EASE);
    const marquee = add('marquee', color, '');
    animate(marquee, [box({ ...a, w: 0, h: 0 }), box({ ...a, w: b.x - a.x, h: b.y - a.y })], press, MARQUEE, 'none', EASE);

    const sel = add('sel', color, SEL);
    sel.lastElementChild!.textContent = `${Math.round(all.w)} × ${Math.round(all.h)}`;
    animate(sel, [box(all), box(all)], up, click - up, 'none');

    const menu = add('menu', color, MENU);
    menu.style.transform = at({ x: Math.min(b.x + 4, innerWidth - 190), y: Math.min(b.y + 4, innerHeight - 110) });
    const del = menu.lastElementChild!;
    const r = rect(del);
    const target = { x: r.x + 30, y: r.y + r.h / 2 };
    animate(menu, [{ opacity: 1 }, { opacity: 1 }], open, click - open, 'none');
    go(cursor, b, target, open + 100, hover - open - 100, EASE);
    later(hover, () => del.classList.add('on'));
    later(click, () => {
      pending = undefined;
      shuffle(change, CREW.slice(1, innerWidth < 768 ? 3 : 4));
    });
    go(cursor, target, offscreen(target, innerWidth, innerHeight), click + 150, EXIT);
  }

  const settle = () => {
    wait = undefined;
    shuffle(() => {
      canvas.style.width = '';
      settled = canvas.offsetWidth;
    });
  };
  const onResize = () => {
    if (innerWidth === width) return; // height-only, e.g. the mobile URL bar
    width = innerWidth;
    if (!wait) {
      stop();
      canvas.style.width = `${settled}px`; // freeze: the window just crops the canvas
    }
    clearTimeout(wait);
    wait = setTimeout(settle, 300);
  };

  // Reduced motion: nothing plays on its own; replay still works since it's asked for.
  if (!calm) {
    intro();
    addEventListener('resize', onResize);
  }
  // Capture: stop before the clicked thing's own handler (e.g. a tab) starts new moves.
  addEventListener('click', skip, true);
  return {
    speed(r) {
      rate = r;
      anims.forEach((a) => a.updatePlaybackRate(r));
    },
    replay: intro,
    swap,
    // Any other layout change, e.g. a frame expanding: the crew resizes and moves what changed.
    reflow(change) {
      stop();
      if (calm) change();
      else shuffle(change);
    },
    destroy() {
      removeEventListener('click', skip, true);
      removeEventListener('resize', onResize);
      clearTimeout(wait);
      stop();
    },
  };
}
