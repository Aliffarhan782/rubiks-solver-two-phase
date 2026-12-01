// Rubik's Cube solver v4 — three-axis two-phase with persistent
// per-variant improvement. Phase 1 is enumerated on all three axes
// (the cube conjugated by whole-cube rotations so the F/B and R/L
// axes take the privileged role) and on the inverted cube; phase 2
// finishes inside the quarter-turn-restricted group. All budgets
// count search nodes, never clocks, so repeated runs are
// byte-identical.
// Two-phase Rubik's Cube solver, written from scratch for
// rubiks-cube-solver-01-run-20261129. Cubie model and move tables are the
// task's own definitions (kit generator/subject/cube.mjs, cubejs-derived);
// coordinates, table generation, pruning and search are original code.
//
// Moves are numbered face*3+power, faces U R F D L B, power 0/1/2 =
// quarter / half / counter-quarter (half-turn metric).
//
// Search design: phase 1 (twist/flip/slice) is enumerated with three
// pruning tables; every phase-1 goal state is scored by a phase-2 lower
// bound and the best candidates get an exact phase-2 IDA* (helped by a
// depth-6 backward table from the solved state). The whole cube is also
// solved inverted and the better result kept. All budgets count nodes,
// never time, so runs are deterministic.

const MCP = [
  [3, 0, 1, 2, 4, 5, 6, 7], [2, 3, 0, 1, 4, 5, 6, 7], [1, 2, 3, 0, 4, 5, 6, 7],
  [4, 1, 2, 0, 7, 5, 6, 3], [7, 1, 2, 4, 3, 5, 6, 0], [3, 1, 2, 7, 0, 5, 6, 4],
  [1, 5, 2, 3, 0, 4, 6, 7], [5, 4, 2, 3, 1, 0, 6, 7], [4, 0, 2, 3, 5, 1, 6, 7],
  [0, 1, 2, 3, 5, 6, 7, 4], [0, 1, 2, 3, 6, 7, 4, 5], [0, 1, 2, 3, 7, 4, 5, 6],
  [0, 2, 6, 3, 4, 1, 5, 7], [0, 6, 5, 3, 4, 2, 1, 7], [0, 5, 1, 3, 4, 6, 2, 7],
  [0, 1, 3, 7, 4, 5, 2, 6], [0, 1, 7, 6, 4, 5, 3, 2], [0, 1, 6, 2, 4, 5, 7, 3]];
const MCO = [
  [0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0],
  [2, 0, 0, 1, 1, 0, 0, 2], [0, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 1, 1, 0, 0, 2],
  [1, 2, 0, 0, 2, 1, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0], [1, 2, 0, 0, 2, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 2, 0, 0, 2, 1, 0], [0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 2, 0, 0, 2, 1, 0],
  [0, 0, 1, 2, 0, 0, 2, 1], [0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 2, 0, 0, 2, 1]];
const MEP = [
  [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], [2, 3, 0, 1, 4, 5, 6, 7, 8, 9, 10, 11], [1, 2, 3, 0, 4, 5, 6, 7, 8, 9, 10, 11],
  [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], [4, 1, 2, 3, 0, 5, 6, 7, 11, 9, 10, 8], [11, 1, 2, 3, 8, 5, 6, 7, 0, 9, 10, 4],
  [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], [0, 5, 2, 3, 4, 1, 6, 7, 9, 8, 10, 11], [0, 8, 2, 3, 4, 9, 6, 7, 5, 1, 10, 11],
  [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], [0, 1, 2, 3, 6, 7, 4, 5, 8, 9, 10, 11], [0, 1, 2, 3, 7, 4, 5, 6, 8, 9, 10, 11],
  [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], [0, 1, 6, 3, 4, 5, 2, 7, 8, 10, 9, 11], [0, 1, 9, 3, 4, 5, 10, 7, 8, 6, 2, 11],
  [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], [0, 1, 2, 7, 4, 5, 6, 3, 8, 9, 11, 10], [0, 1, 2, 10, 4, 5, 6, 11, 8, 9, 7, 3]];
const MEO = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1]];

// Facelet layout (the task's net): corners and edges in cubie order.
const CF = [[8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11], [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51]];
const CC = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EF = [[5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25], [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14]];
const EC = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

