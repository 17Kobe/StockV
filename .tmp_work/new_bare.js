// 落葉後的枝幹：遞迴分枝，每段微微彎曲、越分越細、略往上長，枝梢再分出細細的小枝；
// 枝梢外圍一層淡淡的灰紫色細枝霧（冬天遠看落葉林的樣子），縮小到地圖上才看得出是一棵樹。
// snow：較平的枝條上緣、枝椏分叉處積雪，樹下一片不規則的雪
function bareTree(g, w, h, snow, seed) {
  const rand = prng(seed);
  shadow(g, w * 0.56, h * 0.92, w * 0.32, h * 0.05);
  const segs = [];
  const grow = (x, y, a, len, lw, d) => {
    const a2 = clamp(a + (rand() - 0.5) * 0.45, -Math.PI + 0.4, -0.4);
    let x2 = x + Math.cos(a2) * len;
    const y2 = y + Math.sin(a2) * len;
    x2 = clamp(x2, w * 0.08, w * 0.92);
    segs.push([x, y, x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.5, x2, y2, lw, d]);
    if (!d) return;
    const n = d >= 4 ? 2 : 2 + (rand() < 0.4 ? 1 : 0), spread = 0.4 + rand() * 0.3;
    for (let k = 0; k < n; k++) {
      let na = a2 + (k - (n - 1) / 2) * spread * (0.7 + rand() * 0.6) + (rand() - 0.5) * 0.3;
      na += (-Math.PI / 2 - na) * 0.12;
      grow(x2, y2, na, len * (0.6 + rand() * 0.2), lw * (0.58 + rand() * 0.12), d - 1);
    }
  };
  grow(w * 0.5, h * 0.92, -Math.PI / 2 + (rand() - 0.5) * 0.16, h * 0.24, w * 0.085, 5);
  const col = [104, 80, 64];
  // 細枝霧
  for (const [, , , , x1, y1, , d] of segs) {
    if (d > 1) continue;
    g.fillStyle = snow ? 'rgba(132,116,118,0.14)' : 'rgba(112,88,92,0.2)';
    g.beginPath(); g.ellipse(x1, y1 + h * 0.01, w * (0.05 + rand() * 0.04), h * (0.035 + rand() * 0.03), 0, 0, PI2); g.fill();
  }
  const seg = (s, o, lw) => { g.lineWidth = lw; g.beginPath(); g.moveTo(s[0] + o, s[1]); g.quadraticCurveTo(s[2] + o, s[3], s[4] + o, s[5]); g.stroke(); };
  g.strokeStyle = rgba(shadeC(col, -0.25));
  for (const s of segs) seg(s, 0, Math.max(s[6], w * 0.008));
  // 枝梢的小細枝
  g.lineWidth = w * 0.007;
  for (const s of segs) {
    if (s[7]) continue;
    for (let k = 0; k < 2; k++) {
      const a = -Math.PI / 2 + (rand() - 0.5) * 2.2, l = h * (0.025 + rand() * 0.03);
      g.beginPath(); g.moveTo(s[4], s[5]); g.lineTo(s[4] + Math.cos(a) * l, s[5] + Math.sin(a) * l); g.stroke();
    }
  }
  g.strokeStyle = rgba(shadeC(col, 0.3));
  for (const s of segs) if (s[6] > w * 0.016) seg(s, -s[6] * 0.22, s[6] * 0.4);
  if (!snow) return;
  g.strokeStyle = '#f5f9ff';
  for (const s of segs) {
    const dx = Math.abs(s[4] - s[0]), dy = Math.abs(s[5] - s[1]);
    if (s[7] === 5 || dx < dy * 0.45 || rand() < 0.2) continue;
    g.lineWidth = s[6] * 0.55 + w * 0.01;
    g.beginPath(); g.moveTo(s[0], s[1] - s[6] * 0.45); g.quadraticCurveTo(s[2], s[3] - s[6] * 0.45, s[4], s[5] - s[6] * 0.45); g.stroke();
  }
  g.fillStyle = '#f5f9ff';
  for (const s of segs) if (s[7] >= 2 && s[7] < 5 && rand() < 0.6) { g.beginPath(); g.ellipse(s[4], s[5] - s[6] * 0.3, s[6] * 0.9, s[6] * 0.55, 0, 0, PI2); g.fill(); }
  const P = [];
  for (let k = 0; k < 9; k++) { const a = (k / 9) * PI2; P.push([w * 0.5 + Math.cos(a) * w * (0.24 + rand() * 0.1), h * 0.905 + Math.sin(a) * h * (0.035 + rand() * 0.02)]); }
  g.fillStyle = 'rgba(176,196,220,0.9)'; lumpy(g, P.map((p) => [p[0] + w * 0.02, p[1] + h * 0.008])); g.fill();
  g.fillStyle = '#f5f9ff'; lumpy(g, P); g.fill();
}
