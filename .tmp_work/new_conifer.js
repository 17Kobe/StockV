// 針葉樹：一根略歪的主幹上，左右各十來叢往外伸、末端下垂的枝叢（高度、長短、下垂量、間距都不規則，左右不對齊），
// 再夾幾叢長在正面的短枝叢，打斷中線。每叢的下緣是幾撮參差下垂的針葉；由下往上畫，上面的枝叢蓋住下面枝叢的根部，
// 並在下面的枝叢上投一道陰影——看起來是一層層自然垂下的枝葉，不是幾何的鋸齒三角形。光源在左上：左側、上緣受光，右側背光。
// o.snow：雪一團團堆在枝叢上緣（受光那側白、背光那側偏藍灰），每棵積雪量不同；上面的枝叢會蓋住下面枝叢的雪，看起來是積在枝間
// o.full：整棵被雪埋住，每叢上緣都是厚厚的雪，只從枝叢下緣、枝縫露出深綠
function conifer(g, w, h, o) {
  const rand = prng(o.seed), rs = prng(o.seed * 7 + 3);
  const c = newCanvas(w, h), q = c.getContext('2d');
  q.lineJoin = 'round'; q.lineCap = 'round';
  shadow(g, w * 0.58, h * 0.93, w * 0.34, h * 0.05);
  trunk(g, w * 0.5, h * 0.7, h * 0.93, w * 0.045, BARK);
  const col = shadeC(o.col, (rand() - 0.5) * 0.16);
  const top = h * o.top, bot = h * 0.85, H = bot - top;
  const lean = (rand() - 0.5) * w * 0.08, ph = [rand() * 9, rand() * 9, rand() * 9, rand() * 9];
  const xAt = (t) => w * 0.5 + lean * Math.pow(1 - t, 1.6);
  const yAt = (t) => top + t * H;
  // 兩側的輪廓各自有低頻起伏：不是筆直的三角形，一側鼓、一側凹
  const hwAt = (t, s) => w * o.hw * Math.pow(t, 0.88) * (1 + 0.14 * Math.sin(t * 10 + ph[s < 0 ? 0 : 1]) + 0.08 * Math.sin(t * 21 + ph[s < 0 ? 2 : 3]));
  const qpt = (a, b, cc, u) => { const v = 1 - u; return [v * v * a[0] + 2 * v * u * b[0] + u * u * cc[0], v * v * a[1] + 2 * v * u * b[1] + u * u * cc[1]]; };

  const sprays = [];
  const mkSpray = (s, t, f, front) => {
    const hw = hwAt(t, s), x0 = xAt(t), y0 = yAt(t);
    const L = Math.max(hw * f * (0.78 + rand() * 0.38), w * 0.05);
    const root = [x0 + s * (front ? hw * rand() * 0.35 : hw * 0.06), y0 + (front ? H * 0.02 : 0)];
    const dr = L * o.droop * (0.5 + rand() * 0.9) * (0.45 + t * 0.75);
    const th = H * (0.042 + rand() * 0.03) * (0.75 + t * 0.55) * (front ? 0.8 : 1);
    const tip = [root[0] + s * L, root[1] + dr];
    const up = [root[0] + s * L * (0.42 + rand() * 0.18), root[1] - L * (0.04 + rand() * 0.1) + dr * 0.15];
    const base = [x0 - s * w * 0.012, root[1] + th];
    // 下緣：從枝梢往回到樹幹，幾撮下垂的針葉，長短、間距都不一樣
    const m = 2 + ((rand() * 3) | 0) + (L > w * 0.2 ? 1 : 0), low = [];
    let prev = tip;
    for (let j = 1; j <= m; j++) {
      const u = Math.min(1, (j + rand() * 0.4 - 0.2) / m);
      const b = [tip[0] + (base[0] - tip[0]) * u, tip[1] + (base[1] - tip[1]) * u + Math.sin(u * Math.PI) * th * 0.35];
      const tl = th * (0.3 + rand() * 0.55) * (1 - u * 0.45);
      low.push([(prev[0] + b[0]) / 2 + s * tl * 0.3, (prev[1] + b[1]) / 2 + tl], b);
      prev = b;
    }
    const lit = clamp(-((root[0] + tip[0]) / 2 - xAt(t)) / (w * o.hw) * 0.55, -0.45, 0.45) - 0.04;
    sprays.push({ s, t, L, root, up, tip, low, th, lit, front, col: shadeC(col, (rand() - 0.5) * 0.12) });
  };
  for (const s of [-1, 1]) {
    let t = 0.05 + rand() * 0.04;
    while (t < 0.98) {
      mkSpray(s, t, 1, false);
      t += (0.055 + rand() * 0.075) * o.gap;
    }
  }
  for (let k = 0; k < o.front; k++) mkSpray(rand() < 0.5 ? -1 : 1, 0.25 + rand() * 0.7, 0.3 + rand() * 0.35, true);
  // 由下往上畫（同高度時正面的短枝叢後畫）
  sprays.sort((a, b) => b.t - a.t + (a.front ? 0.02 : 0) - (b.front ? 0.02 : 0));

  const path = (sp, dx, dy) => {
    q.beginPath(); q.moveTo(sp.root[0] + dx, sp.root[1] + dy);
    q.quadraticCurveTo(sp.up[0] + dx, sp.up[1] + dy, sp.tip[0] + dx, sp.tip[1] + dy);
    for (const p of sp.low) q.lineTo(p[0] + dx, p[1] + dy);
    q.closePath();
  };
  // 樹心：窄而深的錐形，填住枝叢之間的空隙
  const core = [[xAt(0), top]];
  for (let k = 1; k <= 6; k++) core.push([xAt(k / 6) - hwAt(k / 6, -1) * 0.5, yAt(k / 6)]);
  for (let k = 6; k >= 1; k--) core.push([xAt(k / 6) + hwAt(k / 6, 1) * 0.5, yAt(k / 6)]);
  poly(q, core); q.fillStyle = rgba(shadeC(col, -0.5)); q.fill();

  const snowy = o.snow || o.full, amt = o.full ? 1 : 0.35 + rs() * 0.6;
  const snowCol = (l, k) => rgba(mixc([252, 254, 255], [168, 190, 216], clamp(0.32 - l * 1.3 + k, 0, 1)));
  const snowOn = (sp) => {
    const f0 = o.full ? 0 : rs() * 0.3, f1 = o.full ? 1.02 : 0.62 + rs() * 0.38, n = 6;
    const T0 = sp.th * (o.full ? 1.15 : 0.45 + amt * 0.6) * (0.75 + rs() * 0.5);
    const tp = [], lo = [];
    for (let i = 0; i <= n; i++) {
      const u = f0 + ((f1 - f0) * i) / n, p = qpt(sp.root, sp.up, sp.tip, Math.min(u, 1)), hump = Math.sin(Math.PI * (0.15 + (0.7 * i) / n));
      const T = T0 * (0.45 + hump * 0.75);
      tp.push([p[0], p[1] - T * 0.35 * hump - H * 0.004]);
      lo.push([p[0] + sp.s * T * 0.12, p[1] + T * (0.35 + rs() * 0.55)]);
    }
    const P = tp.concat(lo.reverse());
    // 雪的下緣先墊一道藍灰的陰影，雪團才有厚度
    q.fillStyle = 'rgba(122,146,176,0.7)'; lumpy(q, P.map((p) => [p[0] + sp.s * T0 * 0.08, p[1] + T0 * 0.28])); q.fill();
    const gr = q.createLinearGradient(0, tp[3][1] - T0 * 0.4, 0, tp[3][1] + T0 * 1.1);
    gr.addColorStop(0, snowCol(sp.lit, -0.2)); gr.addColorStop(1, snowCol(sp.lit, 0.22));
    q.fillStyle = gr; lumpy(q, P); q.fill();
  };

  for (const sp of sprays) {
    // 投在下面枝叢上的陰影
    q.globalCompositeOperation = 'source-atop';
    path(sp, sp.s * w * 0.012, sp.th * 0.6); q.fillStyle = rgba(DEEP, 0.32); q.fill();
    q.globalCompositeOperation = 'source-over';
    path(sp, 0, 0);
    const y0 = Math.min(sp.root[1], sp.up[1]), y1 = sp.tip[1] + sp.th;
    const gr = q.createLinearGradient(0, y0, 0, y1);
    gr.addColorStop(0, rgba(shadeC(sp.col, sp.lit + 0.16 - (o.full ? 0.15 : 0))));
    gr.addColorStop(1, rgba(shadeC(sp.col, sp.lit - 0.34)));
    q.fillStyle = gr; q.fill();
    // 上緣受光（受光那側明顯、背光那側淡淡一抹）
    q.save(); path(sp, 0, 0); q.clip();
    q.beginPath(); q.moveTo(sp.root[0], sp.root[1]); q.quadraticCurveTo(sp.up[0], sp.up[1], sp.tip[0], sp.tip[1]);
    q.lineWidth = sp.th * 0.5; q.strokeStyle = rgba(shadeC(sp.col, 0.5), clamp(0.25 + sp.lit, 0.08, 0.6)); q.stroke();
    q.restore();
    if (snowy && (o.full || rs() < 0.3 + amt * 0.65)) snowOn(sp);
  }
  // 樹梢：細細的頂芽往上伸
  q.strokeStyle = rgba(shadeC(col, -0.15)); q.lineWidth = w * 0.028;
  q.beginPath(); q.moveTo(xAt(0.12), yAt(0.12)); q.lineTo(xAt(0) + lean * 0.05, top - H * 0.025); q.stroke();
  if (snowy) {
    q.fillStyle = snowCol(0.2, -0.1);
    lumpy(q, [[xAt(0) - w * 0.02, top - H * 0.02], [xAt(0) + w * 0.025, top], [xAt(0.08) + w * 0.04, yAt(0.08)], [xAt(0.06), yAt(0.09)], [xAt(0.08) - w * 0.04, yAt(0.08)]]);
    q.fill();
  }
  // 整棵再壓一層左亮右暗，統一明暗
  q.globalCompositeOperation = 'source-atop';
  const sh = q.createLinearGradient(xAt(0.5) - w * o.hw, 0, xAt(0.5) + w * o.hw, 0);
  sh.addColorStop(0, rgba(LITE, 0.1)); sh.addColorStop(0.5, 'rgba(0,0,0,0)'); sh.addColorStop(1, rgba(DEEP, 0.2));
  q.fillStyle = sh; q.fillRect(0, 0, w, h);
  g.drawImage(c, 0, 0);
}