function fromFacelets(s) {
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CF[i][ori]] !== 'U' && s[CF[i][ori]] !== 'D') ori++;
    const a = s[CF[i][ori]], b = s[CF[i][(ori + 1) % 3]], c = s[CF[i][(ori + 2) % 3]];
    let j = 0;
    while (!(CC[j][0] === a && CC[j][1] === b && CC[j][2] === c)) j++;
    cp[i] = j; co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const a = s[EF[i][0]], b = s[EF[i][1]];
    let j = -1, o = 0;
    for (let k = 0; k < 12; k++) if (EC[k][0] === a && EC[k][1] === b) { j = k; break; }
    if (j < 0) { for (let k = 0; k < 12; k++) if (EC[k][0] === b && EC[k][1] === a) { j = k; break; } o = 1; }
    ep[i] = j; eo[i] = o;
  }
  return { cp, co, ep, eo };
}

function toFacelets(q) {
  const out = new Array(54);
  const F = 'URFDLB';
  for (let i = 0; i < 6; i++) out[9 * i + 4] = F[i];
  for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) out[CF[i][(n + q.co[i]) % 3]] = CC[q.cp[i]][n];
  for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) out[EF[i][(n + q.eo[i]) % 2]] = EC[q.ep[i]][n];
  return out.join('');
}

function applyMove(q, m) {
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  const P = MCP[m], O = MCO[m], E = MEP[m], D = MEO[m];
  for (let i = 0; i < 8; i++) { cp[i] = q.cp[P[i]]; co[i] = (q.co[P[i]] + O[i]) % 3; }
  for (let i = 0; i < 12; i++) { ep[i] = q.ep[E[i]]; eo[i] = (q.eo[E[i]] + D[i]) % 2; }
  return { cp, co, ep, eo };
}

function invertCube(q) {
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) { cp[q.cp[i]] = i; co[q.cp[i]] = (3 - q.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { ep[q.ep[i]] = i; eo[q.ep[i]] = q.eo[i]; }
  return { cp, co, ep, eo };
}

// ---------- coordinates ----------
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const BIN = [];
for (let n = 0; n <= 12; n++) { BIN.push([]); for (let k = 0; k <= 12; k++) BIN[n].push(k > n ? 0 : k === 0 || k === n ? 1 : BIN[n - 1][k - 1] + BIN[n - 1][k]); }

const twistCoord = (co) => { let x = 0; for (let i = 0; i < 7; i++) x = x * 3 + co[i]; return x; };
const flipCoord = (eo) => { let x = 0; for (let i = 0; i < 11; i++) x = x * 2 + eo[i]; return x; };
function sliceCoord(ep) {
  // Combination rank of the 4 slice-edge positions, counted from position
  // 11 down, so the solved slice (positions 8,9,10,11) is 0.
  let x = 0, k = 0;
  for (let i = 11; i >= 0; i--) if (ep[i] >= 8) { k++; x += BIN[11 - i][k]; }
  return x;
}
function permCoord(p, n) {
  let x = 0;
  for (let i = 0; i < n - 1; i++) {
    let c = 0;
    for (let j = i + 1; j < n; j++) if (p[j] < p[i]) c++;
    x += c * FACT[n - 1 - i];
  }
  return x;
}
const cornCoord = (cp) => permCoord(cp, 8);
const edgeCoord = (ep) => permCoord(ep.slice(0, 8), 8);
const slicePermCoord = (ep) => permCoord(ep.slice(8, 12).map((v) => v - 8), 4);

function setTwist(x) {
  const co = new Array(8).fill(0);
  let sum = 0;
  for (let i = 6; i >= 0; i--) { co[i] = x % 3; sum += co[i]; x = (x / 3) | 0; }
  co[7] = (3 - (sum % 3)) % 3;
  return co;
}
function setFlip(x) {
  const eo = new Array(12).fill(0);
  let sum = 0;
  for (let i = 10; i >= 0; i--) { eo[i] = x % 2; sum += eo[i]; x = (x / 2) | 0; }
  eo[11] = sum % 2;
  return eo;
}
function setSlice(x) {
  const pos = [];
  let wmax = 11;
  for (let k = 4; k >= 1; k--) {
    let w = wmax;
    while (BIN[w][k] > x) w--;
    pos.push(11 - w);
    x -= BIN[w][k];
    wmax = w - 1;
  }
  pos.reverse();
  const ep = new Array(12).fill(0);
  let a = 0, b = 0;
  for (let i = 0; i < 12; i++) ep[i] = pos.includes(i) ? 8 + (a++) : (b++);
  return ep;
}
function setPerm(x, n, base = 0) {
  const avail = [];
  for (let i = 0; i < n; i++) avail.push(base + i);
  const p = new Array(n);
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    const c = (x / f) | 0;
    x %= f;
    p[i] = avail.splice(c, 1)[0];
  }
  return p;
}

