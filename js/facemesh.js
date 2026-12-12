// Turns MediaPipe face landmarks into a textured face mesh description,
// and helpers for aligning the 2D crop. Pure functions, no three.js here.

// MediaPipe Face Mesh landmark indices
export const LM = {
  oval: [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109],
  // eyelids: upper[i] closes onto lower[i]; crease[i] follows halfway
  eyes: [
    { upper: [246, 161, 160, 159, 158, 157, 173], lower: [7, 163, 144, 145, 153, 154, 155], crease: [247, 30, 29, 27, 28, 56, 190] },
    { upper: [466, 388, 387, 386, 385, 384, 398], lower: [249, 390, 373, 374, 380, 381, 382], crease: [467, 260, 259, 257, 258, 286, 414] },
  ],
  brows: [70, 63, 105, 66, 107, 46, 53, 52, 65, 55, 300, 293, 334, 296, 336, 276, 283, 282, 295, 285],
  eyeCorners: [33, 133, 362, 263],
  cheeks: [205, 425],
  sideL: 234, sideR: 454, forehead: 10, chin: 152, lowerLipInner: 14, noseTip: 1,
};

// Bowyer–Watson Delaunay triangulation of 2D points [[x, y], ...]. Returns flat index array.
export function delaunay(P) {
  const n = P.length;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of P) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); }
  const dm = Math.max(maxX - minX, maxY - minY) || 1, mx = (minX + maxX) / 2, my = (minY + maxY) / 2;
  const pts = P.map(([x, y], i) => [x + Math.sin(i * 12.9898) * 1e-7, y + Math.cos(i * 78.233) * 1e-7]);
  pts.push([mx - 20 * dm, my - dm], [mx, my + 20 * dm], [mx + 20 * dm, my - dm]);
  const mk = (a, b, c) => {
    const [ax, ay] = pts[a], [bx, by] = pts[b], [cx, cy] = pts[c];
    const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)) || 1e-12;
    const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d;
    const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d;
    return { a, b, c, x: ux, y: uy, r2: (ax - ux) ** 2 + (ay - uy) ** 2 };
  };
  let tris = [mk(n, n + 1, n + 2)];
  for (let i = 0; i < n; i++) {
    const [px, py] = pts[i];
    const keep = [], edges = new Map();
    for (const t of tris) {
      if ((px - t.x) ** 2 + (py - t.y) ** 2 < t.r2) {
        for (const [u, v] of [[t.a, t.b], [t.b, t.c], [t.c, t.a]]) {
          const k = u < v ? u + ',' + v : v + ',' + u;
          const e = edges.get(k);
          edges.set(k, e ? null : [u, v]);
        }
      } else keep.push(t);
    }
    tris = keep;
    for (const e of edges.values()) if (e) tris.push(mk(e[0], e[1], i));
  }
  const out = [];
  for (const t of tris) if (t.a < n && t.b < n && t.c < n) out.push(t.a, t.b, t.c);
  return out;
}

// Crop a square around the face from the original image and express all landmarks in that crop.
// Returns { canvas, pts: [{u, v, z}], tris } with u, v in 0..1 (v pointing down) and z in the same units.
export function buildFaceMesh(img, lms, size = 1024) {
  const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
  const px = lms.map((p) => ({ x: p.x * W, y: p.y * H, z: p.z * W }));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const i of LM.oval) { const p = px[i]; x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  const side = Math.max(x1 - x0, y1 - y0) * 1.5, sx = (x0 + x1) / 2 - side / 2, sy = (y0 + y1) / 2 - side / 2;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  canvas.getContext('2d').drawImage(img, sx, sy, side, side, 0, 0, size, size);
  const pts = px.map((p) => ({ u: (p.x - sx) / side, v: (p.y - sy) / side, z: p.z / side }));
  const tris = delaunay(pts.map((p) => [p.u, p.v]));
  return { canvas, pts, tris };
}

// Eye centres in image pixels, for auto-aligning the 2D crop
export function eyeCentres(img, lms) {
  const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
  const [a, b, c, d] = LM.eyeCorners.map((i) => lms[i]);
  return { l: { x: ((a.x + b.x) / 2) * W, y: ((a.y + b.y) / 2) * H }, r: { x: ((c.x + d.x) / 2) * W, y: ((c.y + d.y) / 2) * H } };
}
