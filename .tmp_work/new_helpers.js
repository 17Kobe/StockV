// 平滑的封閉曲線（以各點為控制點、經過相鄰兩點的中點）：雪團這類圓鈍、不規則的形狀
function lumpy(g, pts) {
  const n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const m = mid(pts[n - 1], pts[0]);
  g.beginPath(); g.moveTo(m[0], m[1]);
  for (let i = 0; i < n; i++) { const p = pts[i], m2 = mid(p, pts[(i + 1) % n]); g.quadraticCurveTo(p[0], p[1], m2[0], m2[1]); }
  g.closePath();
}
// 一撮葉叢：邊緣是一圈往外鼓、大小不一的小弧（花椰菜狀），不是正圓
function clump(g, x, y, r, rand, asp) {
  const n = 5 + ((rand() * 3) | 0), a0 = rand() * PI2, P = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + (rand() - 0.5) * 0.6) / n) * PI2, d = r * (0.7 + rand() * 0.22);
    P.push([x + Math.cos(a) * d, y + Math.sin(a) * d * asp]);
  }
  g.beginPath(); g.moveTo(P[0][0], P[0][1]);
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], k = 1.22 + rand() * 0.3;
    g.quadraticCurveTo(x + ((a[0] + b[0]) / 2 - x) * k, y + ((a[1] + b[1]) / 2 - y) * k, b[0], b[1]);
  }
  g.closePath();
}