// ---------- tables ----------
const P2 = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16]; // U U2 U' D D2 D' R2 F2 L2 B2
const P2FACE = [0, 0, 0, 3, 3, 3, 1, 2, 4, 5];
const BACK_DEPTH = 7;
let T = null;

function bfs(size, moves, next) {
  const dist = new Uint8Array(size).fill(255);
  dist[0] = 0;
  const q = new Int32Array(size);
  let qh = 0, qt = 0;
  q[qt++] = 0;
  while (qh < qt) {
    const s = q[qh++];
    const d = dist[s] + 1;
    for (let k = 0; k < moves; k++) {
      const ns = next(s, k);
      if (dist[ns] === 255) { dist[ns] = d; q[qt++] = ns; }
    }
  }
  return dist;
}

function initTables() {
  if (T) return T;
  const twistMove = new Uint16Array(2187 * 18);
  const flipMove = new Uint16Array(2048 * 18);
  const sliceMove = new Uint16Array(495 * 18);
  const cornMove = new Uint16Array(40320 * 18);
  const spMove = new Uint16Array(24 * 18);
  const edgeMove = new Uint16Array(40320 * 10);
  for (let x = 0; x < 2187; x++) {
    const co = setTwist(x);
    for (let m = 0; m < 18; m++) {
      const nc = new Array(8), P = MCP[m], O = MCO[m];
      for (let i = 0; i < 8; i++) nc[i] = (co[P[i]] + O[i]) % 3;
      twistMove[x * 18 + m] = twistCoord(nc);
    }
  }
  for (let x = 0; x < 2048; x++) {
    const eo = setFlip(x);
    for (let m = 0; m < 18; m++) {
      const ne = new Array(12), E = MEP[m], D = MEO[m];
      for (let i = 0; i < 12; i++) ne[i] = (eo[E[i]] + D[i]) % 2;
      flipMove[x * 18 + m] = flipCoord(ne);
    }
  }
  for (let x = 0; x < 495; x++) {
    const ep = setSlice(x);
    for (let m = 0; m < 18; m++) {
      const ne = new Array(12), E = MEP[m];
      for (let i = 0; i < 12; i++) ne[i] = ep[E[i]];
      sliceMove[x * 18 + m] = sliceCoord(ne);
    }
  }
  for (let x = 0; x < 40320; x++) {
    const cp = setPerm(x, 8);
    for (let m = 0; m < 18; m++) {
      const np = new Array(8), P = MCP[m];
      for (let i = 0; i < 8; i++) np[i] = cp[P[i]];
      cornMove[x * 18 + m] = cornCoord(np);
    }
  }
  for (let x = 0; x < 24; x++) {
    const ep = [0, 1, 2, 3, 4, 5, 6, 7, ...setPerm(x, 4, 8)];
    for (let m = 0; m < 18; m++) {
      const ne = new Array(12), E = MEP[m];
      for (let i = 0; i < 12; i++) ne[i] = ep[E[i]];
      spMove[x * 18 + m] = slicePermCoord(ne);
    }
  }
  for (let x = 0; x < 40320; x++) {
    const ep = [...setPerm(x, 8), 8, 9, 10, 11];
    for (let k = 0; k < 10; k++) {
      const ne = new Array(12), E = MEP[P2[k]];
      for (let i = 0; i < 12; i++) ne[i] = ep[E[i]];
      edgeMove[x * 10 + k] = permCoord(ne.slice(0, 8), 8);
    }
  }
  const pruneST = bfs(495 * 2187, 18, (s, m) => sliceMove[((s / 2187) | 0) * 18 + m] * 2187 + twistMove[(s % 2187) * 18 + m]);
  const pruneSF = bfs(495 * 2048, 18, (s, m) => sliceMove[((s / 2048) | 0) * 18 + m] * 2048 + flipMove[(s % 2048) * 18 + m]);
  const pruneTF = bfs(2187 * 2048, 18, (s, m) => twistMove[((s / 2048) | 0) * 18 + m] * 2048 + flipMove[(s % 2048) * 18 + m]);
  const pruneCS = bfs(40320 * 24, 10, (s, k) => cornMove[((s / 24) | 0) * 18 + P2[k]] * 24 + spMove[(s % 24) * 18 + P2[k]]);
  const pruneES = bfs(40320 * 24, 10, (s, k) => edgeMove[((s / 24) | 0) * 10 + k] * 24 + spMove[(s % 24) * 18 + P2[k]]);
  // Backward table: exact phase-2 distance for states within BACK_DEPTH
  // of solved, keyed by (corn*40320 + edge)*24 + sp, stored as one sorted
  // key array plus per-depth end offsets.
  const seen = new Set([0]);
  const layers = [[0]];
  let frontier = [[0, 0, 0]];
  for (let d = 1; d <= BACK_DEPTH; d++) {
    const nextF = [];
    const layer = [];
    for (const [cn, ed, sp] of frontier) {
      for (let k = 0; k < 10; k++) {
        const nc = cornMove[cn * 18 + P2[k]], ne = edgeMove[ed * 10 + k], ns = spMove[sp * 18 + P2[k]];
        const key = (nc * 40320 + ne) * 24 + ns;
        if (!seen.has(key)) { seen.add(key); layer.push(key); nextF.push([nc, ne, ns]); }
      }
    }
    layers.push(layer);
    frontier = nextF;
  }
  let total = 0;
  const backEnds = [];
  for (const layer of layers) { layer.sort((a, b) => a - b); total += layer.length; backEnds.push(total); }
  const backKeys = new Float64Array(total);
  {
    let p = 0;
    for (const layer of layers) for (const key of layer) backKeys[p++] = key;
  }
  T = { twistMove, flipMove, sliceMove, cornMove, spMove, edgeMove, pruneST, pruneSF, pruneTF, pruneCS, pruneES, backKeys, backEnds };
  return T;
}

