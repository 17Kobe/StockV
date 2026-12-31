// 闊葉樹冠：幾個大小不一的枝團 [x, y, r, 顏色]（由後（上）往前（下）畫），每個枝團由十幾撮花椰菜狀的葉叢組成：
// 先鋪一層最深的底色（= 參差的輪廓），再往左上錯開疊中間色、亮色、零星高光，每撮葉叢的右下緣留一道暗邊——
// 整叢是蓬鬆、有一撮撮葉子的樹冠，不是一顆顆亮面的圓球。前面的枝團蓋住後面枝團的下緣，自然分出層次。asp：垂直壓扁比例
function canopy(g, w, h, lobes, seed, asp) {
  asp = asp || 1;
  const c = newCanvas(w, h), q = c.getContext('2d'), rand = prng(seed * 31 + 7);
  let cx = 0, cy = 0, R = 0;
  for (const L of lobes) { cx += L[0]; cy += L[1]; }
  cx /= lobes.length; cy /= lobes.length;
  for (const L of lobes) R = Math.max(R, Math.hypot(L[0] - cx, (L[1] - cy) / asp) + L[2]);
  lobes.sort((a, b) => a[1] - b[1]);
  for (const [x, y, r, col] of lobes) {
    const D = [], jit = () => shadeC(col, (rand() - 0.5) * 0.14);
    const n = 6 + ((rand() * 4) | 0), m = 5 + ((rand() * 4) | 0);
    for (let i = 0; i < n; i++) {
      const a = rand() * PI2, d = r * Math.sqrt(rand()) * 0.55;
      D.push([x + Math.cos(a) * d, y + Math.sin(a) * d * asp, r * (0.34 + rand() * 0.18), jit()]);
    }
    // 外圈小葉叢：讓輪廓參差
    for (let i = 0; i < m; i++) {
      const a = rand() * PI2, d = r * (0.64 + rand() * 0.16);
      D.push([x + Math.cos(a) * d, y + Math.sin(a) * d * asp, r * (0.18 + rand() * 0.14), jit()]);
    }
    D.sort((a, b) => a[1] - b[1]);
    for (const d of D) {
      const gl = -(((d[0] - cx) * 0.6 + ((d[1] - cy) / asp) * 0.8) / R), lo = -(((d[0] - x) * 0.6 + ((d[1] - y) / asp) * 0.8) / r);
      d.push(clamp(gl * 0.6 + lo * 0.55, -1, 1));
    }
    for (const [dx, dy, dr, dc] of D) { q.fillStyle = rgba(shadeC(dc, -0.58)); clump(q, dx, dy + dr * asp * 0.08, dr * 1.04, rand, asp); q.fill(); }
    for (const [dx, dy, dr, dc, lit] of D) {
      q.fillStyle = rgba(shadeC(dc, -0.2 + lit * 0.2)); clump(q, dx - dr * 0.1, dy - dr * asp * 0.12, dr * 0.86, rand, asp); q.fill();
    }
    for (const [dx, dy, dr, dc, lit] of D) {
      if (lit < -0.2) continue;
      q.fillStyle = rgba(shadeC(dc, 0.04 + lit * 0.26)); clump(q, dx - dr * 0.22, dy - dr * asp * 0.26, dr * 0.56, rand, asp); q.fill();
    }
    for (const [dx, dy, dr, dc, lit] of D) {
      if (lit < 0.3 || rand() < 0.3) continue;
      q.fillStyle = rgba(shadeC(dc, 0.34 + lit * 0.2)); clump(q, dx - dr * 0.32, dy - dr * asp * 0.36, dr * 0.27, rand, asp); q.fill();
    }
  }
  q.globalCompositeOperation = 'source-atop';
  // 樹冠下半零星幾個透光的深色空隙
  for (let k = 0; k < 3; k++) {
    const L = lobes[(rand() * lobes.length) | 0], a = 0.3 + rand() * 2.5;
    q.fillStyle = rgba(shadeC(L[3], -0.65), 0.75);
    clump(q, L[0] + Math.cos(a) * L[2] * 0.5, L[1] + Math.sin(a) * L[2] * 0.5 * asp, L[2] * (0.1 + rand() * 0.06), rand, asp); q.fill();
  }
  const ao = q.createLinearGradient(cx - R * 0.6, cy - R * asp * 0.8, cx + R * 0.7, cy + R * asp);
  ao.addColorStop(0, 'rgba(255,248,210,0.1)');
  ao.addColorStop(0.5, 'rgba(0,0,0,0)');
  ao.addColorStop(1, rgba(DEEP, 0.34));
  q.fillStyle = ao; q.fillRect(0, 0, w, h);
  g.drawImage(c, 0, 0);
}
