// 一般闊葉樹（橡樹 / 楓樹那類蓬鬆的樹冠）：一個大的主枝團，周圍幾個大小、位置都不規則的枝團，樹冠略歪、輪廓左右不對稱
function broadleaf(g, w, h, pal, seed) {
  const rand = prng(seed);
  shadow(g, w * 0.56, h * 0.92, w * 0.36, h * 0.06);
  const cx = w * 0.5, cy = h * 0.42, R = w * 0.35, lean = (rand() - 0.5) * R * 0.3;
  trunk(g, cx, h * 0.55, h * 0.92, w * 0.05, BARK);
  g.strokeStyle = rgba(shadeC(BARK, -0.3)); g.lineWidth = w * 0.035;
  g.beginPath(); g.moveTo(cx, h * 0.7); g.quadraticCurveTo(cx - w * 0.04, h * 0.58, cx - w * 0.15 + lean * 0.3, h * 0.5);
  g.moveTo(cx, h * 0.66); g.quadraticCurveTo(cx + w * 0.05, h * 0.56, cx + w * 0.13 + lean * 0.3, h * 0.47); g.stroke();
  const L = [[cx + lean * 0.4, cy, R * (0.55 + rand() * 0.1), pickW(rand, pal.slice(0, 2))]];
  const n = 4 + ((rand() * 3) | 0);
  let a = rand() * PI2;
  for (let i = 0; i < n; i++) {
    a += (PI2 / n) * (0.55 + rand() * 0.9);
    const d = R * (0.36 + rand() * 0.24), up = Math.sin(a) < 0 ? 1 : 0.75;
    L.push([cx + lean * (0.4 + 0.5 * -Math.sin(a)) + Math.cos(a) * d, cy + Math.sin(a) * d * 0.78 * up - R * 0.04, R * (0.3 + rand() * 0.2), pickW(rand, pal)]);
  }
  canopy(g, w, h, L, seed);
}