// Exact phase-2 distance when within BACK_DEPTH of solved, else -1.
// Keys are stored sorted within each depth layer's segment.
function backLookup(corn, edge, sp) {
  const { backKeys, backEnds } = T;
  const key = (corn * 40320 + edge) * 24 + sp;
  for (let d = 0; d < backEnds.length; d++) {
    let lo = d === 0 ? 0 : backEnds[d - 1], hi = backEnds[d] - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const v = backKeys[mid];
      if (v === key) return d;
      if (v < key) lo = mid + 1; else hi = mid - 1;
    }
  }
  return -1;
}

// ---------- search ----------
function mergeSeq(a, b) {
  const out = a.slice();
  const Q = [1, 2, 3];
  for (const m of b) {
    const f = (m / 3) | 0;
    if (out.length && ((out[out.length - 1] / 3) | 0) === f) {
      const s = (Q[out[out.length - 1] % 3] + Q[m % 3]) % 4;
      out.pop();
      if (s) out.push(f * 3 + (s - 1));
    } else out.push(m);
  }
  return out;
}

function p2dfs(corn, edge, sp, depth, lastFace, out, budget) {
  if (budget.left-- <= 0) return false;
  const { cornMove, spMove, edgeMove, pruneCS, pruneES } = T;
  let h = Math.max(pruneCS[corn * 24 + sp], pruneES[edge * 24 + sp]);
  if (h > depth) return false;
  if (h === 0) return true;
  const bv = backLookup(corn, edge, sp);
  if (bv >= 0) {
    if (bv > depth) return false;
    // Exact distance known and it fits: descend greedily to solved.
    let c = corn, e = edge, s2 = sp, vv = bv;
    while (vv > 0) {
      for (let k = 0; k < 10; k++) {
        const nc = cornMove[c * 18 + P2[k]], ne = edgeMove[e * 10 + k], ns = spMove[s2 * 18 + P2[k]];
        if (backLookup(nc, ne, ns) === vv - 1) { out.push(P2[k]); c = nc; e = ne; s2 = ns; vv--; break; }
      }
    }
    return true;
  }
  if (BACK_DEPTH + 1 > h) h = BACK_DEPTH + 1;
  if (h > depth) return false;
  for (let k = 0; k < 10; k++) {
    const f = P2FACE[k];
    if (f === lastFace) continue;
    if (lastFace >= 0 && f === (lastFace + 3) % 6 && f < lastFace) continue;
    out.push(P2[k]);
    if (p2dfs(cornMove[corn * 18 + P2[k]], edgeMove[edge * 10 + k], spMove[sp * 18 + P2[k]], depth - 1, f, out, budget)) return true;
    out.pop();
    if (budget.left <= 0) return false;
  }
  return false;
}

