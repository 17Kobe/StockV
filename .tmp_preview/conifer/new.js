// 針葉樹：整棵是一個略歪的錐形剪影，左右兩側的枝梢各自在亂數高度伸出、長短不一、末端下垂（不是一層層對齊的枝層）；
// 左半受光、右半背光，只有部分枝條下方壓一塊深淺不一的陰影，樹冠裡再撒幾簇亮暗針葉，讓暗色不再一條條排得很整齊。
// o.snow：雪一團團堆在枝條上面，每棵積雪量不同（多的幾乎整棵白、只從枝縫露出深綠；少的只沾在枝梢和樹頂）
function conifer(g, w, h, o) {
  const rand = prng(o.seed);
  const c = newCanvas(w, h), q = c.getContext('2d');
  shadow(g, w * 0.58, h * 0.93, w * 0.34, h * 0.05);
  trunk(g, w * 0.5, h * 0.76, h * 0.93, w * 0.05, BARK);
  const col = shadeC(o.col, (rand() - 0.5) * 0.16);
  const top = h * o.top, bot = h * 0.85, H = bot - top, ax = w * (0.5 + (rand() - 0.5) * 0.05);
  const cxAt = (t) => ax + (w * 0.5 - ax) * t, hwAt = (t) => w * o.hw * Math.pow(t, 0.85), yAt = (t) => top + t * H;
  const lerp = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  const apex = [ax, top], br = [];
  // 一側的枝條：分層抽樣的亂數高度（兩側各抽各的，所以左右不對齊），每根 = 靠樹幹的枝根 → 往外往下的枝梢
  const side = (s) => {
    const m = o.n * 2 - 1 + ((rand() * 3) | 0), out = [];
    let prev = apex;
    for (let i = 0; i < m; i++) {
      const t = 0.1 + ((i + 0.2 + rand() * 0.7) / m) * 0.9;
      const L = hwAt(t) * (0.74 + rand() * 0.4);
      const tip = [cxAt(t) + s * L, yAt(t) + L * (0.08 + rand() * 0.12)];
      const root = i ? [cxAt(t) + s * hwAt(t) * (0.42 + rand() * 0.3), Math.min(prev[1] + H * 0.02, tip[1] - H * 0.035)] : apex;
      const mid = lerp(root, tip, 0.45 + rand() * 0.2);
      mid[0] += s * L * (rand() * 0.14 - 0.03); mid[1] -= H * 0.01 * rand();
      out.push({ s, t, L, root, mid, tip });
      prev = tip;
    }
    return out;
  };
  const Lb = side(-1), Rb = side(1);
  br.push(...Lb, ...Rb);
  // 剪影：樹梢 → 左側枝條 → 參差的底緣 → 右側枝條倒著回到樹梢
  const pts = [apex];
  for (const b of Lb) pts.push(b.root, b.mid, b.tip);
  const bx = cxAt(1), bw = hwAt(1);
  for (let k = 0; k <= 4; k++) {
    const u = -0.55 + k * 0.275;
    pts.push([bx + u * bw, bot + (k % 2 ? -H * 0.01 : H * (0.02 + rand() * 0.02))]);
  }
  for (let i = Rb.length - 1; i >= 0; i--) pts.push(Rb[i].tip, Rb[i].mid, Rb[i].root);
  const gr = q.createLinearGradient(ax - w * o.hw, 0, ax + w * o.hw, 0);
  gr.addColorStop(0, rgba(shadeC(col, 0.3))); gr.addColorStop(0.46, rgba(shadeC(col, 0.04)));
  gr.addColorStop(0.56, rgba(shadeC(col, -0.26))); gr.addColorStop(1, rgba(shadeC(col, -0.5)));
  poly(q, pts); q.fillStyle = gr; q.fill();
  const vg = q.createLinearGradient(0, top, 0, bot);
  vg.addColorStop(0, rgba(LITE, 0.16)); vg.addColorStop(0.5, rgba(LITE, 0)); vg.addColorStop(1, rgba(DEEP, 0.26));
  q.fillStyle = vg; q.fill();
  q.globalCompositeOperation = 'source-atop';
  // 枝條下方的陰影：不是每根都有，深淺、厚度各不相同
  for (const b of br) {
    if (b.root === apex || rand() < 0.3) continue;
    const d = H * (0.035 + rand() * 0.05), a = (b.s < 0 ? 0.18 : 0.32) + rand() * 0.22;
    const p1 = lerp(b.root, b.tip, 0.8), p2 = lerp(b.root, b.tip, 0.45);
    poly(q, [[b.root[0], b.root[1] + H * 0.005], [b.tip[0], b.tip[1] + H * 0.004], [p1[0], p1[1] + d * 0.45],
      [p2[0], b.root[1] + d], [cxAt(b.t) + b.s * w * 0.02, b.root[1] + d * (0.8 + rand() * 0.6)]]);
    q.fillStyle = rgba(DEEP, a); q.fill();
  }
  // 枝條上緣的受光面：受光那側明顯、背光那側淡淡一抹
  for (const b of br) {
    if (rand() < 0.2) continue;
    const e = H * (0.012 + rand() * 0.012), f = 0.6 + rand() * 0.4, end = lerp(b.root, b.tip, f);
    poly(q, [b.root, b.mid, end, [end[0] - b.s * e * 0.6, end[1] + e * 0.6], [b.mid[0], b.mid[1] + e], [b.root[0], b.root[1] + e * 1.4]]);
    q.fillStyle = rgba(shadeC(col, 0.5), b.s < 0 ? 0.5 : 0.16); q.fill();
  }
  // 樹冠裡零星的針葉簇：小三角往外下方垂，亮暗依所在那側
  for (let k = 0; k < 18; k++) {
    const t = 0.12 + rand() * 0.86, u = rand() * 1.7 - 0.85, x = cxAt(t) + u * hwAt(t), y = yAt(t), s = u < 0 ? -1 : 1;
    const a = w * (0.04 + rand() * 0.05), b = H * (0.03 + rand() * 0.03);
    poly(q, [[x, y], [x + s * a, y + b], [x - s * a * 0.4, y + b * 0.85]]);
    q.fillStyle = u < -0.1 ? rgba(shadeC(col, 0.42), 0.4) : rgba(DEEP, 0.28); q.fill();
  }
  if (o.snow) {
    // 積雪：另一條亂數，積雪版的樹形才會和沒雪的那棵一模一樣
    const rs = prng(o.seed * 7 + 3), amt = 0.4 + rs() * 0.55;
    const sg = q.createLinearGradient(ax - w * o.hw, 0, ax + w * o.hw, 0);
    sg.addColorStop(0, '#fbfdff'); sg.addColorStop(0.46, '#eef5fc'); sg.addColorStop(0.58, '#c8d8ea'); sg.addColorStop(1, '#a2b8d2');
    q.fillStyle = sg;
    // 樹冠裡一團團的雪（貼在剪影內），受光那側、上半段多一些
    const nc = Math.round(5 + amt * 22);
    for (let k = 0; k < nc; k++) {
      const t = 0.1 + Math.pow(rs(), 1.3) * 0.88, u = rs() * 1.7 - 0.95, x = cxAt(t) + u * hwAt(t), y = yAt(t);
      const cw = hwAt(t) * (0.22 + rs() * 0.3) + w * 0.03, ch = H * (0.02 + rs() * 0.03) * (0.7 + amt * 0.6);
      poly(q, [[x - cw, y + ch * 0.3], [x - cw * 0.5, y - ch * 0.4], [x + cw * (0.1 + rs() * 0.3), y - ch * 0.5], [x + cw, y + ch * 0.2],
        [x + cw * 0.5, y + ch * (0.6 + rs() * 0.5)], [x - cw * 0.1, y + ch * (0.4 + rs() * 0.4)], [x - cw * 0.6, y + ch * (0.7 + rs() * 0.5)]]);
      q.fill();
    }
    q.globalCompositeOperation = 'source-over';
    // 枝條上緣的雪：起點、終點、厚度每根不同，有的根本沒積到
    for (const b of br) {
      if (rs() > 0.45 + amt * 0.5) continue;
      const f0 = b.root === apex ? 0 : rs() * 0.35, f1 = 0.75 + rs() * 0.27, A = lerp(b.root, b.mid, f0), B = lerp(b.root, b.tip, f1);
      const d = H * (0.018 + amt * 0.05 * (0.5 + rs())), lift = H * 0.01;
      const m1 = lerp(A, B, 0.35), m2 = lerp(A, B, 0.7);
      poly(q, [[A[0], A[1] - lift], [b.mid[0], b.mid[1] - lift], [B[0] + b.s * H * 0.006, B[1] - lift * 0.5], [B[0] - b.s * H * 0.01, B[1] + d * 0.35],
        [m2[0], m2[1] + d * (0.5 + rs() * 0.4)], [m1[0], m1[1] + d * (0.7 + rs() * 0.6)], [A[0] - b.s * w * 0.01, A[1] + d]]);
      q.fill();
    }
    // 樹頂的雪帽，下緣參差
    const ct = 0.1 + amt * 0.14, cy = yAt(ct), cw = hwAt(ct);
    poly(q, [[ax, top - H * 0.012], [cxAt(ct) + cw * 1.05, cy + H * 0.01], [cxAt(ct) + cw * 0.4, cy + H * (0.02 + rs() * 0.03)],
      [cxAt(ct) - cw * 0.1, cy - H * 0.005], [cxAt(ct) - cw * 0.6, cy + H * (0.02 + rs() * 0.03)], [cxAt(ct) - cw * 1.08, cy + H * 0.005]]);
    q.fill();
  }
  g.drawImage(c, 0, 0);
}
