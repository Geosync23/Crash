/* Somebody who sits or stands about is not a statue: now and then they look round, out of the window, at the neighbour, down at their hands. Only the
   head moves, only in the picture, and only as a function of time, so that a replay shows the same.
     glance(D, o, c, t, n)    D, o: the row of the head in the table of places; c: the head (p, q, jb as in src/jet/people.js); t: seconds; n: whose */
const { sin, cos, floor } = Math, hash = n => { const x = sin(n * 91.7 + 47.3) * 43758.5453; return x - floor(x); }, ease = u => u * u * (3 - 2 * u);
const at = (k, n) => { const u = hash(k * 7.3 + n * 13.1); return u < .45 ? [.10 * (hash(k + n) - .5), -.02] : u < .62 ? [.95, 0] : u < .79 ? [-.95, 0] : u < .9 ? [.35 * (hash(k * 3 + n) - .5), -.34] : [.5 * (hash(k * 5 + n) - .5), .06]; };
export function glance(D, o, c, t, n) {
  const T = 4.5 + 5 * hash(n), s = t / T + hash(n + 9) * 50, k = floor(s), f = (s - k) * T, u = f < .9 ? ease(f / .9) : 1, A = at(k - 1, n), B = at(k, n), y = (A[0] + (B[0] - A[0]) * u) / 2, z = (A[1] + (B[1] - A[1]) * u + .012 * sin(t * 1.5 + n)) / 2, sy = sin(y), cy = cos(y), sz = sin(z), cz = cos(z), a = sy * sz, b = sy * cz, d = cy * sz, e = cy * cz, x0 = D[o + 4], y0 = D[o + 5], z0 = D[o + 6], w0 = D[o + 7], x = w0 * a + x0 * e + y0 * d - z0 * b, q = w0 * b - x0 * d + y0 * e + z0 * a, r = w0 * d + x0 * b - y0 * a + z0 * e, w = w0 * e - x0 * a - y0 * b - z0 * d, [i, j, l] = c.jb;
  const g = (X, Y, Z, W, k) => { const p = 2 * (Y * l - Z * j), m = 2 * (Z * i - X * l), h = 2 * (X * j - Y * i); return k === 0 ? i + W * p + Y * h - Z * m : k === 1 ? j + W * m + Z * p - X * h : l + W * h + X * m - Y * p; }; for (let m = 0; m < 3; m++) D[o + m] += g(x0, y0, z0, w0, m) - g(x, q, r, w, m); D[o + 4] = x; D[o + 5] = q; D[o + 6] = r; D[o + 7] = w;
}
