// A small software renderer: every creature is a pile of ellipsoids, lit by one sun, then cut down to a few tones per material.
// That gives pixel art with real volume, and lets a boss turn, blink, chew and frown at any angle.
const PX = (() => {
  const M = Math, hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), RAMP = {}, cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.g = c.getContext('2d'); c.g.imageSmoothingEnabled = false; return c; };
  const ramp = (n, ...c) => RAMP[n] = c.map(hex);                         // dark to light
  // matrix stack
  let m, st, parts; const begin = () => { m = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; st = []; parts = []; };
  const push = () => st.push(m.slice()), pop = () => { m = st.pop(); }, mul = r => { const a = m, o = a.slice(); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * r[j] + a[i * 3 + 1] * r[3 + j] + a[i * 3 + 2] * r[6 + j]; m = o; };
  const T = (x, y, z) => { const a = m; a[9] += a[0] * x + a[1] * y + a[2] * z; a[10] += a[3] * x + a[4] * y + a[5] * z; a[11] += a[6] * x + a[7] * y + a[8] * z; };
  const RX = t => { const c = M.cos(t), s = M.sin(t); mul([1, 0, 0, 0, c, -s, 0, s, c]); }, RY = t => { const c = M.cos(t), s = M.sin(t); mul([c, 0, s, 0, 1, 0, -s, 0, c]); }, RZ = t => { const c = M.cos(t), s = M.sin(t); mul([c, -s, 0, s, c, 0, 0, 0, 1]); }, SC = (x, y = x, z = x) => mul([x, 0, 0, 0, y, 0, 0, 0, z]);
  const E = (rx, ry, rz, pal, o) => parts.push({ m: m.slice(), r: [rx, ry, rz], pal, o: o || {} });
  const at = (x, y, z, rx, ry, rz, pal, o) => { push(); T(x, y, z); if (o?.rx) RX(o.rx); if (o?.ry) RY(o.ry); if (o?.rz) RZ(o.rz); E(rx, ry, rz, pal, o); pop(); };
  const limb = (a, b, ra, rb, pal, o, n) => { const d = M.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); n = n || M.max(2, M.ceil(d / (M.min(ra, rb) * .8 + .3))); for (let i = 0; i <= n; i++) { const k = i / n, r = ra + (rb - ra) * k; at(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, r, r, r, pal, o); } };
  // one long ellipsoid laid from a to b: sleek locks, quills, claws and muscles
  const rod = (a, b, ra, rb, pal, o, over = 0) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], d = M.hypot(dx, dy, dz) || 1e-3, e = [dx / d, dy / d, dz / d]; let u = M.abs(e[1]) < .9 ? [-e[2], 0, e[0]] : [1, 0, 0]; let q = u[0] * e[0] + u[1] * e[1] + u[2] * e[2]; u = [u[0] - q * e[0], u[1] - q * e[1], u[2] - q * e[2]]; q = M.hypot(...u); u = u.map(v => v / q); const v = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]]; push(); T((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); mul([u[0], e[0], v[0], u[1], e[1], v[1], u[2], e[2], v[2]]); E(ra, d / 2 + over, ra, pal, o); pop(); };
  const bone = (a, b, ra, rb, pal, o) => { const d = M.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = M.max(1, M.min(4, M.round(d / (ra + rb) * 1.5))), P = k => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; for (let i = 0; i < n; i++) { const r = ra + (rb - ra) * (n > 1 ? i / (n - 1) : .5); rod(P(i / n), P((i + 1) / n), r, r, pal, o, r * .75); } };
  const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16 - .47), h2 = (a, b) => { const s = M.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - M.floor(s); };
  const L = [-.46, .74, .49], CP = M.cos(.56), SP = M.sin(.56);           // sun, camera pitch
  let N = 0, Z, I, F; const buf = (w, h) => { const n = w * h; if (n > N) { N = n; Z = new Float32Array(n); I = new Int16Array(n); F = new Uint16Array(n); } Z.fill(-1e9, 0, n); I.fill(-1, 0, n); }; const names = [], nid = {}, pid = p => nid[p] ?? (nid[p] = names.push(p) - 1);
  // c: target canvas, (ox, oy): where the ground point sits on it. First pass finds what is in front, second pass paints only that.
  function render(c, ox, oy, yaw = 0, opt = {}) {
    const w = c.width, h = c.height, sk = opt.k || 1; buf(w, h); const cy = M.cos(yaw), sy = M.sin(yaw), img = c.img || (c.img = c.g.createImageData(w, h)), d = img.data, u32 = c.u32 || (c.u32 = new Uint32Array(d.buffer)); u32.fill(0); const heat = opt.heat ?? .35, em = opt.em ? (c.em || (c.em = cv(w, h))) : null; let ed, any = 0; if (em) { ed = em.img || (em.img = em.g.createImageData(w, h)); new Uint32Array(ed.data.buffer).fill(0); ed = ed.data; }
    let X0 = w, X1 = 0, Y0 = h, Y1 = 0;
    for (let pi = 0; pi < parts.length; pi++) {
      const p = parts[pi], a = p.m, r = p.r, o = p.o, B = [0, 0, 0, 0, 0, 0, 0, 0, 0], C = [0, 0, 0];
      for (let j = 0; j < 4; j++) { const q = j < 3 ? r[j] : 1, i0 = j < 3 ? j : 9, x0 = j < 3 ? a[j] : a[9], y0 = j < 3 ? a[3 + j] : a[10], z0 = j < 3 ? a[6 + j] : a[11], x = x0 * cy + z0 * sy, z = -x0 * sy + z0 * cy, u = y0 * CP - z * SP, e = y0 * SP + z * CP; if (j < 3) { B[j] = x * q * sk; B[3 + j] = u * q * sk; B[6 + j] = e * q * sk; } else { C[0] = x * sk; C[1] = u * sk; C[2] = e * sk; } }
      const s11 = B[0] ** 2 + B[1] ** 2 + B[2] ** 2, s12 = B[0] * B[3] + B[1] * B[4] + B[2] * B[5], s13 = B[0] * B[6] + B[1] * B[7] + B[2] * B[8], s22 = B[3] ** 2 + B[4] ** 2 + B[5] ** 2, s23 = B[3] * B[6] + B[4] * B[7] + B[5] * B[8], s33 = B[6] ** 2 + B[7] ** 2 + B[8] ** 2;
      const c11 = s22 * s33 - s23 * s23, c12 = s13 * s23 - s12 * s33, c13 = s12 * s23 - s13 * s22, det = s11 * c11 + s12 * c12 + s13 * c13; if (!(M.abs(det) > 1e-9)) continue; const q11 = c11 / det, q12 = c12 / det, q13 = c13 / det, q22 = (s11 * s33 - s13 * s13) / det, q23 = (s12 * s13 - s11 * s23) / det, q33 = (s11 * s22 - s12 * s12) / det;
      const b = B, D = b[0] * (b[4] * b[8] - b[5] * b[7]) - b[1] * (b[3] * b[8] - b[5] * b[6]) + b[2] * (b[3] * b[7] - b[4] * b[6]);
      const Q = p.Q = [q11, q12, q13, q22, q23, q33, (b[4] * b[8] - b[5] * b[7]) / D, (b[2] * b[7] - b[1] * b[8]) / D, (b[1] * b[5] - b[2] * b[4]) / D, (b[5] * b[6] - b[3] * b[8]) / D, (b[0] * b[8] - b[2] * b[6]) / D, (b[2] * b[3] - b[0] * b[5]) / D, (b[3] * b[7] - b[4] * b[6]) / D, (b[1] * b[6] - b[0] * b[7]) / D, (b[0] * b[4] - b[1] * b[3]) / D, ox + C[0], oy - C[1], C[2]];
      const bias = (o.bias || 0) * sk, face = o.face, eu = M.sqrt(s22), y0 = M.max(0, M.floor(Q[16] - eu)), y1 = M.min(h - 1, M.ceil(Q[16] + eu)), A = q13 * q13 - q33 * q11; if (A >= 0) continue; if (y0 < Y0) Y0 = y0; if (y1 > Y1) Y1 = y1;
      for (let y = y0; y <= y1; y++) { const du = Q[16] - y - .5, H = (q13 * q23 - q33 * q12) * du, G = (q23 * q23 - q33 * q22) * du * du + q33, disc = H * H - A * G; if (disc < 0) continue; const sq = M.sqrt(disc), xa = (-H + sq) / A, xb = (-H - sq) / A, x0 = M.max(0, M.ceil(Q[15] + xa - .5)), x1 = M.min(w - 1, M.floor(Q[15] + xb - .5)); if (x0 < X0) X0 = x0; if (x1 > X1) X1 = x1;
        for (let x = x0, k = y * w + x0; x <= x1; x++, k++) { const dx = x + .5 - Q[15], ds = A * dx * dx + 2 * H * dx + G, dd = (-(q13 * dx + q23 * du) + M.sqrt(ds > 0 ? ds : 0)) / q33, z = C[2] + dd + bias; if (z <= Z[k]) continue; let f = 0; if (face) { const q = face(Q[6] * dx + Q[7] * du + Q[8] * dd, Q[9] * dx + Q[10] * du + Q[11] * dd, Q[12] * dx + Q[13] * du + Q[14] * dd); if (q === 0) continue; if (q !== 1) f = 1 + pid(q[0]) * 8 + q[1]; } Z[k] = z; I[k] = pi; F[k] = f; } }
    }
    c.bb = [X0, Y0, X1, Y1]; const warm = opt.warm ?? 1;
    for (let y = Y0; y <= Y1; y++) for (let x = X0, k = y * w + X0; x <= X1; x++, k++) {
      const pi = I[k]; if (pi < 0) continue; const q = k * 4, p = parts[pi], o = p.o, Q = p.Q, f = F[k], z0 = Z[k]; let R, G, B, glow = 0;
      if (f) { const n = names[(f - 1) >> 3], rm = RAMP[n], c0 = rm[M.min(rm.length - 1, (f - 1) & 7)]; R = c0[0]; G = c0[1]; B = c0[2]; if (rm.em) glow = 1; }
      else {
        const rm = RAMP[p.pal], dx = x + .5 - Q[15], du = Q[16] - y - .5, dd = z0 - Q[17] - (o.bias || 0) * sk, lx = Q[6] * dx + Q[7] * du + Q[8] * dd, ly = Q[9] * dx + Q[10] * du + Q[11] * dd, lz = Q[12] * dx + Q[13] * du + Q[14] * dd;
        let nx = Q[0] * dx + Q[1] * du + Q[2] * dd, nu = Q[1] * dx + Q[3] * du + Q[4] * dd, nd = Q[2] * dx + Q[4] * du + Q[5] * dd; const nl = 1 / M.sqrt(nx * nx + nu * nu + nd * nd); nx *= nl; nu *= nl; nd *= nl; const tex = o.tex, ts = o.ts || 1; let add = 0;
        if (tex === 1) { const an = M.floor(M.atan2(lx, lz) * p.r[0] * 1.5 * ts), s = h2(an, M.floor(ly * p.r[1] * .42 + h2(an, 3) * 3)), t = h2(an * 3 + 1, M.floor(ly * p.r[1] * .9)); add = (s - .5) * .3 + (t - .5) * .14; if (opt.hd) { const a2 = M.floor(M.atan2(lx, lz) * p.r[0] * 4.6 * ts + ly * 2), q = h2(a2, M.floor(ly * p.r[1] * .55 + h2(a2, 7) * 4)); add = add * .72 + (q - .5) * .34; } }
        else if (tex === 2) { const v = ly * 5 * ts, r0 = M.floor(v), u = M.atan2(lx, lz) * 4 * ts + (r0 & 1) * .5, fr = v - r0, fu = u - M.floor(u) - .5; add = fr < .22 + fu * fu * 1.6 ? -.26 : .05; }
        else if (tex === 3) add = (h2(M.floor(lx * 6 * ts), M.floor(ly * 6 * ts) + M.floor(lz * 5) * 7) - .5) * (opt.hd ? .24 : .42) + (opt.hd ? (h2(M.floor(lx * 15 * ts), M.floor(ly * 15 * ts) + M.floor(lz * 12) * 7) - .5) * .26 : 0);
        else if (tex === 4) add = M.sin(ly * 9 * ts) > .2 ? -.16 : .05;
        if (o.ck && heat > 0) { const X = lx * p.r[0] * .34 + pi, Y = ly * p.r[1] * .34, Zz = lz * p.r[2] * .34, s = M.sin(X + 1.7 * M.sin(Y * 1.3 + Zz)) + M.sin(Y * 1.5 + 1.4 * M.sin(Zz * 1.2 + X * .6)); if (M.abs(s) < .05 + heat * .16) { const e = RAMP[o.ck], t = M.abs(s) / (.05 + heat * .16), c0 = e[M.max(0, M.min(e.length - 1, (1 - t) * e.length * (.5 + heat * .7) | 0))]; R = c0[0]; G = c0[1]; B = c0[2]; glow = heat > .2 ? .8 : .4; } }
        if (!glow) {
          const l = nx * L[0] + nu * L[1] + nd * L[2], wy = ((oy - y) * CP + z0 * SP) / sk; let v = .41 + l * .5 + add * 1.15 + (o.li || 0) - .2 * M.exp(-M.max(0, wy) / 9), e = 0;
          if (!o.soft) { if (x && Z[k - 1] - z0 > 2.4 * sk || x < w - 1 && Z[k + 1] - z0 > 2.4 * sk || y && Z[k - w] - z0 > 2.4 * sk) e = .2; else if (y < h - 1 && Z[k + w] - z0 > 3.2 * sk) e = .22; } v -= e;
          const n = rm.length, ST = opt.hd ? 9 : 3, sub = n * ST, t = M.max(0, M.min(sub - 1, M.floor(v * sub + B4[(y & 3) * 4 + (x & 3)] * .9))) / ST, i0 = M.min(n - 1, t | 0), i1 = M.min(n - 1, i0 + 1), fr = t - i0, c0 = rm[i0], c1 = rm[i1]; R = c0[0] + (c1[0] - c0[0]) * fr; G = c0[1] + (c1[1] - c0[1]) * fr; B = c0[2] + (c1[2] - c0[2]) * fr;
          if (rm.em) glow = 1; else { const s = M.max(-1, M.min(1, (v - .46) * 2.6)) * warm; if (s < 0) { R *= 1 + s * .36; G *= 1 + s * .3; B *= 1 + s * .1; } else { R = R * (1 + s * .16) + s * 10; G *= 1 + s * .05; B *= 1 - s * .18; }
            const tl = (x === 0 || I[k - 1] < 0) || (y === 0 || I[k - w] < 0), br = (x === w - 1 || I[k + 1] < 0) || (y === h - 1 || I[k + w] < 0); if (tl && nx < .35 && nu > -.3) { R += (255 - R) * .5; G += (206 - G) * .46; B += (120 - B) * .3; } else if (br) { R *= .5; G *= .46; B *= .62; } } }
      }
      d[q] = R; d[q + 1] = G; d[q + 2] = B; d[q + 3] = 255; if (glow && em) { any = 1; ed[q] = R; ed[q + 1] = G; ed[q + 2] = B; ed[q + 3] = 255 * glow; }
    }
    if (opt.flash) for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { d[i] += (255 - d[i]) * opt.flash; d[i + 1] += (255 - d[i + 1]) * opt.flash; d[i + 2] += (255 - d[i + 2]) * opt.flash; }
    if (opt.tint) { const t = opt.tint; for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { d[i] = M.min(255, d[i] * t[0]); d[i + 1] *= t[1]; d[i + 2] *= t[2]; } }
    c.g.putImageData(img, 0, 0); if (em) { em.g.putImageData(em.img, 0, 0); c.any = any; } return c;
  }
  const glowRamp = (n, ...c) => { ramp(n, ...c); RAMP[n].em = 1; };
  ramp('K', '#1d1626', '#2c2338', '#423650'); ramp('W', '#b9b5cc', '#e6e4ee', '#ffffff'); ramp('R', '#5c1028', '#8c1f38', '#b8354a'); ramp('P', '#d85a72', '#f38a94', '#ffb4b4'); ramp('I', '#ffb52e', '#ffd768');
  // ---- faces. Local axes of an eye or mouth: x across, y up, z out of the head
  // e: {up, lo, tilt, gx, gy, pr, st}   st: 0 open, 1 happy arc, 2 squeezed, 3 dizzy, 4 closed
  const eye = (lid, e, side, iris = 'I') => (x, y) => {
    x *= side; if (e.st === 3) { const r = M.hypot(x, y), a = M.atan2(y, x) + e.t * 6 * side; return (r * 9 + a) % 6.283 > 3.1 || r < .12 ? ['K', 0] : ['W', 2]; }
    if (e.st === 1) { const q = y - (.42 - x * x * .95); return M.abs(q) < .2 ? ['K', 0] : [lid, 3]; } if (e.st === 2) { const q = M.abs(y) - (x + .75) * .55; return M.abs(q) < .22 && x < .8 ? ['K', 0] : [lid, 3]; } if (e.st === 4) return M.abs(y + .15 + x * x * .3) < .14 ? ['K', 0] : [lid, 3];
    const lim = e.up + e.tilt * x; if (y > lim) return y < lim + .2 ? ['K', 0] : [lid, y > lim + .5 ? 4 : 3]; if (y < e.lo) return [lid, 2]; const dx = x - e.gx * side, dy = y - e.gy, r = M.hypot(dx, dy); if (M.hypot(dx - .2 * side, dy - .24) < .17) return ['W', 2]; if (r < e.pr * .62) return ['K', 0]; if (r < e.pr) return [iris, dy > 0 ? 0 : 1]; return ['W', y > .45 ? 1 : 2];
  };
  const fire = (lid, e, side, col, sty) => (x, y) => {
    x *= side; const K = ['K', 0]; if (e.st === 3) { const r = M.hypot(x, y), a = M.atan2(y, x) + e.t * 6 * side; return r > .95 ? [lid, 1] : (r * 8 + a) % 6.283 > 3.5 ? [col, 2] : K; }
    if (e.st === 1) { const q = y - (.34 - x * x * .9); return M.abs(q) < .26 ? [col, q > 0 ? 3 : 1] : [lid, q > 0 ? 2 : 1]; } if (e.st === 2) { const q = M.abs(y) - (x + .75) * .5; return M.abs(q) < .24 && x < .85 ? [col, 2] : [lid, 1]; } if (e.st === 4) return M.abs(y + .15 + x * x * .3) < .15 ? K : [lid, 2];
    const lim = e.up * .95 + e.tilt * x; if (y > lim) return y < lim + .22 ? K : [lid, y > lim + .5 ? 3 : 2]; if (y < e.lo) return [lid, 1]; const dx = x - e.gx * side, dy = y - e.gy, r = M.hypot(dx, dy), R = .5 + e.pr * .62, hl = M.hypot(dx - .26 * side, dy - .3);
    if (sty === 'goat') { if (hl < .15) return [col, 3]; if (M.abs(dy) < .17 - M.abs(dx) * .06 && M.abs(dx) < .56) return K; return r < .5 ? [col, 2] : r < .84 ? [col, dy > .1 ? 0 : 1] : r < .95 ? K : ['W', 1]; }
    if (sty === 'manic') { const q = .2 + e.pr * .28; if (M.hypot(dx - .12 * side, dy - .14) < .1) return ['W', 2]; if (r < q * .62) return K; if (r < q) return [col, 1]; if (r < q + .07) return K; return ['W', y > .5 ? 0 : x < -.5 ? 1 : 2]; }
    if (sty === 'hex') { const v = y * 4.6, r0 = M.floor(v), u = x * 4 + (r0 & 1) * .5, fu = u - M.floor(u) - .5, fv = v - r0 - .5; if (fu * fu + fv * fv > .2) return K; const g = M.hypot((M.floor(u) + .5 - (r0 & 1) * .5) / 4 - dx + x, (r0 + .5) / 4.6 - dy + y), l = M.hypot(dx, dy); return [col, l < .3 ? 3 : l < .58 ? 2 : l < .88 ? 1 : 0]; }
    if (sty === 'slit') { if (M.abs(y + .04) > .62 * (1 - x * x * .62) + .06) return [lid, y > 0 ? 2 : 1]; if (M.abs(y + .04) > .62 * (1 - x * x * .62) - .06) return K; if (hl < .13) return [col, 3]; if (M.abs(dx) < .13 - M.abs(dy) * .1) return K; return [col, r < .34 ? 3 : r < .62 ? 2 : 1]; }
    if (sty === 'storm') { if (hl < .14) return ['W', 2]; if (r < .24) return K; if (r > .93) return K; return [col, ((r * 5.2 - e.t * 1.6) % 1 + 1) % 1 < .36 ? 0 : r < .55 ? 3 : 2]; }
    if (sty === 'dot') { if (M.hypot(dx - .3 * side, dy - .36) < .26) return ['W', 2]; if (M.hypot(dx + .3 * side, dy + .38) < .13) return ['W', 1]; return dy < -.35 && r > .5 ? [col, 0] : K; }
    if (sty === 'tide') { if (hl < .15) return ['W', 2]; if (r > .9) return K; if (M.hypot(dx / .3, dy / .46) < 1) return K; return dy < -.06 + M.sin(x * 5 + e.t * 2.4) * .09 ? [col, dy < -.45 ? 1 : 3] : [col, r > .7 ? 0 : 1]; }
    if (sty === 'moon') { if (M.hypot(dx - .3 * side, dy - .34) < .15) return ['W', 2]; if (r > .94) return K; const q = .44 + (1 - e.pr) * -.1; if (M.hypot(dx - .17 * side, dy - .13) < q) return K; return [col, r > .8 ? 1 : r > .62 ? 2 : 3]; }
    if (sty === 'coal') return r < .4 ? [col, 3] : r < .7 ? [col, 2] : r < .95 ? [col, 1] : K; if (M.hypot(dx - .26 * side, dy - .3) < .17) return [col, 3]; if (M.abs(dx) < .07 + e.pr * .2 - M.abs(dy) * .12 && M.abs(dy) < R * .8) return K; if (r < R * .55) return [col, 3]; if (r < R) return [col, dy > .1 ? 1 : 2]; if (r < R + .16) return [col, 0]; return K;
  };
  // mouth on a muzzle: k smile(+)/frown(-), o open 0..1, teeth 0/1/2(clenched), wavy
  const mouth = f => (x, y, z) => { if (z < 0) return 0; const w = f.w || .8; if (M.abs(x) > w) return 0; const u = x / w, c = f.k * (u * u - .4) * .55 + (f.wv ? M.sin(u * 9 + f.t * 8) * .12 : 0) + (f.sk || 0) * u * .3, lo = c - f.o * (1 - u * u) * 1.1; if (f.o < .08) return M.abs(y - c) < .13 ? ['K', 0] : 0; if (y > c + .1 || y < lo - .1) return 0; if (y > c - .06 || y < lo + .06) return ['K', 0]; if (f.tz === 2) return M.abs(y - (c + lo) / 2) < .07 || M.abs(M.sin(u * 8)) < .22 ? ['K', 1] : ['W', 2]; if (f.tz && y > c - .3 && (M.abs(M.sin(u * 7)) > .35 + (c - y))) return ['W', 2]; if (y < lo + f.o * .42 && M.abs(u) < .6) return ['P', 1]; return ['R', 0]; };
  // only the part that changed is handed on: this picture and the one it replaces
  const cut = (c, old) => { const b = c.bb, W = c.width, x0 = M.max(0, M.min(b[0], old ? old[0] : 1e9)) & ~1, y0 = M.max(0, M.min(b[1], old ? old[1] : 1e9)) & ~1, x1 = M.min(W - 1, M.max(b[2], old ? old[2] : 0)), y1 = M.min(c.height - 1, M.max(b[3], old ? old[3] : 0)), w = x1 - x0 + 1, h = y1 - y0 + 1, a = new Uint8Array(w * h * 4), d = c.img.data, e = c.any ? c.em.img.data : null; for (let y = 0; y < h; y++) { const s = ((y + y0) * W + x0) * 4; a.set(d.subarray(s, s + w * 4), y * w * 4); if (e) for (let x = 3; x < w * 4; x += 4) if (e[s + x] > 60) a[y * w * 4 + x] = 210; } return { a, r: [x0, y0, w, h], bb: b }; };
  return { cut, cv, ramp, glowRamp, fire, RAMP, begin, push, pop, T, RX, RY, RZ, SC, E, at, limb, rod, bone, render, eye, mouth, h2, get parts() { return parts; } };
})();