function phase2From(corn, edge, sp, limit, budget) {
  const bv = backLookup(corn, edge, sp);
  const h0 = Math.max(T.pruneCS[corn * 24 + sp], T.pruneES[edge * 24 + sp], bv >= 0 ? bv : BACK_DEPTH + 1);
  for (let d = h0; d <= limit; d++) {
    const out = [];
    if (p2dfs(corn, edge, sp, d, -1, out, budget)) return out;
    if (budget.left <= 0) return null;
  }
  return null;
}

function phase2(cubie, limit, budget) {
  return phase2From(cornCoord(cubie.cp), edgeCoord(cubie.ep), slicePermCoord(cubie.ep), limit, budget);
}

// Find a two-phase solution of length <= target for the cubie, or null.
// Works in rounds of increasing phase-1 depth: enumerate phase-1 goal
// states (deduped by phase-2 coordinates), rank them by a lower bound
// (phase-2 table distance, exact when within the backward table), and
// run exact phase 2 on the most promising first.
function searchTarget(cubie, target, budget, slack = 5) {
  const { twistMove, flipMove, sliceMove, pruneST, pruneSF, pruneTF, pruneCS, pruneES } = T;
  const tw0 = twistCoord(cubie.co), fl0 = flipCoord(cubie.eo), sl0 = sliceCoord(cubie.ep);
  const h1 = Math.max(pruneST[sl0 * 2187 + tw0], pruneSF[sl0 * 2048 + fl0], pruneTF[tw0 * 2048 + fl0]);
  const d1max = Math.min(target - 5, h1 + slack);
  const cands = new Map();
  const attempted = new Set();
  const stack = [];
  const dfs = (tw, fl, sl, depth, lastFace) => {
    if (budget.left <= 0) return;
    budget.left--;
    const h = Math.max(pruneST[sl * 2187 + tw], pruneSF[sl * 2048 + fl], pruneTF[tw * 2048 + fl]);
    if (h > depth) return;
    if (h === 0) {
      const d1 = stack.length;
      let q = cubie;
      for (const m of stack) q = applyMove(q, m);
      const corn = cornCoord(q.cp), edge = edgeCoord(q.ep), sp = slicePermCoord(q.ep);
      const key = (corn * 40320 + edge) * 24 + sp;
      if (!cands.has(key)) {
        const bv = backLookup(corn, edge, sp);
        const h0 = Math.max(pruneCS[corn * 24 + sp], pruneES[edge * 24 + sp], bv >= 0 ? bv : BACK_DEPTH + 1);
        const bound = d1 + h0 - (d1 > 0 ? 1 : 0);
        if (bound <= target) cands.set(key, { bound, d1, stack: stack.slice(), corn, edge, sp, key });
      }
      if (depth === 0) return;
    }
    if (depth === 0) return;
    for (let m = 0; m < 18; m++) {
      const f = (m / 3) | 0;
      if (f === lastFace) continue;
      if (lastFace >= 0 && f === (lastFace + 3) % 6 && f < lastFace) continue;
      stack.push(m);
      dfs(twistMove[tw * 18 + m], flipMove[fl * 18 + m], sliceMove[sl * 18 + m], depth - 1, f);
      stack.pop();
      if (budget.left <= 0) return;
    }
  };
  for (let cap = h1; cap <= d1max; cap++) {
    dfs(tw0, fl0, sl0, cap, -1);
    if (budget.left <= 0) return null;
    const fresh = [...cands.values()].filter((c) => !attempted.has(c.key)).sort((a, b) => a.bound - b.bound || a.d1 - b.d1);
    let attempts = 0;
    for (const c of fresh) {
      if (attempts++ >= 60 || budget.left <= 0) break;
      attempted.add(c.key);
      const start = Math.min(45000, budget.left);
      const sub = { left: start };
      const p2 = phase2From(c.corn, c.edge, c.sp, target - c.d1 + (c.d1 > 0 ? 1 : 0), sub);
      budget.left -= start - sub.left;
      if (p2) {
        const merged = mergeSeq(c.stack, p2);
        if (merged.length <= target) return merged;
      }
    }
  }
  return null;
}

// ---------- variants: plain and inverted cube ----------
const INV_POW = [2, 1, 0];
function invertSeq(seq) {
  const out = [];
  for (let i = seq.length - 1; i >= 0; i--) out.push(((seq[i] / 3) | 0) * 3 + INV_POW[seq[i] % 3]);
  return out;
}

