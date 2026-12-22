// Builds a circuit from its recipe: segments, scenery, pickups and the minimap.
import { SEG_LEN, START_SEGMENT } from './config.js';

// Small deterministic random source so a circuit is the same every visit.
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const easeIn = (a, b, t) => a + (b - a) * t * t;
const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);
const lerp = (a, b, t) => a + (b - a) * t;

function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    cut: false,
    sprites: [],
    p1: { world: { y: lastY(segments), z: n * SEG_LEN }, camera: {}, screen: {} },
    p2: { world: { y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
  });
}

function addRoad(segments, enter, hold, leave, curve, hill) {
  const startY = lastY(segments);
  const endY = startY + hill * SEG_LEN;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++)
    addSegment(segments, easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
  for (let n = 0; n < hold; n++)
    addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total));
  for (let n = 0; n < leave; n++)
    addSegment(segments, easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
}

function addPiece(segments, piece, marks) {
  const [kind, enter, hold, leave, curve, hill] = piece;
  if (kind === 'straight') {
    addRoad(segments, enter, hold, leave, 0, hill);
  } else if (kind === 'curve' || kind === 'hill') {
    addRoad(segments, enter, hold, leave, curve, hill);
  } else if (kind === 'scurves') {
    addRoad(segments, enter, hold, leave, curve, hill);
    addRoad(segments, enter, hold, leave, -curve, -hill / 2);
    addRoad(segments, enter, hold, leave, curve, hill / 2);
    addRoad(segments, enter, hold, leave, -curve, 0);
  } else if (kind === 'cut') {
    // The hairpin with the paved shortcut lane on its inside.
    marks.cutStart = segments.length;
    addRoad(segments, enter, hold, leave, curve, hill);
    marks.cutEnd = segments.length;
    marks.cutSide = curve < 0 ? -1 : 1; // inside of the bend
  }
}

function decorate(segments, track, marks) {
  const rand = seededRandom(track.seed);
  const total = segments.length;
  const put = (index, type, offset, extra = {}) => {
    const seg = segments[((index % total) + total) % total];
    seg.sprites.push({ type, offset, taken: false, ...extra });
  };

  // Start/finish arch, grandstand and lanterns around the line.
  put(START_SEGMENT + 10, 'arch', 0, { text: 'EMBERLINE GP' });
  put(START_SEGMENT + 8, 'grandstand', 3.7);
  put(START_SEGMENT - 2, 'grandstand', -3.7);
  for (let i = -8; i <= 14; i += 2) {
    put(START_SEGMENT + i, 'lantern', -1.55);
    put(START_SEGMENT + i + 1, 'lantern', 1.55);
  }

  // Desert dressing: cacti, rocks, spires and signs, kept off the shortcut lane.
  for (let i = 20; i < total; i += 3 + Math.floor(rand() * 4)) {
    const side = rand() < 0.5 ? -1 : 1;
    const roll = rand();
    const type = roll < 0.42 ? 'cactus' : roll < 0.72 ? 'rock' : roll < 0.88 ? 'lantern' : 'spire';
    const offset = side * (1.7 + rand() * 1.9);
    if (segments[i].cut && Math.sign(offset) === marks.cutSide && Math.abs(offset) < 2.7) continue;
    put(i, type, offset, { variant: rand() });
  }
  // Billboards on the outside of the big bends.
  for (let i = 40; i < total; i += 46) {
    const seg = segments[i];
    if (Math.abs(seg.curve) < 2) continue;
    const words = ['EMBERLINE', 'DRIFT!', track.name.toUpperCase(), 'GO GO GO', 'MIND THE CUT'];
    put(i, 'billboard', -Math.sign(seg.curve) * 2.5, { text: words[Math.floor(rand() * words.length)] });
  }
  // The shortcut signpost, a little before the hairpin.
  if (marks.cutStart !== undefined) {
    put(marks.cutStart - 14, 'sign', marks.cutSide * 1.7, {
      text: marks.cutSide < 0 ? '◀ CANYON CUT' : 'CANYON CUT ▶',
    });
    put(marks.cutStart + 4, 'sign', marks.cutSide * 2.75, { text: 'SHORTCUT!' });
  }

  // Item crates in rows of three, coins in arcs, boost pads on the straights.
  const laneCycle = [-0.62, 0, 0.62, 0, -0.62, 0.62];
  let row = 0;
  for (let i = 64; i < total - 20; i += 58, row++) {
    for (const lane of [-0.62, 0, 0.62]) put(i, 'crate', lane);
    const coinLane = laneCycle[row % laneCycle.length];
    for (let c = 0; c < 5; c++) put(i + 16 + c * 3, 'coin', coinLane + Math.sin(c / 4 * Math.PI) * 0.35);
    if (i + 34 < total && Math.abs(segments[i + 34].curve) < 1.2)
      put(i + 34, 'pad', laneCycle[(row + 2) % laneCycle.length]);
  }
  // A generous coin arc down the shortcut lane rewards the brave line.
  if (marks.cutStart !== undefined) {
    for (let i = marks.cutStart + 8; i < marks.cutEnd - 6; i += 4)
      put(i, 'coin', marks.cutSide * 1.68);
    put(Math.floor((marks.cutStart + marks.cutEnd) / 2), 'pad', marks.cutSide * 1.68);
  }
}

function buildMinimap(track) {
  // Smooth the circuit's hand-drawn outline (Catmull-Rom) for the HUD map;
  // a kart's dot sits at its lap-progress fraction along the outline.
  const control = track.outline || [[0.5, 0.05], [0.95, 0.5], [0.5, 0.95], [0.05, 0.5]];
  const points = [];
  const samplesPerSpan = 20;
  for (let i = 0; i < control.length; i++) {
    const p0 = control[(i - 1 + control.length) % control.length];
    const p1 = control[i];
    const p2 = control[(i + 1) % control.length];
    const p3 = control[(i + 2) % control.length];
    for (let j = 0; j < samplesPerSpan; j++) {
      const t = j / samplesPerSpan, t2 = t * t, t3 = t2 * t;
      const catmull = (a, b, c, d) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      points.push({ x: catmull(p0[0], p1[0], p2[0], p3[0]), y: catmull(p0[1], p1[1], p2[1], p3[1]) });
    }
  }
  return points;
}

export function buildTrack(track) {
  const segments = [];
  const marks = {};
  for (const piece of track.recipe) addPiece(segments, piece, marks);
  // Ease the last stretch back to start-line height so the loop joins cleanly.
  const tail = 30;
  const fromY = lastY(segments);
  for (let n = 0; n < tail; n++)
    addSegment(segments, 0, lerp(fromY, 0, (n + 1) / tail));
  if (marks.cutStart !== undefined) {
    for (let i = marks.cutStart + 10; i < marks.cutEnd - 8; i++) segments[i].cut = true;
  }
  decorate(segments, track, marks);
  return {
    def: track,
    segments,
    length: segments.length * SEG_LEN,
    cutSide: marks.cutSide || -1,
    cutStart: marks.cutStart,
    cutEnd: marks.cutEnd,
    minimap: buildMinimap(track),
  };
}

export function segmentAt(track, z) {
  const n = track.segments.length;
  const idx = Math.floor(z / SEG_LEN) % n;
  return track.segments[idx < 0 ? idx + n : idx];
}