function buildVariants(facelets) {
  const plain = fromFacelets(facelets);
  return [
    { cubie: plain, unmap: (mv) => mv },
    { cubie: invertCube(plain), unmap: (mv) => invertSeq(mv) },
  ];
}

const moveName = (m) => 'URFDLB'[(m / 3) | 0] + ['', '2', "'"][m % 3];

// Solve one cube. Budgets count DFS nodes, never time, so two runs of
// the program produce byte-identical output.
function solveCube(facelets, nodeBudget = 3000000) {
  initTables();
  const variants = buildVariants(facelets);
  let best = null, bestLen = 99;
  for (const v of variants) {
    const sol = searchTarget(v.cubie, 22, { left: 1600000 });
    if (sol) {
      const u = v.unmap(sol);
      if (u.length < bestLen) { best = u; bestLen = u.length; }
    }
  }
  if (!best) {
    const sol = searchTarget(variants[0].cubie, 26, { left: 3000000 });
    if (sol) { best = variants[0].unmap(sol); bestLen = best.length; }
  }
  if (!best) return null;
  let spent = 0;
  for (let t = bestLen - 1; t >= 13; t--) {
    let improved = false;
    for (const v of variants) {
      if (spent >= nodeBudget) break;
      const call = { left: 2200000 };
      const sol = searchTarget(v.cubie, t, call, 6);
      spent += 2200000 - call.left;
      if (sol) {
        const u = v.unmap(sol);
        if (u.length < bestLen) { best = u; bestLen = u.length; improved = true; }
        break;
      }
    }
    if (!improved) break;
  }
  return best;
}

// ---------- three-axis layer ----------

initTables();
const { pruneST, pruneSF, pruneTF, pruneCS, pruneES } = T;

// ---- whole-cube rotations on facelet strings ----
// Facelet metadata from solver.mjs's own CF/EF layout (redeclared here
// to keep this module self-contained in behaviour, not in tables).
const FACE_LETTERS = 'URFDLB';

// meta[i] = { pos: position key (sorted letters), dir: direction letter }
const meta = new Array(54);
const invMap = new Map(); // pos|dir -> facelet index
for (let p = 0; p < 8; p++) {
  const key = [...CC[p]].sort().join('');
  for (let n = 0; n < 3; n++) {
    meta[CF[p][n]] = { pos: key, dir: CC[p][n] };
    invMap.set(key + '|' + CC[p][n], CF[p][n]);
  }
}
for (let p = 0; p < 12; p++) {
  const key = [...EC[p]].sort().join('');
  for (let n = 0; n < 2; n++) {
    meta[EF[p][n]] = { pos: key, dir: EC[p][n] };
    invMap.set(key + '|' + EC[p][n], EF[p][n]);
  }
}
for (let f = 0; f < 6; f++) {
  const i = 9 * f + 4;
  meta[i] = { pos: FACE_LETTERS[f], dir: FACE_LETTERS[f] };
  invMap.set(FACE_LETTERS[f] + '|' + FACE_LETTERS[f], i);
}

// A rotation is a permutation of face letters (where each face's
// centre moves to). FB axis: U->F->D->B->U about the R/L axis.
// RL axis: U->L->D->R->U about the F/B axis.
const ROTATIONS = [
  null,
  { U: 'F', F: 'D', D: 'B', B: 'U', R: 'R', L: 'L' },
  { U: 'L', L: 'D', D: 'R', R: 'U', F: 'F', B: 'B' },
];
function rotateString(s, rho) {
  if (!rho) return s;
  const out = new Array(54);
  for (let i = 0; i < 54; i++) {
    const m = meta[i];
    const newPos = [...m.pos].map((c) => rho[c]).sort().join('');
    const target = invMap.get(newPos + '|' + rho[m.dir]);
    out[target] = s[i];
  }
  return out.join('');
}

// Cubie composition: the state "a then b", matching applyMove's
// convention (applyMove(q, m) composes q with the move's own state).
function compose(a, b) {
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) { cp[i] = a.cp[b.cp[i]]; co[i] = (a.co[b.cp[i]] + b.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { ep[i] = a.ep[b.ep[i]]; eo[i] = (a.eo[b.ep[i]] + b.eo[i]) % 2; }
  return { cp, co, ep, eo };
}
const moveState = (m) => ({ cp: MCP[m], co: MCO[m], ep: MEP[m], eo: MEO[m] });
function sameState(a, b) {
  for (let i = 0; i < 8; i++) if (a.cp[i] !== b.cp[i] || a.co[i] !== b.co[i]) return false;
  for (let i = 0; i < 12; i++) if (a.ep[i] !== b.ep[i] || a.eo[i] !== b.eo[i]) return false;
  return true;
}

// For each rotation, build its cubie state R (from the rotated solved
// string) and the move-conjugation map: conjugating a move by the
// inverse rotation must give a single move; the map is found by
// direct computation, not by hand.
const SOLVED = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';
for (const rho of ROTATIONS) {
  if (!rho) continue;
  const R = fromFacelets(rotateString(SOLVED, rho));
  const Rinv = invertCube(R);
  rho.R = R;
  rho.Rinv = Rinv;
  rho.moveMap = new Array(18);
  for (let m = 0; m < 18; m++) {
    const conj = compose(compose(Rinv, moveState(m)), R);
    let found = -1;
    for (let n = 0; n < 18; n++) if (sameState(conj, moveState(n))) { found = n; break; }
    if (found < 0) throw new Error('move conjugation failed for rotation');
    rho.moveMap[m] = found;
  }
}

// Build the 6 variants: 3 axes x (plain, inverted). A variant's cubie
// is the conjugation R q R^-1 of the parsed cube — a legal state whose
// U/D-axis two-phase problem is the original cube's problem about the
// rotated axis. Unmap conjugates each solution move back.
function buildVariants4(facelets) {
  const q = fromFacelets(facelets);
  const variants = [];
  for (const rho of ROTATIONS) {
    if (!rho) {
      variants.push({ cubie: q, unmap: (seq) => seq });
      variants.push({ cubie: invertCube(q), unmap: (seq) => invertSeq(seq) });
      continue;
    }
    const conj = compose(compose(rho.R, q), rho.Rinv);
    const mm = rho.moveMap;
    const mapMoves = (seq) => seq.map((m) => mm[m]);
    variants.push({ cubie: conj, unmap: (seq) => mapMoves(seq) });
    variants.push({ cubie: invertCube(conj), unmap: (seq) => mapMoves(invertSeq(seq)) });
  }
  return variants;
}

// Persistent per-variant search: phase-1 enumeration progresses cap
// by cap across calls, candidates are attempted at most once, and the
// search reports exhaustion when every cap is enumerated and every
// candidate tried. Slices of the shared pool therefore never redo
// work, unlike a fresh improvement call.
class VariantSearch {
  constructor(cubie) {
    this.cubie = cubie;
    this.tw0 = twistCoord(cubie.co);
    this.fl0 = flipCoord(cubie.eo);
    this.sl0 = sliceCoord(cubie.ep);
    this.h1 = Math.max(pruneST[this.sl0 * 2187 + this.tw0], pruneSF[this.sl0 * 2048 + this.fl0], pruneTF[this.tw0 * 2048 + this.fl0]);
    this.d1max = Math.min(this.h1 + 8, 14);
    this.cap = this.h1;
    this.cands = new Map();
    this.attempted = new Set();
    this.queue = [];
    this.best = null;
    this.exhausted = false;
  }
  boundCap() { return this.best ? this.best.length - 1 : 21; }
  enumerate(cap, budget) {
    const { cubie, cands } = this;
    const stack = [];
    const dfs = (tw, fl, sl, depth, lastFace) => {
      if (budget.left <= 0) return;
      budget.left--;
      const h = Math.max(pruneST[sl * 2187 + tw], pruneSF[sl * 2048 + fl], pruneTF[tw * 2048 + fl]);
      if (h > depth) return;
      if (h === 0) {
        const d1 = stack.length;
        let q = cubie;
        for (const m of stack) q = applyMove(q, m);
        const corn = cornCoord(q.cp), edge = edgeCoord(q.ep), sp = slicePermCoord(q.ep);
        const key = (corn * 40320 + edge) * 24 + sp;
        if (!cands.has(key)) {
          const bv = backLookup(corn, edge, sp);
          const h0 = Math.max(pruneCS[corn * 24 + sp], pruneES[edge * 24 + sp], bv >= 0 ? bv : 8);
          const bound = d1 + h0 - (d1 > 0 ? 1 : 0);
          if (bound <= this.boundCap()) cands.set(key, { bound, d1, stack: stack.slice(), corn, edge, sp, key });
        }
        if (depth === 0) return;
      }
      if (depth === 0) return;
      for (let m = 0; m < 18; m++) {
        const f = (m / 3) | 0;
        if (f === lastFace) continue;
        if (lastFace >= 0 && f === (lastFace + 3) % 6 && f < lastFace) continue;
        stack.push(m);
        dfs(T.twistMove[tw * 18 + m], T.flipMove[fl * 18 + m], T.sliceMove[sl * 18 + m], depth - 1, f);
        stack.pop();
        if (budget.left <= 0) return;
      }
    };
    dfs(this.tw0, this.fl0, this.sl0, cap, -1);
  }
  // Spend from the shared budget object improving this variant.
  // Returns true if the best solution improved during this call.
  run(budget) {
    let improved = false;
    while (budget.left > 0 && !this.exhausted) {
      if (this.queue.length === 0) {
        if (this.cap > this.d1max) { this.exhausted = true; break; }
        this.enumerate(this.cap, budget);
        this.cap++;
        const fresh = [...this.cands.values()].filter((c) => !this.attempted.has(c.key))
          .sort((a, b) => a.bound - b.bound || a.d1 - b.d1);
        for (const c of fresh) this.queue.push(c);
        if (this.queue.length === 0 && this.cap > this.d1max) { this.exhausted = true; break; }
        continue;
      }
      const c = this.queue.shift();
      this.attempted.add(c.key);
      if (this.best && c.bound >= this.best.length) continue;
      const limit = (this.best ? this.best.length - 1 : 21) - c.d1 + (c.d1 > 0 ? 1 : 0);
      if (limit < 0) continue;
      const sub = { left: Math.min(1500000, budget.left) };
      const before = budget.left;
      const p2 = phase2From(c.corn, c.edge, c.sp, limit, sub);
      budget.left -= Math.min(1500000, before) - sub.left;
      if (p2) {
        const merged = mergeSeq(c.stack, p2);
        if (!this.best || merged.length < this.best.length) { this.best = merged; improved = true; }
      }
    }
    return improved;
  }
}

// Solve one cube against the set-shared pool {left}. cubesLeft counts
// this cube plus the ones still unsolved after it. Improvement passes
// alternate over the 6 variants in bounded slices so no single
// variant's enumeration can starve the others.
function solveCube9(facelets, setBudget, cubesLeft = 1) {
  const variants = buildVariants4(facelets);
  const share = Math.max(6000000, Math.min(60000000, Math.floor(setBudget.left / Math.max(1, cubesLeft))));
  const budget = { left: Math.min(share, setBudget.left) };
  const startLeft = budget.left;
  let best = searchTarget(variants[0].cubie, 22, budget);
  if (!best && budget.left > 1000000) best = searchTarget(variants[0].cubie, 25, budget);
  if (best) {
    const searches = variants.map((v, i) => {
      const vs = new VariantSearch(v.cubie);
      if (i === 0) vs.best = best;
      return vs;
    });
    let active = true;
    while (budget.left > 0 && active) {
      active = false;
      for (let i = 0; i < variants.length && budget.left > 0; i++) {
        const vs = searches[i];
        if (vs.exhausted) continue;
        active = true;
        const slice = { left: Math.min(4000000, budget.left) };
        const improved = vs.run(slice);
        budget.left -= Math.min(4000000, budget.left) - slice.left;
        if (improved && vs.best) {
          const u = variants[i].unmap(vs.best);
          if (u.length < best.length) best = u;
        }
      }
    }
  }
  setBudget.left -= startLeft - budget.left;
  return best;
}

function verify(facelets, moves) {
  let q = fromFacelets(facelets);
  for (const m of moves) q = applyMove(q, m);
  return toFacelets(q) === 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';
}

// ---------- entry point ----------
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const IN_DIR = process.env.MAKEFUN_INPUT_DIR ?? "/input";
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const ids = readdirSync(IN_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();
const setBudget = { left: 200000000 };
ids.forEach((id, i) => {
  const facelets = readFileSync(join(IN_DIR, id, "cube.txt"), "utf8").trim();
  const sol = solveCube9(facelets, setBudget, ids.length - i);
  mkdirSync(join(OUT_DIR, id), { recursive: true });
  writeFileSync(join(OUT_DIR, id, "solution.txt"), sol ? sol.map(moveName).join(" ") : "");
});
