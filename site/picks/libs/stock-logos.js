// 由 iKDx src/components/stock/StockLogo.vue 的 <script> 區塊抽出（純 JS）
    // 以普通 <script> 區塊定義並匯出 logo 資料與解析邏輯，
    // 供本元件與其他元件（如圓餅圖 PriceDiff.vue）重用。

    // 各股票的 SVG logo 定義（viewBox 100x100 確保文字與圖形清晰渲染）
    export const LOGOS = {
        // === 美股 - 科技七巨頭 ===
        AAPL: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#1d1d1f"/>
            <path d="M67 53c0-8.5 7-13 7.5-13-4-5.8-10.5-6.5-12.8-6.5-5.5-.5-10.5 3-13.2 3-2.5 0-7-2.8-11.5-2.8-6 0-11.5 3.5-14.5 8.5-6 10.5-1.5 26.5 4.5 35 3 4.5 6.5 9 11 9 4.5-.2 6-2.8 11.5-2.8s6.8 2.8 11.5 2.6c4.5-.2 8-4 11-8.5 2-3.5 3.5-7 4.5-10-.5-.3-9.5-3.8-9.5-14z" fill="#fff"/>
            <path d="M58 20.5c2.5-3 4-7 3.5-11-3.5.2-7.8 2.5-10.5 5.5-2 2.5-4 6.5-3.5 10.5 4 .3 8-2 10.5-5z" fill="#fff"/>
        </svg>`,

        MSFT: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#fff"/>
            <rect x="10" y="10" width="37" height="37" fill="#f25022"/>
            <rect x="53" y="10" width="37" height="37" fill="#7fba00"/>
            <rect x="10" y="53" width="37" height="37" fill="#00a4ef"/>
            <rect x="53" y="53" width="37" height="37" fill="#ffb900"/>
        </svg>`,
        SPCX: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <rect width="100" height="100" rx="18" fill="#000"/>
  <!-- Simple Icons 官方路徑 (MIT)，原 viewBox=0 0 24 24，scale(4.167) 放大 -->
  <g transform="scale(4.167)" fill="white">
    <path d="M24 7.417C8.882 8.287 1.89 14.75.321 16.28L0 16.583h2.797C10.356 9.005 21.222 7.663 24 7.417zm-17.046 6.35c-.472.321-.945.68-1.398 1.02l2.457 1.796h2.778zM2.948 10.8H.189l3.25 2.381c.473-.321 1.02-.661 1.512-.945Z"/>
  </g>
</svg>`, // NVDA 輝達 — 重新設計：移除文字，保留標誌性眼形，更加飽滿居中
        NVDA: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <rect width="100" height="100" rx="18" fill="#76b900"/>
  <!-- 原始 viewBox=0 0 16 16，scale(6.25) 填滿 100x100 -->
  <g transform="scale(6.25)" fill="white">
    <path d="M1.635 7.146S3.08 5.012 5.97 4.791v-.774C2.77 4.273 0 6.983 0 6.983s1.57 4.536 5.97 4.952v-.824c-3.23-.406-4.335-3.965-4.335-3.965"/>
    <path d="M5.97 9.475v.753c-2.44-.435-3.118-2.972-3.118-2.972S4.023 5.958 5.97 5.747v.828h-.004c-1.021-.123-1.82.83-1.82.83s.448 1.607 1.824 2.07"/>
    <path d="M6 2l-.03 2.017A7 7 0 0 1 6.252 4c3.637-.123 6.007 2.983 6.007 2.983s-2.722 3.31-5.557 3.31q-.39-.002-.732-.065v.883q.292.039.61.04c2.638 0 4.546-1.348 6.394-2.943.307.246 1.561.842 1.819 1.104-1.757 1.47-5.852 2.657-8.173 2.657a7 7 0 0 1-.65-.034V14H16l.03-12z"/>
    <path d="M5.97 5.747v-.956a6 6 0 0 1 .282-.015c2.616-.082 4.332 2.248 4.332 2.248S8.73 9.598 6.743 9.598c-.286 0-.542-.046-.773-.123v-2.9c1.018.123 1.223.572 1.835 1.593L9.167 7.02s-.994-1.304-2.67-1.304a5 5 0 0 0-.527.031"/>
  </g>
</svg>`,

        AMZN: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#232f3e"/>
            <text x="50" y="58" text-anchor="middle" font-size="46" font-weight="700" fill="#fff" font-family="Arial,sans-serif">a</text>
            <path d="M22 75 Q50 90 78 75" stroke="#ff9900" stroke-width="7" stroke-linecap="round" fill="none"/>
            <path d="M72 67 L80 75 L68 76" fill="#ff9900"/>
        </svg>`,

        GOOGL: `<svg viewBox="11 13 76 76" xmlns="http://www.w3.org/2000/svg">
  <rect x="11" y="13" width="76" height="76" rx="17" fill="#fff"/>
  <path d="M82 51c0-2.5-.2-4.5-.6-6.5H50v12h18c-.8 4-3 7.5-6.5 10v8.5h10.5C78.5 69.5 82 61 82 51z" fill="#4285f4"/>
  <path d="M50 85c9 0 16.5-3 22-8l-10.5-8.5c-3 2-7 3.2-11.5 3.2-8.8 0-16.3-6-19-14H20v8.5C25.5 78.5 37.5 85 50 85z" fill="#34a853"/>
  <path d="M31 57.7C30.3 55.7 30 53.5 30 51s.3-4.7 1-6.7V35.8H20C17 41.5 15 47 15 53s2 11.5 5 16.2L31 57.7z" fill="#fbbc04"/>
  <path d="M50 29c5 0 9.5 1.7 13 5l9.5-9.5C66.5 19.5 59 17 50 17c-12.5 0-23.5 7-29 17.8l11 11.5C35 37 42 29 50 29z" fill="#ea4335"/>
</svg>`,

        GOOG: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#fff"/>
            <path d="M82 51c0-2.5-.2-4.5-.6-6.5H50v12h18c-.8 4-3 7.5-6.5 10v8.5h10.5C78.5 69.5 82 61 82 51z" fill="#4285f4"/>
            <path d="M50 85c9 0 16.5-3 22-8l-10.5-8.5c-3 2-7 3.2-11.5 3.2-8.8 0-16.3-6-19-14H20v8.5C25.5 78.5 37.5 85 50 85z" fill="#34a853"/>
            <path d="M31 57.7C30.3 55.7 30 53.5 30 51s.3-4.7 1-6.7V35.8H20C17 41.5 15 47 15 53s2 11.5 5 16.2L31 57.7z" fill="#fbbc04"/>
            <path d="M50 29c5 0 9.5 1.7 13 5l9.5-9.5C66.5 19.5 59 17 50 17c-12.5 0-23.5 7-29 17.8l11 11.5C35 37 42 29 50 29z" fill="#ea4335"/>
        </svg>`,

        META: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <rect width="100" height="100" rx="22" fill="#fff"/>
  <defs>
    <!-- Meta 官方漸層：左深藍→右水藍 -->
    <linearGradient id="mg" x1="0" y1="0.5" x2="1" y2="0.5" gradientUnits="objectBoundingBox">
      <stop offset="0%"   stop-color="#0668E1"/>
      <stop offset="50%"  stop-color="#0082FB"/>
      <stop offset="100%" stop-color="#00B2FF"/>
    </linearGradient>
  </defs>
  <!-- Simple Icons 官方路徑 (MIT)，原 viewBox=0 0 24 24，scale(4.167) 放大至 100×100 -->
  <g transform="scale(4.167)" fill="url(#mg)">
    <path d="M6.915 4.03c-1.968 0-3.683 1.28-4.871 3.113C.704 9.208 0 11.883 0 14.449c0 .706.07 1.369.21 1.973a6.624 6.624 0 0 0 .265.86 5.297 5.297 0 0 0 .371.761c.696 1.159 1.818 1.927 3.593 1.927 1.497 0 2.633-.671 3.965-2.444.76-1.012 1.144-1.626 2.663-4.32l.756-1.339.186-.325c.061.1.121.196.183.3l2.152 3.595c.724 1.21 1.665 2.556 2.47 3.314 1.046.987 1.992 1.22 3.06 1.22 1.075 0 1.876-.355 2.455-.843a3.743 3.743 0 0 0 .81-.973c.542-.939.861-2.127.861-3.745 0-2.72-.681-5.357-2.084-7.45-1.282-1.912-2.957-2.93-4.716-2.93-1.047 0-2.088.467-3.053 1.308-.652.57-1.257 1.29-1.82 2.05-.69-.875-1.335-1.547-1.958-2.056-1.182-.966-2.315-1.303-3.454-1.303zm10.16 2.053c1.147 0 2.188.758 2.992 1.999 1.132 1.748 1.647 4.195 1.647 6.4 0 1.548-.368 2.9-1.839 2.9-.58 0-1.027-.23-1.664-1.004-.496-.601-1.343-1.878-2.832-4.358l-.617-1.028a44.908 44.908 0 0 0-1.255-1.98c.07-.109.141-.224.211-.327 1.12-1.667 2.118-2.602 3.358-2.602zm-10.201.553c1.265 0 2.058.791 2.675 1.446.307.327.737.871 1.234 1.579l-1.02 1.566c-.757 1.163-1.882 3.017-2.837 4.338-1.191 1.649-1.81 1.817-2.486 1.817-.524 0-1.038-.237-1.383-.794-.263-.426-.464-1.13-.464-2.046 0-2.221.63-4.535 1.66-6.088.454-.687.964-1.226 1.533-1.533a2.264 2.264 0 0 1 1.088-.285z"/>
  </g>
</svg>`,
        // TSLA 特斯拉 — 特斯拉紅底 + SimpleIcons 官方 Tesla T 翅型圖示（白色，置中留邊）
        TSLA: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#E31937"/>
            <g transform="translate(17.6 17.6) scale(2.7)" fill="#fff">
                <path d="M12 5.362l2.475-3.026s4.245.09 8.471 2.054c-1.082 1.636-3.231 2.438-3.231 2.438-.146-1.439-1.154-1.79-4.354-1.79L12 24 8.619 5.034c-3.18 0-4.188.354-4.335 1.792 0 0-2.146-.795-3.229-2.43C5.28 2.431 9.525 2.34 9.525 2.34L12 5.362l-.004.002H12v-.002zm0-3.899c3.415-.03 7.326.528 11.328 2.28.535-.968.672-1.395.672-1.395C19.625.612 15.528.015 12 0 8.472.015 4.375.61 0 2.349c0 0 .195.525.672 1.396C4.674 1.989 8.585 1.435 12 1.46v.003z"/>
            </g>
        </svg>`,

        // === 美股 - 半導體 ===
        // AMD 超微 — 白底 + 黑色 AMD 文字 + 綠色直角括號符號（AMD 商標）
        AMD: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <rect width="100" height="100" rx="18" fill="__AMD_BG__"/>
  <g transform="scale(0.524) translate(-609,0)" fill="#00a76d">
    <path d="M748.028 51.981h-85.259L610.797 0H800v189.21l-51.972-51.975z"/>
    <path d="M662.708 137.296V62.397L609.2 115.901v74.903h74.889l53.505-53.508z"/>
  </g>
</svg>`,

        // INTC Intel — 2025 新版商標：藍底 + 白色 intel 文字
        // 用 text 繪製基本字形，再用藍色矩形遮蓋 i 上方的點與 t 左側橫線，
        // 模擬新版商標「i 無點、t 左側無橫」的特徵。
        INTC: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#0071C5"/>
            <text x="50" y="70" text-anchor="middle" font-size="52" font-weight="700"
                  fill="#fff" font-family="Helvetica,Arial,sans-serif" letter-spacing="-2">intel</text>
            <!-- 遮蓋 i 上方的點 -->
            <rect x="13" y="32" width="11" height="13" fill="#0071C5"/>
            <!-- 遮蓋 t 左側橫線 -->
            <rect x="56" y="38" width="8" height="9" fill="#0071C5"/>
        </svg>`,

        // MU 美光 — 白底 + 藍色 M 與軌道環徽記（取自官方 logo 圖形部分，不放 Micron 字樣）
        MU: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#fff"/>
            <!-- 官方座標為 PDF 座標（y 軸向上），以 matrix 翻轉並縮放置中 -->
            <g transform="matrix(2.05 0 0 -2.05 -90.43 1551.95)" fill="#0096D6">
                <path transform="translate(76.988 729.21)" d="m 0,0 -0.001,-5.498 5.019,0 0,10.038 C 3.564,3.04 1.887,1.513 0,0"/>
                <path transform="translate(82.006 733.75)" d="m 0,0 c 5.527,5.702 7.816,11.002 6.034,13.553 -1.86,2.664 -7.639,1.585 -15.13,-2.373 -0.335,-0.164 -0.632,-0.338 -0.851,-0.489 -0.362,-0.251 -0.151,-0.434 0.116,-0.337 0.274,0.099 0.586,0.219 0.938,0.392 5.615,2.663 9.995,3.141 11.707,1.282 C 5.423,9.197 0.08,-0.081 -9.172,-6.944 c -1.235,-0.916 -3.141,-2.257 -4.382,-3.002 -0.084,-0.052 -0.167,-0.103 -0.248,-0.155 -0.328,-0.215 -0.62,-0.415 -0.85,-0.595 -0.224,-0.174 -0.181,-0.451 0.223,-0.277 0.246,0.105 0.545,0.264 0.863,0.459 0.072,0.044 0.143,0.084 0.218,0.13 1.395,0.847 3.466,2.277 4.881,3.265 1.217,0.85 2.367,1.713 3.449,2.579 C -3.131,-3.027 -1.454,-1.499 0,0"/>
                <path transform="translate(57.369 716.551)" d="m 0,0 5.019,0 0,5.201 C 6.391,6.012 7.78,6.901 9.145,7.832 9.452,8.043 9.724,8.253 9.921,8.433 10.246,8.73 10.011,8.883 9.76,8.751 9.502,8.615 9.197,8.431 8.867,8.221 1.114,3.262 -4.12,1.749 -6.053,4.373 -7.732,6.651 -4.98,11.055 0,16.029 L 0,4.484 c 1.413,0.48 3.083,1.245 5.018,2.321 L 5.017,17.516 6.121,15.167 c 1.21,-2.594 3.406,-4.145 6.198,-4.145 2.791,0 4.987,1.551 6.197,4.145 l 1.104,2.349 -0.001,-2.733 c 1.796,1.742 3.329,3.481 4.492,5.163 0.145,0.208 0.132,0.383 0.053,0.575 -0.774,1.615 -2.421,2.728 -4.335,2.728 -1.893,0 -3.537,-1.098 -4.325,-2.686 l -2.1,-4.455 c -0.217,-0.434 -0.617,-0.675 -1.085,-0.675 -0.467,0 -0.869,0.241 -1.086,0.675 l -2.1,4.455 c -0.4,0.807 -1.022,1.487 -1.785,1.961 1.536,1.219 3.029,2.308 4.499,3.2 0.334,0.203 0.608,0.406 0.839,0.583 0.227,0.173 0.185,0.45 -0.22,0.28 C 12.22,26.484 11.901,26.327 11.582,26.133 10.08,25.223 8.545,24.292 7.077,23.289 6.899,23.168 6.723,23.046 6.547,22.924 6.007,23.134 5.421,23.249 4.808,23.249 2.148,23.249 0,21.1 0,18.44 L 0,17.778 C -7.09,11.456 -10.812,5.196 -8.867,2.409 -7.439,0.365 -4.053,0.837 0,2.598 L 0,0"/>
            </g>
        </svg>`,

        // AVGO 博通 — 深紅底 + 白色 ECG 心跳波形（類博通實際 Logo）
        AVGO: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <rect width="100" height="100" rx="18" fill="#CC0000"/>
  <g transform="translate(2,2) scale(4.0)" fill="white">
    <path d="M12 0c6.628 0 12 5.372 12 12a12 12 0 0 1-.56 3.63 13.641 13.641 0 0 0-.867-.388c-1.372-.546-2.629-.363-3.888.4 0 0-.459.28-.597.366-.586.37-1.14.717-1.672.717-.508 0-1.007-.135-1.218-1.117-.33-1.533-1.135-5.298-1.486-7.162-.206-1.097-.319-1.688-.436-2.088-.208-.706-.586-1.09-1.124-1.15 0 0-.084-.013-.152-.013-.068 0-.162.014-.162.014-.531.064-.907.447-1.114 1.15-.117.4-.23.99-.436 2.087-.351 1.864-1.156 5.63-1.486 7.162-.21.982-.71 1.117-1.218 1.117-.531 0-1.086-.348-1.672-.717-.138-.086-.597-.366-.597-.366-1.259-.763-2.516-.946-3.888-.4-.301.12-.586.251-.867.387A11.995 11.995 0 0 1 0 12C0 5.372 5.372 0 12 0m8.375 16.976c-.453.152-.855.42-1.256.672-.756.475-1.613 1.014-2.704 1.014-1.614 0-2.749-.964-3.112-2.647C13.023 14.712 12 9.793 12 9.793a496.28 496.28 0 0 1-1.303 6.222c-.362 1.683-1.497 2.647-3.112 2.647-1.09 0-1.946-.539-2.703-1.014-.401-.252-.804-.52-1.256-.672a2.319 2.319 0 0 0-1.414-.01c-.33.097-.644.234-.951.386C3.227 21.292 7.207 24 11.91 24s8.863-2.708 10.83-6.648a5.958 5.958 0 0 0-.95-.386 2.322 2.322 0 0 0-1.415.01"/>
  </g>
</svg>`,

        // QCOM 高通 — 藍底 Q形
        QCOM: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#3253dc"/>
            <circle cx="50" cy="46" r="24" stroke="#fff" stroke-width="9" fill="none"/>
            <line x1="63" y1="59" x2="76" y2="74" stroke="#fff" stroke-width="9" stroke-linecap="round"/>
        </svg>`,

        // TXN 德州儀器 — 白底 + 紅色 Texas 州輪廓 + ti 文字（TI 商標）
        TXN: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#fff"/>
            <!-- Texas 州輪廓近似形狀 -->
            <path d="M16 18 L42 18 L42 26 L84 26 L86 34
                     L88 72 Q84 84 76 88 Q66 94 58 88 Q52 84 46 90
                     Q38 96 30 88 Q18 80 16 68 Z"
                  fill="#cc2222"/>
            <!-- ti 白色文字 -->
            <text x="50" y="66" text-anchor="middle" font-size="28" font-weight="900"
                  fill="#fff" font-family="Arial,sans-serif" font-style="italic">ti</text>
        </svg>`,

        // AMAT 應用材料 — 青色底 + 3 層方形螺旋白線 + 左上/中下藍色三角形遮罩
        // 真正結構：完整的「回字螺旋」白線，左上、中下各有藍色三角形覆蓋切割
        AMAT: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#0095c8"/>
            <!-- 外層方框（最大）：左豎、頂橫、右豎、底橫全部畫滿 -->
            <path d="M 12 95 L 12 22 Q 12 8 26 8 L 74 8 Q 88 8 88 22 L 88 95"
                  fill="none" stroke="#fff" stroke-width="7"/>
            <!-- 中層方框 -->
            <path d="M 23 95 L 23 30 Q 23 18 35 18 L 65 18 Q 77 18 77 30 L 77 95"
                  fill="none" stroke="#fff" stroke-width="7"/>
            <!-- 內層方框（最小） -->
            <path d="M 34 95 L 34 38 Q 34 28 44 28 L 56 28 Q 66 28 66 38 L 66 95"
                  fill="none" stroke="#fff" stroke-width="7"/>
            <!-- 藍色三角遮罩：左上斜切（從左上角往右下切一刀） -->
            <path d="M 0 0 L 60 0 L 0 60 Z" fill="#0095c8"/>
        </svg>`,

        // === 美股 - 雲端/AI/軟體 ===
        // ADBE Adobe — 紅底 + 白色三角 A
        // 官方造型：A 下半部由「上方正立小三角 ▲」+「右下平行四邊形」組成
        // 非對稱底部留白設計，形成 Adobe 標誌性的動感負空間
        ADBE: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#EB1000"/>
            <!-- 白色 A：外三角實心 -->
            <path d="M 50 14 L 90 86 L 10 86 Z" fill="#fff"/>
            <!-- 紅色挖空 1：上方正立小三角 ▲（A 中央留白的上半部） -->
            <path d="M 50 44 L 40 66 L 60 66 Z" fill="#EB1000"/>
            <!-- 紅色挖空 2：右下平行四邊形（左上接小三角右下角，往右下延伸的斜塊） -->
            <path d="M 50 66 L 70 66 L 78 88 L 58 88 Z" fill="#EB1000"/>
        </svg>`,

        // CRM Salesforce — 藍底雲朵
        CRM: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#1a9fe0"/>
            <path d="M30 64 Q18 64 18 50 Q18 38 30 36 Q30 24 44 24 Q52 24 56 30 Q62 24 72 28 Q82 32 80 44 Q88 46 88 56 Q88 64 78 64Z" fill="#fff"/>
        </svg>`,

        // NOW ServiceNow — 綠底
        NOW: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#62d84e"/>
            <text x="50" y="62" text-anchor="middle" font-size="26" font-weight="900" fill="#fff" font-family="Arial,sans-serif">NOW</text>
        </svg>`,

        // PLTR Palantir — 白底，黑色圓環 + 底部弧線（實際 Palantir Logo）
        PLTR: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#fff"/>
            <!-- 圈形（圓環） -->
            <circle cx="50" cy="42" r="25" stroke="#0a0a0a" stroke-width="10" fill="none"/>
            <!-- 底部碗形弧線 -->
            <path d="M30 72 Q50 86 70 72" stroke="#0a0a0a" stroke-width="9" stroke-linecap="round" fill="none"/>
        </svg>`,

        // === 美股 - 消費科技 ===
        // NFLX Netflix — 深底 + SimpleIcons 官方 Netflix N 雙豎條圖示（Netflix 紅）
        // 使用 scale(3.0) + translate(14,14) 避免 N 高度過滿，留有合適邊距
        NFLX: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#141414"/>
            <g transform="translate(14,14) scale(3.0)" fill="#E50914">
                <path d="m5.398 0 8.348 23.602c2.346.059 4.856.398 4.856.398L10.113 0H5.398zm8.489 0v9.172l4.715 13.33V0h-4.715zM5.398 1.5V24c1.873-.225 2.81-.312 4.715-.398V14.83L5.398 1.5z"/>
            </g>
        </svg>`,

        UBER: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#000"/>
            <text x="50" y="62" text-anchor="middle" font-size="30" font-weight="900" fill="#fff" font-family="Arial,sans-serif">UBER</text>
        </svg>`,

        // === 美股 - 金融 ===
        // JPM 摩根大通 — 深藍底
        JPM: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#003399"/>
            <text x="50" y="62" text-anchor="middle" font-size="34" font-weight="900" fill="#fff" font-family="Arial,sans-serif">JPM</text>
        </svg>`,

        // GS 高盛 — 深藍底 GS
        GS: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#003f7d"/>
            <text x="50" y="66" text-anchor="middle" font-size="46" font-weight="900" fill="#fff" font-family="Arial,sans-serif">GS</text>
        </svg>`,

        // MS 摩根士丹利 — 藍底
        MS: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#0043a4"/>
            <text x="50" y="66" text-anchor="middle" font-size="46" font-weight="900" fill="#fff" font-family="Arial,sans-serif">MS</text>
        </svg>`,

        // V Visa — 深藍底 VISA
        V: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#1a1f71"/>
            <text x="50" y="60" text-anchor="middle" font-size="30" font-weight="900" fill="#fff" font-family="Arial,sans-serif" letter-spacing="2">VISA</text>
            <rect x="12" y="70" width="76" height="6" fill="#f7a600"/>
        </svg>`,

        // MA Mastercard — 紅黃交疊圓
        MA: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#252525"/>
            <circle cx="38" cy="50" r="26" fill="#eb001b"/>
            <circle cx="62" cy="50" r="26" fill="#f79e1b"/>
            <path d="M50 28 Q66 38 66 50 Q66 62 50 72 Q34 62 34 50 Q34 38 50 28Z" fill="#ff5f00"/>
        </svg>`,

        // === 美股 - 其他 ===
        ORCL: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#c74634"/>
            <text x="50" y="62" text-anchor="middle" font-size="28" font-weight="900" fill="#fff" font-family="Arial,sans-serif">ORCL</text>
        </svg>`,

        // DIS 迪士尼 — 深藍底 + 白色城堡剪影 + Disney 字樣
        DIS: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#0d3b8e"/>
            <!-- 城堡主塔 -->
            <rect x="44" y="38" width="12" height="42" rx="1" fill="#fff"/>
            <!-- 左塔 -->
            <rect x="26" y="52" width="10" height="28" rx="1" fill="#fff"/>
            <!-- 右塔 -->
            <rect x="64" y="52" width="10" height="28" rx="1" fill="#fff"/>
            <!-- 塔頂三角 -->
            <polygon points="50,18 60,38 40,38" fill="#fff"/>
            <!-- 左塔三角 -->
            <polygon points="31,38 26,52 36,52" fill="#fff"/>
            <!-- 右塔三角 -->
            <polygon points="69,38 64,52 74,52" fill="#fff"/>
            <!-- 女牆外坡層 -->
            <rect x="20" y="72" width="60" height="8" rx="1" fill="#fff"/>
            <!-- 城門 -->
            <rect x="44" y="72" width="12" height="8" fill="#0d3b8e"/>
            <!-- 黃色星星 -->
            <circle cx="50" cy="12" r="4" fill="#ffc520"/>
        </svg>`,

        // WMT 沃爾瑪 — 藍底 + 黃色 6瓣火花（Walmart spark）
        WMT: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#0071ce"/>
            <!-- 6 rounded petal spark: rect rotated in 60° increments -->
            <rect x="43" y="16" width="14" height="26" rx="7" fill="#ffc220"/>
            <rect x="43" y="16" width="14" height="26" rx="7" fill="#ffc220" transform="rotate(60 50 50)"/>
            <rect x="43" y="16" width="14" height="26" rx="7" fill="#ffc220" transform="rotate(120 50 50)"/>
            <rect x="43" y="16" width="14" height="26" rx="7" fill="#ffc220" transform="rotate(180 50 50)"/>
            <rect x="43" y="16" width="14" height="26" rx="7" fill="#ffc220" transform="rotate(240 50 50)"/>
            <rect x="43" y="16" width="14" height="26" rx="7" fill="#ffc220" transform="rotate(300 50 50)"/>
        </svg>`,

        // BRK-B 波克夏 — 品牌深藍底 + 白色襯線 BH + 底線（公司無圖形商標，空間有限只放縮寫）
        'BRK-B': `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#2E3192"/>
            <text x="50" y="68" text-anchor="middle" font-size="50" font-weight="700" fill="#fff" font-family="'Times New Roman',Times,Georgia,serif" letter-spacing="-1">BH</text>
            <rect x="22" y="76" width="56" height="2.5" fill="#fff" opacity=".85"/>
        </svg>`,

        // LLY 禮來 Eli Lilly — 紅底 + 白色草寫 lilly（斜體 serif 近似草書）
        LLY: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#d42b2b"/>
            <text x="50" y="68" text-anchor="middle" font-size="36" font-style="italic" font-weight="700"
                  fill="#fff" font-family="Georgia,'Times New Roman',serif">lilly</text>
        </svg>`,

        // LMT 洛克希德馬丁 Lockheed Martin — 深藍底 + 金色 4 角星
        LMT: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#001b4a"/>
            <!-- 金色 4 角星（洛克希德马丁品牌彩） -->
            <polygon points="50,10 61,39 90,50 61,61 50,90 39,61 10,50 39,39" fill="#c8a830"/>
        </svg>`,

        // MCD 麥當勞 — 紅底 + 金色雙拱門 M（Golden Arches）
        // 中央交會處粗（兩拱重疊變厚）、兩側腳細往外舒展，符合官方造型
        MCD: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#da020c"/>
            <path d="M 10 88
                     C 10 28 20 12 36 12
                     C 48 12 50 26 50 42
                     C 50 26 52 12 64 12
                     C 80 12 90 28 90 88
                     L 78 88
                     C 78 40 72 28 64 28
                     C 56 28 54 46 54 64
                     L 50 70
                     L 46 64
                     C 46 46 44 28 36 28
                     C 28 28 22 40 22 88
                     Z"
                  fill="#ffbc0d"/>
        </svg>`,

        ADI: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#003e7e"/>
            <text x="50" y="66" text-anchor="middle" font-size="42" font-weight="900" fill="#fff" font-family="Arial,sans-serif">ADI</text>
        </svg>`,

        // MRVL 邁威爾科技 — 黑底 + 白色官方方形徽記（取自 Marvell 官方 logo 的圖形部分）
        MRVL: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#000"/>
            <!-- 原始座標 288x288，縮放 0.25 並置中 -->
            <g transform="translate(14 14) scale(0.25)" fill="#fff">
                <path d="M111.9,111.1l30.1,30.8c0.7,0.7,1.4,1.1,2,1.1c0.6,0,1.3-0.4,2-1.1l30.1-30.8c0.7-0.7,1.1-1.4,1.1-2c0-1-0.5-1.4-1.6-1.4h-63.1c-1.1,0-1.6,0.5-1.6,1.4C110.8,109.7,111.2,110.4,111.9,111.1z M288,1.6c0-1.1-0.5-1.6-1.5-1.6c-0.6,0-1.2,0.3-1.8,0.9l-24.7,25v236l24.7,25.2c0.6,0.6,1.2,0.9,1.8,0.9c1,0,1.5-0.5,1.5-1.6V1.6z M0,286.4c0,1.1,0.5,1.6,1.5,1.6c0.6,0,1.2-0.3,1.8-0.9l24.7-25.2v-236L3.3,0.9C2.7,0.3,2,0,1.5,0C0.5,0,0,0.5,0,1.6V286.4z M64.2,62.8h159.7L246.3,40c0.6-0.6,0.9-1.2,0.9-1.8c0-1-0.5-1.5-1.6-1.5H42.4c-1.1,0-1.6,0.5-1.6,1.5c0,0.6,0.3,1.2,0.9,1.8L64.2,62.8z M41.7,248c-0.6,0.6-0.9,1.2-0.9,1.8c0,1,0.5,1.4,1.6,1.4h203.1c1.1,0,1.6-0.5,1.6-1.4c0-0.6-0.3-1.2-0.9-1.8l-22.4-22.8H64.2L41.7,248z M211.8,213c0.6,0.6,1.2,0.9,1.8,0.9c1,0,1.4-0.5,1.4-1.6V75.7c0-1.1-0.5-1.6-1.4-1.6c-0.6,0-1.2,0.3-1.8,0.9l-23.4,23.8v90.5L211.8,213z M99.6,189.2V98.8L76.2,75c-0.6-0.6-1.2-0.9-1.8-0.9c-1,0-1.4,0.6-1.4,1.6v136.6c0,1.1,0.5,1.6,1.4,1.6c0.6,0,1.2-0.3,1.8-0.9L99.6,189.2z"/>
            </g>
        </svg>`,
        // ANT Anthropic — 象牙白底 + 深色「A\」字標（Simple Icons 路徑，CC0）
        ANT: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#f0eee6"/>
            <!-- 原始 viewBox=0 0 24 24，縮放 3 倍並置中 -->
            <g transform="translate(14 14) scale(3)" fill="#141413">
                <path d="M17.3041 3.541h-3.6718l6.696 16.918H24Zm-10.6082 0L0 20.459h3.7442l1.3693-3.5527h7.0052l1.3693 3.5528h3.7442L10.5363 3.5409Zm-.3712 10.2232 2.2914-5.9456 2.2914 5.9456Z"/>
            </g>
        </svg>`,
        // TSMC 台積電 — 白底 + 格線晶圓（散佈黑色晶粒）+ 紅色官方 tsmc 字標（白色描邊）+ 紅底線
        2330: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <defs><clipPath id="cp-2330"><circle cx="50" cy="46" r="40.8"/></clipPath></defs>
            <rect width="100" height="100" rx="22" fill="#fff"/>
            <g clip-path="url(#cp-2330)">
              <g stroke="#1a1a1a" stroke-width="0.7"><line x1="16" y1="0" x2="16" y2="100"/><line x1="0" y1="12" x2="100" y2="12"/><line x1="22.8" y1="0" x2="22.8" y2="100"/><line x1="0" y1="18.8" x2="100" y2="18.8"/><line x1="29.6" y1="0" x2="29.6" y2="100"/><line x1="0" y1="25.6" x2="100" y2="25.6"/><line x1="36.4" y1="0" x2="36.4" y2="100"/><line x1="0" y1="32.4" x2="100" y2="32.4"/><line x1="43.2" y1="0" x2="43.2" y2="100"/><line x1="0" y1="39.2" x2="100" y2="39.2"/><line x1="50" y1="0" x2="50" y2="100"/><line x1="0" y1="46" x2="100" y2="46"/><line x1="56.8" y1="0" x2="56.8" y2="100"/><line x1="0" y1="52.8" x2="100" y2="52.8"/><line x1="63.6" y1="0" x2="63.6" y2="100"/><line x1="0" y1="59.6" x2="100" y2="59.6"/><line x1="70.4" y1="0" x2="70.4" y2="100"/><line x1="0" y1="66.4" x2="100" y2="66.4"/><line x1="77.2" y1="0" x2="77.2" y2="100"/><line x1="0" y1="73.2" x2="100" y2="73.2"/><line x1="84" y1="0" x2="84" y2="100"/><line x1="0" y1="80" x2="100" y2="80"/></g>
              <g fill="#1a1a1a"><rect x="36.4" y="12" width="6.8" height="6.8"/><rect x="56.8" y="12" width="6.8" height="6.8"/><rect x="22.8" y="18.8" width="6.8" height="6.8"/><rect x="70.4" y="25.6" width="6.8" height="6.8"/><rect x="43.2" y="25.6" width="6.8" height="6.8"/><rect x="29.6" y="59.6" width="6.8" height="6.8"/><rect x="56.8" y="59.6" width="6.8" height="6.8"/><rect x="43.2" y="66.4" width="6.8" height="6.8"/><rect x="70.4" y="66.4" width="6.8" height="6.8"/><rect x="22.8" y="73.2" width="6.8" height="6.8"/><rect x="50" y="73.2" width="6.8" height="6.8"/></g>
            </g>
            <circle cx="50" cy="46" r="40.8" fill="none" stroke="#1a1a1a" stroke-width="1.4"/>
            <path transform="translate(2.3 12.7) scale(0.34981)" d="M250.66 208.5m-203.46-124.44v-7.17l-15.021 0.141c-1.91 0-1.801-0.41-1.801-2.894l0.16-9.8-7.589-0.13c-2.33 5.229-5.224 8.68-6.87 9.36l-14.08 6.21v4.42l5.27 0.13c2.34 0 3.3-0.13 3.3 2.63v29.071c0 8.828 4.813 15.309 17.24 15.6 9.34 0.26 15.01-3.881 18.989-7.75l-1.09-3.721c-1.67 1.121-3.021 2.08-5.25 2.08-10.604 0-10.319-8.279-10.319-15.58v-19.696c0-2.9 0.239-2.9 2.19-2.9h14.871zm29.229 46.871c12.14-0.566 23.84-3.18 23.84-14.896 0-8.521-9.355-13.919-19.275-18.19-6.361-2.62-15.58-6.47-15.58-9.52 0-3.57 7.02-10.474 13.77-4.96l11.73 9.8 5.379-1.12-3.021-14.59c-2.77 0.13-4.699 0.276-14.775-1.4-12.41-1.779-27.15 4.433-27.15 15.99 0 7.75 11.18 13.11 20.01 16.689 4.813 2.063 13.37 5.107 13.37 9.787 0 4.521-8.011 5.791-12.55 5.791-7.721 0-16.28-10.35-16.28-10.35h-5.08l2.75 15.459c0.94-0.84 4.42-0.719 5.11-0.42 2.462 0.942 11.413 2.34 17.752 1.93zm31.01-14.76c0 8.551-2.195 13.09-9.1 13.49l0.17 1.396c11.539-0.131 23.3 0 34.57-0.26l0.129-0.721c-5.209 0-9.229-5.51-9.229-12.371v-23.029c0-5.67 6.894-9.25 11.58-8.83 7.281 0.684 11.3 5.36 11.3 9.514v22.606c0 6.895-2.066 11.16-7.438 11.564v1.27h31.688v-0.971c-4.688-0.57-7.986-4.854-7.986-11.313v-23.734c0-5.07 4.406-8.521 12.275-8.65 6.895-0.14 11.021 4.97 11.021 9.8v21.48c0 7.311-2.201 11.85-7.701 12.42v0.971c11.57 0.129 21.07 0.129 32.5 0v-0.721c-6.049 0-8.109-3.98-8.109-12.369v-23.733c0-7.85-4.275-17.229-16.27-17.229-8.121 0-14.09 3.97-17.49 5.13-2.35 0.92-4.01 2.04-4.57 2.04-1.076 0-2.311-0.69-3.85-2.34-2.9-3.063-8.121-4.83-13.65-4.83-7.035 0-14.068 3.97-17.39 5.13-0.39 0.11-2.86 1.35-3.16 1.35-0.54 0-2.75 0-2.75-0.26 0-6.63 0.42-3.33 0.149-8.01h-4.563c-1.356 0-3.729 2.49-6.479 3.56-3.313 1.41-9.93 1.264-12.66 1.96v4.682l7.14 1.37v9.106l-0.127 20.532zm136.14-39.979c-20.4 0-35.98 10.616-35.98 29.106 0 15.582 14.189 26.589 33.219 26.589 14.48 0 26.465-10.471 29.9-17.09 0-2.051-2.059-2.896-3.979-2.896-3.32 5.1-12.686 8.979-16.531 8.816-23.029-0.83-26.75-10.061-27.029-19.701-0.43-10.479 10.889-19.59 20.539-18.88 5.631 0.394 7.58 9.61 12.521 12.934 1.549 0.856 5.115 0.696 7.469 0.29 1.791-0.29 6.59-1.384 6.59-5.521 0-3.438-4.271-7.31-8.379-9.79-4.131-1.909-13.381-3.857-18.34-3.857z" fill="#E60012" stroke="#fff" stroke-width="7" stroke-linejoin="round" paint-order="stroke"/>
            <rect x="16" y="91" width="68" height="4.5" fill="#E60012"/>
        </svg>`,

        // MediaTek 聯發科 — 白底 + 品牌黃色平行四邊形（斜度放緩）+ 字標中的白色 M（同步修正斜度）
        2454: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#fff"/>
            <path d="M20.76,22.79Q22.2,18 27.2,18L92,18Q97,18 95.56,22.79L79.24,77.21Q77.8,82 72.8,82L8,82Q3,82 4.44,77.21Z" fill="#F5A300"/>
            <polygon points="45.64,34 50.16,50.26 55.03,34.03 65.74,34 74.63,66 65.61,66 60.16,46.36 54.54,66 45.53,66 40.08,46.36 34.19,65.98 25.37,65.98 34.97,34.03" fill="#fff"/>
        </svg>`,

        // Delta 台達電 — 白底 + 官方藍色三角徽記（內含白色軌道環與圓點），不放 DELTA 字樣
        2308: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#fff"/>
            <g transform="translate(6 13.76) scale(0.906) translate(-68.74 -111.295)" fill="#0087DC">
              <path d="M117.408,111.295l-48.668,80h97.095Zm9.28,70.683a11.3,11.3,0,0,1-6.133-1.8c-.038.028-.082.064-.129.1-5.509,3.82-11.5,6.269-17.06,6.289-.3,0-.591-.005-.879-.02a12.973,12.973,0,0,1-9.269-4.087,11.574,11.574,0,0,1-3.014-7.188c-.007-.184-.014-.374-.014-.576.072-6.834,4.746-14.218,11.14-20.237,6.414-5.951,14.69-10.512,22.816-10.594a.881.881,0,0,1,.122-.007,12.59,12.59,0,0,1,9.2,3.472,12.008,12.008,0,0,1,3.317,8.617,18.362,18.362,0,0,1-1.548,7.141,11.371,11.371,0,0,1-8.545,18.890m3.772-31.666a8.368,8.368,0,0,0-6.193-2.215h-.082c-6.49,0-14.128,3.980-19.972,9.457-5.9,5.434-9.864,12.382-9.788,17.143,0,.118,0,.247.009.392a7.433,7.433,0,0,0,1.92,4.53,8.691,8.691,0,0,0,6.336,2.7c.222.007.451.018.676.018,4.1.016,9.241-1.9,14.053-5.142a11.367,11.367,0,0,1,14.315-16.790,13.5,13.5,0,0,0,.813-4.456,7.788,7.788,0,0,0-2.087-5.635"/>
            </g>
        </svg>`,

        // Foxconn 鴻海 — 白底 + 官方紅色 H 徽記（外框大寫 H，內部鏤空小寫 h），不放 FOXCONN 字樣
        2317: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#fff"/>
            <!-- 官方路徑原始範圍 x 0~44.5、y 4.4~48.4，放大 1.9 倍置中 -->
            <path transform="translate(7.75 -0.16) scale(1.9)" fill="#E83434" fill-rule="evenodd" d="M26.8,4.4L26.8,17.6L17.9,17.6L17.9,4.4L0,4.4L0,48.4L17.8,48.4L17.8,35.2L26.6,35.2L26.7,48.4L44.5,48.4L44.5,4.4L26.8,4.4ZM40,44L31.2,44L31.2,35.1C31.1,32.8 29.2,31 26.9,30.9L17.9,30.9C15.5,30.9 13.6,32.7 13.4,35.1L13.4,44.1L4.5,44.1L4.5,8.8L13.4,8.8L13.4,22L33.3,22C36.5,22 40,25.6 40,28.8L40,44Z"/>
        </svg>`,

        // ASE 日月光控股 — 太陽人臉造型（日月光品牌logo：日月光三合一人臉）
        3711: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <!-- 深藍鋸齒外圈（太陽光芒） -->
            <path d="M50 8 L54 18 L63 12 L62 23 L72 20 L67 30 L77 31 L69 39 L79 44 L69 46 L76 54 L65 53 L68 64 L58 59 L56 70 L50 62 L44 70 L42 59 L32 64 L35 53 L24 54 L31 46 L21 44 L31 39 L23 31 L33 30 L28 20 L38 23 L37 12 L46 18 Z" fill="#1a2e5a"/>
            <!-- 綠色葉子/樹頂（左上） -->
            <path d="M32 36 Q36 26 44 28 Q46 36 38 42 Z" fill="#2e7d32"/>
            <path d="M28 42 Q30 32 40 34 Q40 44 30 48 Z" fill="#388e3c"/>
            <!-- 臉部底色（橙/肉色） -->
            <ellipse cx="52" cy="52" rx="20" ry="22" fill="#f8a55a"/>
            <!-- 左臉頰（紅） -->
            <ellipse cx="38" cy="52" rx="10" ry="14" fill="#e53935"/>
            <!-- 黃色月牙形笑臉（下方） -->
            <path d="M34 62 Q50 76 66 62 Q58 72 50 72 Q42 72 34 62 Z" fill="#ffeb3b"/>
            <!-- 眼睛 -->
            <circle cx="52" cy="44" r="4" fill="#1a2e5a"/>
            <circle cx="54" cy="43" r="1.5" fill="#fff"/>
        </svg>`,

        // 2357 華碩 ASUS — 白底 + 深藍斜體 ASUS（華碩品牌商標）
        2357: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <text x="50" y="62" text-anchor="middle" font-size="26" font-weight="900" fill="#001e6e" font-family="Arial Black,sans-serif" font-style="italic">ASUS</text>
        </svg>`,

        // Gigabyte 技嘉 — 白底 + 藍色 G 弧 + 右下紅色三角（技嘉品牌商標）
        2376: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <!-- 藍色 G 弧 + 橫向 tab -->
            <path d="M70 20 A30 30 0 1 0 80 50 L58 50 L58 62 L80 62"
                  stroke="#1a5bb0" stroke-width="16" fill="none" stroke-linecap="square"/>
            <!-- 右下紅色三角 -->
            <polygon points="60,62 82,62 82,84" fill="#c1272d"/>
        </svg>`,

        // MSI 微星 — 深紅底 + 白色龍翅形 M（三柱 + 頂部尖齒）
        2377: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#cc0000"/>
            <!-- 左翅 -->
            <path d="M14 80 L14 44 L30 22 L38 30 L24 52 L24 80Z" fill="#fff"/>
            <!-- 右翅（鏡射）-->
            <path d="M86 80 L86 44 L70 22 L62 30 L76 52 L76 80Z" fill="#fff"/>
            <!-- 中多山峠（向上齒）-->
            <path d="M38 80 L38 58 L50 32 L62 58 L62 80Z" fill="#fff"/>
            <!-- 頂部小鑑 -->
            <polygon points="50,16 45,33 55,33" fill="#fff"/>
        </svg>`,

        // Wistron 緯創
        3231: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#0078d4"/>
            <text x="50" y="62" text-anchor="middle" font-size="26" font-weight="900" fill="#fff" font-family="Arial,sans-serif">WIS</text>
        </svg>`,

        // AVC 奇鋐
        3017: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#9c27b0"/>
            <path d="M50 18L82 74H18L50 18Z" fill="none" stroke="#fff" stroke-width="8"/>
            <path d="M50 38L68 68H32L50 38Z" fill="#fff"/>
        </svg>`,

        // Alchip 世芯-KY — 白底 + 藍色點陣箭頭圖案 + alchip 文字
        3661: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <!-- 藍色點陣（斜向箭頭形） -->
            <g fill="#1565c0">
                <circle cx="16" cy="72" r="3.5"/><circle cx="16" cy="64" r="3.5"/>
                <circle cx="16" cy="56" r="3.5"/><circle cx="16" cy="48" r="3"/>
                <circle cx="24" cy="72" r="3.5"/><circle cx="24" cy="64" r="3.5"/>
                <circle cx="24" cy="56" r="3.5"/><circle cx="24" cy="48" r="3"/>
                <circle cx="24" cy="40" r="2.5"/>
                <circle cx="32" cy="64" r="3.5"/><circle cx="32" cy="56" r="3.5"/>
                <circle cx="32" cy="48" r="3"/><circle cx="32" cy="40" r="2.5"/>
                <circle cx="32" cy="32" r="2"/>
                <circle cx="40" cy="56" r="3"/><circle cx="40" cy="48" r="2.5"/>
                <circle cx="40" cy="40" r="2"/><circle cx="40" cy="32" r="1.5"/>
                <circle cx="48" cy="48" r="2"/><circle cx="48" cy="40" r="1.5"/>
                <circle cx="48" cy="32" r="1"/>
            </g>
            <!-- alchip 文字 -->
            <text x="58" y="62" text-anchor="middle" font-size="18" font-weight="700" fill="#1565c0" font-family="Arial,sans-serif">alchip</text>
        </svg>`,

        // Credo Tech 創意
        3443: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#006d6d"/>
            <text x="50" y="62" text-anchor="middle" font-size="28" font-weight="900" fill="#fff" font-family="Arial,sans-serif">CDTG</text>
        </svg>`,

        // Aspeed 信驊
        5274: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#ef6c00"/>
            <text x="50" y="62" text-anchor="middle" font-size="24" font-weight="900" fill="#fff" font-family="Arial,sans-serif">ASMD</text>
        </svg>`,

        // Asmedia 祥碩
        5269: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#0277bd"/>
            <text x="50" y="62" text-anchor="middle" font-size="24" font-weight="900" fill="#fff" font-family="Arial,sans-serif">ASM</text>
        </svg>`,

        // Phison 群聯
        8299: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#00695c"/>
            <text x="50" y="62" text-anchor="middle" font-size="24" font-weight="900" fill="#fff" font-family="Arial,sans-serif">PHN</text>
        </svg>`,

        // Compal 仁寶 — 白底 + 綠色同心 C 弧（外大 C + 內小 C，兩段弧線組成 Ce 標誌）
        2324: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <!-- 外層大 C 弧線（右側開口）-->
            <path d="M74 18 A39 39 0 1 0 74 82" fill="none" stroke="#43a047" stroke-width="17" stroke-linecap="round"/>
            <!-- 內層小 C 弧線（右側開口，居中）-->
            <path d="M64 34 A22 22 0 1 0 64 66" fill="none" stroke="#43a047" stroke-width="10" stroke-linecap="round"/>
        </svg>`,

        // 2353 宏碁 Acer — 白底 + 鮮綠色 acer 小寫字（宏碁品牌商標）
        2353: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <text x="50" y="63" text-anchor="middle" font-size="30" font-weight="700" fill="#83b81a" font-family="Arial Rounded MT Bold,Arial,sans-serif">acer</text>
        </svg>`,

        // SPIL 矽品/京元電子 2449
        2449: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#1565c0"/>
            <text x="50" y="62" text-anchor="middle" font-size="28" font-weight="900" fill="#fff" font-family="Arial,sans-serif">KEE</text>
        </svg>`,

        // Richtek 立積電子 4968
        4968: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#6a1b9a"/>
            <text x="50" y="62" text-anchor="middle" font-size="28" font-weight="900" fill="#fff" font-family="Arial,sans-serif">RTC</text>
        </svg>`,

        // 星宇航空 2646 — 米白底 + 雙翼形 + 星芒
        2646: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#f5f0eb"/>
            <!-- 下翼（深棕） -->
            <polygon points="6,72 32,32 60,32 34,72" fill="#6b4226"/>
            <!-- 上翼（淺棕，向右偏移） -->
            <polygon points="40,76 66,36 94,36 68,76" fill="#8b5e38"/>
            <!-- 四芒星光 -->
            <path d="M80 14 L82 20 L88 18 L84 22 L88 26 L82 24 L80 30 L78 24 L72 26 L76 22 L72 18 L78 20Z" fill="#c89040"/>
        </svg>`,

        // 元大金 2885 — 白底 + 藍色漸層圓，白色十字與人字切割成五塊（官方徽記），不放文字
        2885: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="yt-2885" gradientUnits="userSpaceOnUse" x1="0" y1="6" x2="0" y2="94"><stop offset="0" stop-color="#003b94"/><stop offset="1" stop-color="#00a2ea"/></linearGradient>
              <clipPath id="cp-2885"><circle cx="50" cy="50" r="44"/></clipPath>
            </defs>
            <rect width="100" height="100" rx="22" fill="#fff"/>
            <g clip-path="url(#cp-2885)" fill="url(#yt-2885)">
              <polygon points="0,0 44.6,0 44.6,6 39.3,40 0,40"/><polygon points="100,0 55.4,0 55.4,6 60.7,40 100,40"/>
              <polygon points="0,52 34,52 12.4,100 0,100"/><polygon points="100,52 66,52 87.6,100 100,100"/>
              <path d="M45,56.45A5.4,5.4 0 0 1 55,56.45L72.9,100H27.1Z"/>
            </g>
        </svg>`,
        // === 台灣金融 ===
        // 2891 中信金 CTBC — 白底 + 紅色亮面圓 + 白色草寫 We are family + 綠色方形中信徽記
        2891: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <defs>
                <radialGradient id="rg-2891" cx="0.4" cy="0.3" r="0.75">
                    <stop offset="0" stop-color="#ff5a4a"/>
                    <stop offset="0.6" stop-color="#e3201b"/>
                    <stop offset="1" stop-color="#b8100f"/>
                </radialGradient>
            </defs>
            <rect width="100" height="100" rx="22" fill="#fff"/>
            <circle cx="50" cy="50" r="46" fill="url(#rg-2891)"/>
            <!-- 上方反光 -->
            <ellipse cx="46" cy="20" rx="26" ry="10" fill="#fff" opacity="0.28"/>
            <!-- 草寫字樣：textLength 固定寬度，避免不同字型超出圓 -->
            <text x="50" y="45" text-anchor="middle" font-size="19" fill="#fff" font-style="italic"
                  font-family="'Segoe Script','Brush Script MT',cursive" textLength="54" lengthAdjust="spacingAndGlyphs">We are</text>
            <text x="50" y="67" text-anchor="middle" font-size="22" fill="#fff" font-style="italic"
                  font-family="'Segoe Script','Brush Script MT',cursive" textLength="68" lengthAdjust="spacingAndGlyphs">family</text>
            <!-- 綠色方形徽記（白邊 + 白色中字形） -->
            <rect x="41" y="72" width="18" height="18" fill="#fff"/>
            <rect x="42" y="73" width="16" height="16" fill="#00984A"/>
            <rect x="45.5" y="76.5" width="9" height="9" fill="none" stroke="#fff" stroke-width="2"/>
            <line x1="50" y1="74.5" x2="50" y2="87.5" stroke="#fff" stroke-width="2"/>
        </svg>`,

        // 2882 國泰金 Cathay Financial — 黃底 + 綠色樹形（國泰金品牌商標）
        2882: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#ffd700"/>
            <!-- 樹幹 -->
            <rect x="44" y="64" width="12" height="22" rx="3" fill="#1a7a30"/>
            <!-- 樹冠：多橢圓形成濃密感 -->
            <ellipse cx="50" cy="48" rx="30" ry="24" fill="#2a9840"/>
            <ellipse cx="34" cy="57" rx="18" ry="14" fill="#2a9840"/>
            <ellipse cx="66" cy="57" rx="18" ry="14" fill="#2a9840"/>
            <!-- 深色內層 -->
            <ellipse cx="50" cy="46" rx="18" ry="15" fill="#1a7a30"/>
        </svg>`,

        // 2881 富邦金 Fubon Financial — 白底 + 藍色 F 括號 + 青色 B 括號（富邦品牌）
        2881: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <!-- 藍色左側 F 形括號 -->
            <rect x="14" y="20" width="10" height="60" rx="2" fill="#1565c0"/>
            <rect x="14" y="20" width="36" height="11" rx="2" fill="#1565c0"/>
            <rect x="14" y="44" width="28" height="11" rx="2" fill="#1565c0"/>
            <rect x="14" y="69" width="36" height="11" rx="2" fill="#1565c0"/>
            <!-- 青色右側鏡射括號 -->
            <rect x="76" y="20" width="10" height="60" rx="2" fill="#00bcd4"/>
            <rect x="50" y="20" width="36" height="11" rx="2" fill="#00bcd4"/>
            <rect x="58" y="44" width="28" height="11" rx="2" fill="#00bcd4"/>
            <rect x="50" y="69" width="36" height="11" rx="2" fill="#00bcd4"/>
        </svg>`,

        // 2886 兆豐金 Mega Financial — 金色金屬球體 + S 型絲帶（兆豐金品牌商標）
        2886: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <defs>
                <radialGradient id="mega-gold" cx="38%" cy="34%" r="68%">
                    <stop offset="0%" stop-color="#f0d878"/>
                    <stop offset="35%" stop-color="#c9960e"/>
                    <stop offset="100%" stop-color="#6b4a08"/>
                </radialGradient>
            </defs>
            <circle cx="50" cy="50" r="44" fill="url(#mega-gold)"/>
            <!-- S 型絲帶高光 -->
            <path d="M50 18 Q72 18 72 36 Q72 52 50 50 Q28 48 28 66 Q28 82 50 82"
                  stroke="#f8e898" stroke-width="13" fill="none" stroke-linecap="round" opacity="0.7"/>
            <!-- 高光點 -->
            <circle cx="36" cy="32" r="10" fill="#fff" opacity="0.2"/>
        </svg>`,

        // 2884 珉山金 E.SUN Financial — 青綠圓形 + 白色雙山峠輪廍（E.SUN 商標）
        2884: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <circle cx="50" cy="50" r="50" fill="#00897b"/>
            <!-- 白色雙山峠山形輪廍 -->
            <polyline points="8,76 30,38 50,60 70,28 92,76" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>
        </svg>`,

        // 2887 台新金 Taishin Financial — 白底 + 紅色角方括弧交叉形成 S（台新金商標）
        2887: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <!-- 上方紅色 ⌐ 形 -->
            <path d="M22 18 L22 52 L68 52 L68 44 L30 44 L30 26 L68 26 L68 18 Z" fill="#cc0000"/>
            <!-- 下方紅色 ⌐ 形（鏡射，形成 S 流動）-->
            <path d="M78 82 L78 48 L32 48 L32 56 L70 56 L70 74 L32 74 L32 82 Z" fill="#cc0000"/>
        </svg>`,

        // 2888 新光金 ShinKong Financial — 紅底 + 白色「光」字
        2888: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#cc0000"/>
            <text x="50" y="68" text-anchor="middle" font-size="54" font-weight="700" fill="#fff" font-family="sans-serif">光</text>
        </svg>`,

        // 2890 永豐金 SinoPac Financial — 藍綠底 + 白色弧線
        2890: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#006e9e"/>
            <path d="M0 70 Q50 20 100 70 L100 100 L0 100Z" fill="#00a880"/>
            <path d="M18 60 Q50 18 82 60" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round"/>
        </svg>`,

        // 2892 第一金 First Financial — 森林綠底 + 白色 1st
        2892: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#1a6b3c"/>
            <text x="50" y="64" text-anchor="middle" font-size="36" font-weight="900" fill="#fff" font-family="Arial,sans-serif">1st</text>
        </svg>`,

        // 5880 合庫金 TCFHC — 深綠底 + 白色葉芽曲線
        5880: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#1b6e34"/>
            <path d="M50 82 L50 28 Q50 14 66 14 Q82 14 82 30 Q82 52 50 52" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round"/>
        </svg>`,

        // === 台灣電信 ===
        // 2412 中華電信 CHT — 白底 + 官方藍色條紋圓徽記（內含白色 G 形），不放文字
        2412: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#fff"/>
            <!-- 官方座標 y 軸向上，圓心 (54.15,45.1) 半徑 19.56，以 matrix 翻轉並放大到半徑 44 -->
            <path transform="matrix(2.2495 0 0 -2.2495 -71.81 151.45)" fill="#0069AA" d="M 54.15,64.66 C 51.16,64.66 48.34,64 45.81,62.8 L 62.49,62.8 C 59.96,64 57.13,64.66 54.15,64.66 M 47.89,60.94 L 42.66,60.94 C 41.88,60.37 41.15,59.75 40.46,59.08 L 45.26,59.08 C 46.06,59.79 46.94,60.41 47.89,60.94 M 57.9,55.35 L 70.81,55.35 C 70.41,55.99 69.98,56.62 69.51,57.21 L 57.9,57.21 L 57.9,55.35 M 43.47,57.21 L 38.79,57.21 C 38.32,56.62 37.88,55.99 37.48,55.35 L 42.2,55.35 C 42.58,56 43.01,56.63 43.47,57.21 M 57.9,59.08 L 67.84,59.08 C 67.15,59.75 66.41,60.37 65.63,60.94 L 57.9,60.94 L 57.9,59.08 M 73.71,45.1 C 73.71,45.41 73.7,45.72 73.68,46.03 L 66.94,46.03 C 66.67,46.68 66.37,47.3 66.02,47.9 L 73.51,47.9 C 73.42,48.53 73.3,49.15 73.15,49.76 L 64.74,49.76 C 64.2,50.43 63.6,51.05 62.96,51.62 L 72.6,51.62 C 72.37,52.26 72.11,52.88 71.83,53.48 L 50.37,53.48 L 50.37,44.17 L 57.9,44.17 L 57.9,34.85 L 37.48,34.85 C 37.88,34.21 38.32,33.58 38.79,32.99 L 50.36,32.99 L 50.36,31.13 L 40.46,31.13 C 41.15,30.45 41.88,29.83 42.66,29.27 L 50.36,29.27 L 50.36,27.4 L 45.81,27.4 C 48.34,26.2 51.16,25.54 54.15,25.54 C 57.13,25.54 59.96,26.2 62.49,27.4 L 60.38,27.4 C 61.32,27.93 62.2,28.55 63,29.27 L 65.63,29.27 C 66.41,29.83 67.15,30.45 67.84,31.13 L 64.77,31.13 C 65.24,31.71 65.66,32.34 66.05,32.99 L 69.51,32.99 C 69.98,33.58 70.41,34.21 70.81,34.85 L 66.95,34.85 C 67.19,35.46 67.4,36.08 67.56,36.72 L 71.83,36.72 C 72.11,37.33 72.37,37.94 72.6,38.58 L 67.91,38.58 C 67.99,39.19 68.03,39.8 68.03,40.42 L 68.03,40.44 L 73.15,40.44 C 73.3,41.05 73.42,41.67 73.51,42.3 L 67.91,42.3 C 67.83,42.94 67.71,43.56 67.55,44.17 L 73.68,44.17 C 73.7,44.48 73.71,44.79 73.71,45.1 M 43.47,38.58 L 35.7,38.58 C 35.93,37.94 36.18,37.33 36.47,36.72 L 45.26,36.72 C 44.61,37.29 44.01,37.91 43.47,38.58 M 41.29,42.3 L 34.79,42.3 C 34.88,41.67 34.99,41.05 35.14,40.44 L 42.2,40.44 C 41.86,41.04 41.55,41.66 41.29,42.3 M 40.21,47.9 C 40.21,48.53 40.25,49.15 40.32,49.76 L 35.14,49.76 C 34.99,49.15 34.88,48.53 34.79,47.9 L 40.21,47.9 M 41.29,53.48 L 36.47,53.48 C 36.18,52.88 35.93,52.26 35.7,51.62 L 40.68,51.62 C 40.84,52.26 41.05,52.88 41.29,53.48 M 40.32,46.03 L 34.61,46.03 C 34.59,45.72 34.59,45.41 34.59,45.1 C 34.59,44.79 34.59,44.48 34.61,44.17 L 40.68,44.17 C 40.52,44.77 40.4,45.4 40.32,46.03"/>
        </svg>`,

        // 3045 台灣大 Taiwan Mobile — 多色幾何球形（台灣大哥大品牌商標）
        3045: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <defs><clipPath id="twm-c"><circle cx="50" cy="50" r="44"/></clipPath></defs>
            <circle cx="50" cy="50" r="44" fill="#e04000"/>
            <g clip-path="url(#twm-c)">
                <polygon points="6,6 50,6 28,40" fill="#ff9500"/>
                <polygon points="50,6 94,6 72,40" fill="#c8d400"/>
                <polygon points="94,6 94,50 72,40" fill="#7bc043"/>
                <polygon points="94,50 94,94 72,60" fill="#00acc1"/>
                <polygon points="94,94 50,94 72,60" fill="#1565c0"/>
                <polygon points="50,94 6,94 28,60" fill="#0d47a1"/>
                <polygon points="6,94 6,50 28,60" fill="#b71c1c"/>
                <polygon points="6,50 6,6 28,40" fill="#cc2200"/>
                <polygon points="28,40 50,6 72,40" fill="#f5c000"/>
                <polygon points="72,40 94,50 72,60" fill="#4caf50"/>
                <polygon points="72,60 50,94 28,60" fill="#1e88e5"/>
                <polygon points="28,60 6,50 28,40" fill="#e53935"/>
                <polygon points="28,40 72,40 72,60 28,60" fill="#f57c00"/>
            </g>
        </svg>`,

        // === 台灣工業/材料 ===
        // 2002 中鋼 CSC — 深藍底 + 三條白色水平鋼條（模擬疊層鋼板）+ CSC 文字
        2002: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#1a3c8a"/>
            <!-- 三條水平鋼條，代表鋼鐵疊層 -->
            <rect x="12" y="14" width="76" height="14" rx="3" fill="#fff"/>
            <rect x="12" y="32" width="76" height="14" rx="3" fill="#fff"/>
            <rect x="12" y="50" width="76" height="14" rx="3" fill="#fff"/>
            <!-- CSC 文字 -->
            <text x="50" y="88" text-anchor="middle" font-size="20" font-weight="900"
                  fill="#fff" font-family="Arial Black,Arial,sans-serif" letter-spacing="4">CSC</text>
        </svg>`,

        // 2303 聯電 UMC — 深藍底 + 橙色 UMC 字
        2303: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#00214e"/>
            <text x="50" y="62" text-anchor="middle" font-size="30" font-weight="900" fill="#ff7722" font-family="Arial,sans-serif">UMC</text>
        </svg>`,

        // 1101 台泥 TCC — 白底 + 交叉環形弧（台泥品牌logo：兩個大 p 形狀交叉）
        1101: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <!-- 左側紅色拱形 -->
            <path d="M20 80 L20 40 Q20 14 44 14 Q56 14 56 30 Q56 46 44 46 L32 46 L32 80 Z"
                  fill="none" stroke="#cc2222" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
            <!-- 右側灰色拱形（稍微偏移交叉） -->
            <path d="M46 80 L46 52 Q46 26 70 26 Q82 26 82 42 Q82 58 70 58 L58 58 L58 80 Z"
                  fill="none" stroke="#999" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>`,

        // === 台灣航空 ===
        // 2618 長榮航空 EVA Air — 白底 + 綠色 EVA AIR 文字 + 尾翼地球圖案（長榮航空品牌商標）
        2618: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <!-- 綠色尾翼（矩形） -->
            <rect x="66" y="14" width="22" height="58" rx="3" fill="#1a6e35"/>
            <!-- 地球圓形（白色） -->
            <circle cx="77" cy="44" r="14" fill="#fff"/>
            <!-- 地球緯線 -->
            <ellipse cx="77" cy="44" rx="6" ry="14" fill="none" stroke="#1a6e35" stroke-width="1.5"/>
            <line x1="63" y1="38" x2="91" y2="38" stroke="#1a6e35" stroke-width="1.5"/>
            <line x1="63" y1="44" x2="91" y2="44" stroke="#1a6e35" stroke-width="1.5"/>
            <line x1="63" y1="50" x2="91" y2="50" stroke="#1a6e35" stroke-width="1.5"/>
            <!-- 小圓球（尾翼下方） -->
            <circle cx="77" cy="82" r="8" fill="none" stroke="#1a6e35" stroke-width="2.5"/>
            <line x1="69" y1="82" x2="85" y2="82" stroke="#1a6e35" stroke-width="1.5"/>
            <!-- EVA AIR 文字 -->
            <text x="34" y="42" text-anchor="middle" font-size="17" font-weight="900" fill="#1a6e35" font-family="Arial Black,sans-serif">EVA</text>
            <text x="34" y="62" text-anchor="middle" font-size="17" font-weight="900" fill="#1a6e35" font-family="Arial Black,sans-serif">AIR</text>
        </svg>`,

        // 2610 中華航空 CAL — 深藍底 + 紅色梅花
        2610: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#003e7e"/>
            <circle cx="50" cy="36" r="11" fill="#cc2222"/>
            <circle cx="66" cy="45" r="11" fill="#cc2222"/>
            <circle cx="61" cy="63" r="11" fill="#cc2222"/>
            <circle cx="39" cy="63" r="11" fill="#cc2222"/>
            <circle cx="34" cy="45" r="11" fill="#cc2222"/>
            <circle cx="50" cy="53" r="10" fill="#fff"/>
            <circle cx="50" cy="53" r="6" fill="#cc2222"/>
        </svg>`,

        // === 台灣消費/零售 ===
        // 1216 統一企業 — 白底 + 鴿子造型紅色飛鳥流線絲帶 + 黃橘紅三色弧線
        1216: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <!-- 三條弧線：從底部左側往右上方延伸（左到右為黃、橘、紅） -->
            <path d="M 35 88 C 36 68 42 52 54 40 C 62 32 70 28 76 28" stroke="#ffc107" stroke-width="4.5" fill="none" stroke-linecap="round"/>
            <path d="M 40 88 C 41 70 46 55 57 44 C 65 36 73 32 79 32" stroke="#f57c00" stroke-width="4.5" fill="none" stroke-linecap="round"/>
            <path d="M 45 88 C 46 72 50 58 60 48 C 68 40 76 36 82 36" stroke="#d32f2f" stroke-width="4.5" fill="none" stroke-linecap="round"/>
            <!-- 紅色飛鳥絲帶：從右上方起始（窄），往下轉折後往左穿過三條弧線，逐漸加粗，左方收尾如鴿子頭 -->
            <path d="M 82 20 C 78 18 72 20 66 26 C 60 32 54 40 46 48 C 38 56 28 62 20 62 C 14 62 10 58 12 54 C 14 50 20 50 24 52 L 82 20 Z" fill="none"/>
            <path d="M 80 18 Q 76 16 70 20 Q 64 24 58 32 Q 50 42 40 52 Q 30 62 20 64 Q 12 66 10 60 Q 8 54 14 52 Q 20 50 24 53" stroke="#d32f2f" stroke-width="3" fill="none" stroke-linecap="round"/>
            <!-- 鳥身加粗填充區域（流線型，右窄左寬如鴿子） -->
            <path d="M 78 16 C 72 14 64 18 56 26 C 48 34 40 44 32 52 C 24 60 16 64 12 62 C 8 60 8 56 12 52 C 16 48 22 48 26 50 C 30 52 36 48 44 40 C 52 32 62 22 72 18 Z" fill="#d32f2f"/>
            <!-- 鴿子頭部圓形 -->
            <circle cx="12" cy="58" r="5" fill="#d32f2f"/>
        </svg>`,

        // 2912 統一超 7-Eleven — 白底 + 橘色頂部橫槓（7 的頂部）+ 紅色斜向平行四邊形（7 的主體）
        // + 深綠 ELEVEN 文字（末字母小寫 n，忠實還原 7-Eleven 品牌商標）
        2912: `<svg fill-rule="evenodd" height="2429" viewBox="0 -4.265 272.687 264.957" width="2500" xmlns="http://www.w3.org/2000/svg"><g fill-rule="nonzero"><path d="m1.382-2.254h270.162v261.634h-270.162z" fill="#fff"/><path d="m0-4.265h272.687v264.957h-272.687z" fill="#008061"/><path d="m168.128 243.26v10.607h-65.403v-10.627h-49.49c-4.836 0-8.775-5.055-8.775-11.287l-20.71-209.44c0-6.237 4.837-11.295 10.804-11.295h199.99c5.93 0 10.765 5.058 10.765 11.294l-20.475 209.441c0 6.232-3.94 11.287-8.775 11.287l-47.93.02z" fill="#fff"/><path d="m60.177 41.883h133.887c-13.183 4.942-53.313 32.113-63.336 50.381h-70.434l-.117-50.38z" fill="#f5821f"/><path d="m166.881 186.241c-1.91 18.245-1.989 40.463-1.989 63.8h-58.032c0-23.337.975-45.555 2.886-63.8z" fill="#ed1b2d"/><g fill="#008061"><path d="m77.103 159.877v7.071h-9.282v7.074h9.282v8.105h-21.216v-37.717h21.216v8.401h-9.282v7.066zm49.334 0v7.071h-9.242v7.074h9.242v8.105h-21.176v-37.717h21.176v8.401h-9.242v7.066zm54.366 0v7.071h-9.282v7.074h9.282v8.105h-21.216v-37.717h21.216v8.401h-9.282v7.066zm-87.788-15.467v29.612h9.281v8.105h-21.215v-37.717zm50.545 25.491-4.526-25.49h-10.412l5.927 37.716h15.327l7.176-37.717h-8.852zm42.274-25.491h11.467v37.713h-11.467z"/><path d="m197.3 155.607c.625-4.13 6.475-3.022 6.475-.663v27.183h11.504v-31.967c0-6.778-9.555-9.504-17.9-3.537l-.079 8.985z"/></g><path d="m172.263 139.106c1.17-14.434 20.943-38.005 40.092-44.194v-55.685c-52.689 23.572-86.931 59.222-94.34 99.739z" fill="#ed1b2d"/></g></svg>`,

        // === 台灣科技/半導體（新增）===
        // 2379 瑞昱 Realtek — 橙紅底 + RTK
        2379: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#e05000"/>
            <text x="50" y="64" text-anchor="middle" font-size="28" font-weight="900" fill="#fff" font-family="Arial,sans-serif">RTK</text>
        </svg>`,

        // 3034 聯詠 Novatek — 深綠底 + 白色 N
        3034: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#1a6e35"/>
            <text x="50" y="72" text-anchor="middle" font-size="64" font-weight="900" fill="#fff" font-family="Arial,sans-serif">N</text>
        </svg>`,

        // 2337 旺宏 Macronix — 紫底 + MX
        2337: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#5b21b6"/>
            <text x="50" y="64" text-anchor="middle" font-size="38" font-weight="900" fill="#fff" font-family="Arial,sans-serif">MX</text>
        </svg>`,

        // 2344 華邦電 Winbond — 深藍底 + 白色 W
        2344: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#1e3a8a"/>
            <text x="50" y="72" text-anchor="middle" font-size="62" font-weight="900" fill="#fff" font-family="Arial,sans-serif">W</text>
        </svg>`,

        // 2408 南亞科 Nanya Tech — 白底 + 青色 NANYA 圓潤字體（南亞科品牌商標）
        2408: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <text x="50" y="60" text-anchor="middle" font-size="20" font-weight="700" fill="#00aac8" font-family="Arial Rounded MT Bold,Arial,sans-serif" letter-spacing="0.5">NANYA</text>
        </svg>`,

        // 3481 群創 Innolux — 青綠底 + INNO + LUX
        3481: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#006b6b"/>
            <text x="50" y="50" text-anchor="middle" font-size="24" font-weight="900" fill="#fff" font-family="Arial,sans-serif" letter-spacing="1">INNO</text>
            <text x="50" y="76" text-anchor="middle" font-size="24" font-weight="900" fill="#5effd8" font-family="Arial,sans-serif" letter-spacing="1">LUX</text>
        </svg>`,

        // 2409 友達 AUO — 白底 + 深藍 AUO 粗體文字（符合品牌）
        2409: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <text x="50" y="62" text-anchor="middle" font-size="36" font-weight="900" fill="#0070b8" font-family="Arial Black,sans-serif" letter-spacing="-1">AUO</text>
        </svg>`,

        // 6488 環球晶 GlobalWafers — 深藍底 + 晶圓圓 + GW
        6488: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#1a237e"/>
            <circle cx="50" cy="42" r="26" fill="none" stroke="#7eb8ff" stroke-width="5"/>
            <circle cx="50" cy="42" r="14" fill="none" stroke="#7eb8ff" stroke-width="3"/>
            <text x="50" y="47" text-anchor="middle" font-size="16" font-weight="900" fill="#fff" font-family="Arial,sans-serif">GW</text>
            <text x="50" y="82" text-anchor="middle" font-size="13" font-weight="700" fill="#7eb8ff" font-family="Arial,sans-serif">Wafers</text>
        </svg>`,

        // 2327 國巨 Yageo — 白底 + 深綠色 YAGEO 粗體（國巨品牌商標）
        2327: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <text x="50" y="62" text-anchor="middle" font-size="22" font-weight="900" fill="#007555" font-family="Arial Black,sans-serif" letter-spacing="0.5">YAGEO</text>
        </svg>`,

        // 2301 光寶科 Lite-On — 藍底 + 橙色菱形 + LO
        2301: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#1e40af"/>
            <polygon points="50,20 76,50 50,80 24,50" fill="#f59e0b"/>
            <text x="50" y="57" text-anchor="middle" font-size="20" font-weight="900" fill="#fff" font-family="Arial,sans-serif">LO</text>
        </svg>`,

        // 2356 英業達 Inventec — 深藍底 + INV
        2356: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#002d6a"/>
            <text x="50" y="64" text-anchor="middle" font-size="32" font-weight="900" fill="#fff" font-family="Arial,sans-serif">INV</text>
        </svg>`,

        // 2345 智邦 Accton — 深藍底 + ACT
        2345: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#003399"/>
            <text x="50" y="64" text-anchor="middle" font-size="32" font-weight="900" fill="#fff" font-family="Arial,sans-serif">ACT</text>
        </svg>`,

        // 2498 宏達電 HTC — 深青底 + HTC
        2498: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#003d4e"/>
            <text x="50" y="64" text-anchor="middle" font-size="32" font-weight="900" fill="#fff" font-family="Arial,sans-serif">HTC</text>
        </svg>`,

        // 6669 緯穎 Wiwynn — 深藍底 + 白色 W
        6669: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#003e7e"/>
            <text x="50" y="72" text-anchor="middle" font-size="66" font-weight="900" fill="#fff" font-family="Arial,sans-serif">W</text>
        </svg>`,

        // 2383 台光電 TPBG — 深藍底 + TPBG
        2383: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#003399"/>
            <text x="50" y="54" text-anchor="middle" font-size="22" font-weight="900" fill="#fff" font-family="Arial,sans-serif" letter-spacing="0.5">TPBG</text>
            <text x="50" y="76" text-anchor="middle" font-size="14" font-weight="700" fill="#f5a500" font-family="sans-serif" opacity="0.9">台光電</text>
        </svg>`,

        // 3533 嘉澤 Lotes — 深藍底 + Lotes
        3533: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#1e3a8a"/>
            <text x="50" y="62" text-anchor="middle" font-size="24" font-weight="900" fill="#fff" font-family="Arial,sans-serif">Lotes</text>
        </svg>`,

        // 2059 川湖 King Slide — 深黑底 + 金色 KING SLIDE
        2059: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#1a1a2e"/>
            <text x="50" y="46" text-anchor="middle" font-size="20" font-weight="900" fill="#f5c842" font-family="Arial,sans-serif">KING</text>
            <text x="50" y="70" text-anchor="middle" font-size="20" font-weight="900" fill="#f5c842" font-family="Arial,sans-serif">SLIDE</text>
        </svg>`,

        // 3653 健策 Amergent — 深綠底 + AMS
        3653: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#166534"/>
            <text x="50" y="64" text-anchor="middle" font-size="30" font-weight="900" fill="#fff" font-family="Arial,sans-serif">AMS</text>
        </svg>`,

        // === 台灣航運 ===
        // 2603 長榮 Evergreen — 深綠底 + 白色 E（四橫）
        2603: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#004b2d"/>
            <rect x="24" y="18" width="10" height="64" rx="2" fill="#fff"/>
            <rect x="24" y="18" width="52" height="10" rx="2" fill="#fff"/>
            <rect x="24" y="45" width="40" height="10" rx="2" fill="#fff"/>
            <rect x="24" y="72" width="52" height="10" rx="2" fill="#fff"/>
        </svg>`,

        // 2609 陽明 Yang Ming — 深藍底 + YML
        2609: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#002b7f"/>
            <text x="50" y="64" text-anchor="middle" font-size="30" font-weight="900" fill="#fff" font-family="Arial,sans-serif">YML</text>
        </svg>`,

        // 2615 萬海 Wan Hai — 橙紅底 + WHL
        2615: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#e54d00"/>
            <text x="50" y="64" text-anchor="middle" font-size="30" font-weight="900" fill="#fff" font-family="Arial,sans-serif">WHL</text>
        </svg>`,

        // 2633 台灣高鐵 THSR — 紅底 + 高鐵 + 速度線
        2633: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#c00000"/>
            <text x="50" y="48" text-anchor="middle" font-size="24" font-weight="900" fill="#fff" font-family="sans-serif">高鐵</text>
            <rect x="16" y="56" width="68" height="6" rx="3" fill="#fff"/>
            <rect x="24" y="66" width="56" height="5" rx="2.5" fill="#fff" opacity="0.65"/>
            <rect x="34" y="74" width="44" height="4" rx="2" fill="#fff" opacity="0.35"/>
        </svg>`,

        // === 台灣工業 ===
        // 1301 台塑 Formosa Plastics — 白底 + 藍色波浪線 + 人字形 + 菱形（台塑品牌logo）
        1301: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <!-- 左側波浪線 -->
            <path d="M8 36 Q14 28 20 36 Q26 44 32 36" stroke="#1565c0" stroke-width="5" fill="none" stroke-linecap="round"/>
            <path d="M8 50 Q14 42 20 50 Q26 58 32 50" stroke="#1565c0" stroke-width="5" fill="none" stroke-linecap="round"/>
            <path d="M8 64 Q14 56 20 64 Q26 72 32 64" stroke="#1565c0" stroke-width="5" fill="none" stroke-linecap="round"/>
            <!-- 右側波浪線 -->
            <path d="M68 36 Q74 28 80 36 Q86 44 92 36" stroke="#1565c0" stroke-width="5" fill="none" stroke-linecap="round"/>
            <path d="M68 50 Q74 42 80 50 Q86 58 92 50" stroke="#1565c0" stroke-width="5" fill="none" stroke-linecap="round"/>
            <path d="M68 64 Q74 56 80 64 Q86 72 92 64" stroke="#1565c0" stroke-width="5" fill="none" stroke-linecap="round"/>
            <!-- 中央人字形（上方） -->
            <path d="M36 46 L50 28 L64 46" stroke="#1565c0" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
            <!-- 中央菱形（下方） -->
            <path d="M50 55 L62 66 L50 77 L38 66 Z" fill="#1565c0"/>
            <!-- 菱形內白色小菱形 -->
            <path d="M50 62 L56 66 L50 70 L44 66 Z" fill="#fff"/>
        </svg>`,

        // 1303 南亞 Nanya Plastics — 深綠底 + NPC
        1303: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#1a6e35"/>
            <text x="50" y="64" text-anchor="middle" font-size="34" font-weight="900" fill="#fff" font-family="Arial,sans-serif">NPC</text>
        </svg>`,

        // 6770 力積電 PSMC — 白底橢圓 + 4象限彩色三角（PSMC 實際 logo）
        6770: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <defs><clipPath id="psmc-c"><ellipse cx="50" cy="50" rx="46" ry="34"/></clipPath></defs>
            <!-- 藍紫橢圓背景 -->
            <ellipse cx="50" cy="50" rx="46" ry="34" fill="#5c6bc0"/>
            <!-- NW 青色三角 -->
            <polygon points="4,28 50,32 36,50" fill="#26c6da" clip-path="url(#psmc-c)"/>
            <!-- NE 紅色三角 -->
            <polygon points="50,32 96,28 64,50" fill="#e53935" clip-path="url(#psmc-c)"/>
            <!-- SE 青色三角 -->
            <polygon points="64,50 96,72 50,68" fill="#26c6da" clip-path="url(#psmc-c)"/>
            <!-- SW 紅色三角 -->
            <polygon points="36,50 50,68 4,72" fill="#e53935" clip-path="url(#psmc-c)"/>
            <!-- 中央白色菱形 -->
            <polygon points="50,32 64,50 50,68 36,50" fill="#fff"/>
            <!-- 中央藍點 -->
            <circle cx="50" cy="50" r="7" fill="#5c6bc0"/>
        </svg>`,

        // 1210 大成 DaChan — 紅色六邊形徽章 + 白字
        1210: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <!-- 紅色六邊形 -->
            <path d="M50 8 L86 28 L86 72 L50 92 L14 72 L14 28 Z" fill="#cc2222"/>
            <!-- 黃色細邊框 -->
            <path d="M50 14 L82 32 L82 68 L50 86 L18 68 L18 32 Z" fill="none" stroke="#f5c842" stroke-width="2.5"/>
            <!-- 白色中文「大成」 -->
            <text x="50" y="46" text-anchor="middle" font-size="20" font-weight="900" fill="#fff" font-family="sans-serif">大成</text>
            <!-- 白色英文 DaChan -->
            <text x="50" y="66" text-anchor="middle" font-size="12" font-weight="700" fill="#fff" font-family="Arial,sans-serif">DaChan</text>
        </svg>`,

        // 5483 中美晶 SAS — 深藍底 + 白色 SAS 粗體
        5483: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <circle cx="50" cy="50" r="44" fill="#003087"/>
            <text x="50" y="62" text-anchor="middle" font-size="34" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">SAS</text>
        </svg>`,

        // 1722 台肥 Taiwan Fertilizer — 白底 + 紅色同心圓 + 工人形象 + 資字
        1722: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <!-- 同心圓（紅色） -->
            <circle cx="50" cy="48" r="40" fill="none" stroke="#cc2222" stroke-width="5"/>
            <circle cx="50" cy="48" r="30" fill="none" stroke="#cc2222" stroke-width="4"/>
            <circle cx="50" cy="48" r="18" fill="#cc2222"/>
            <!-- 工人輪廓（白色） -->
            <circle cx="50" cy="36" r="6" fill="#fff"/>
            <path d="M44 44 Q50 56 56 44" stroke="#fff" stroke-width="4" fill="none"/>
            <line x1="44" y1="50" x2="50" y2="58" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
            <line x1="56" y1="50" x2="50" y2="58" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
            <!-- 底部文字 -->
            <text x="50" y="96" text-anchor="middle" font-size="12" font-weight="700" fill="#cc2222" font-family="sans-serif">資</text>
        </svg>`,

        // 1802 台玻 Taiwan Glass — 白底 + 紅色菱形 + 白色橫切紋
        1802: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <!-- 紅色菱形（正方形旋轉45°） -->
            <path d="M50 10 L90 50 L50 90 L10 50 Z" fill="#cc2222"/>
            <!-- 白色橫切線 -->
            <line x1="18" y1="36" x2="82" y2="36" stroke="#fff" stroke-width="6"/>
            <line x1="10" y1="50" x2="90" y2="50" stroke="#fff" stroke-width="6"/>
            <line x1="18" y1="64" x2="82" y2="64" stroke="#fff" stroke-width="6"/>
        </svg>`,

        // 2049 上銀 Hiwin — 深藍底 + HIWIN + 紅線
        2049: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#003399"/>
            <text x="50" y="52" text-anchor="middle" font-size="18" font-weight="900" fill="#fff" font-family="Arial,sans-serif" letter-spacing="0.5">HIWIN</text>
            <rect x="22" y="60" width="56" height="5" rx="2.5" fill="#e52020"/>
        </svg>`,

        // 2207 和泰車 — 深藍底 + HT + 和泰
        2207: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#003399"/>
            <text x="50" y="52" text-anchor="middle" font-size="34" font-weight="900" fill="#fff" font-family="Arial,sans-serif">HT</text>
            <text x="50" y="76" text-anchor="middle" font-size="17" font-weight="700" fill="#f5c842" font-family="sans-serif">和泰車</text>
        </svg>`,

        // === 台灣金融/租賃 ===
        // 5871 中租-KY Chailease — 白底 + 金棕色四叉交扣圓圈（中租品牌logo）
        5871: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <!-- 中間方形空洞 -->
            <!-- 上方圓環 -->
            <path d="M42 20 Q50 12 58 20 Q66 28 58 36 L50 36 L50 28 Q54 24 50 20 Q46 16 42 20 Z" fill="none" stroke="#8b6914" stroke-width="7" stroke-linecap="round"/>
            <!-- 右方圓環 -->
            <path d="M80 42 Q88 50 80 58 Q72 66 64 58 L64 50 L72 50 Q76 54 80 50 Q84 46 80 42 Z" fill="none" stroke="#8b6914" stroke-width="7" stroke-linecap="round"/>
            <!-- 下方圓環 -->
            <path d="M58 80 Q50 88 42 80 Q34 72 42 64 L50 64 L50 72 Q46 76 50 80 Q54 84 58 80 Z" fill="none" stroke="#8b6914" stroke-width="7" stroke-linecap="round"/>
            <!-- 左方圓環 -->
            <path d="M20 58 Q12 50 20 42 Q28 34 36 42 L36 50 L28 50 Q24 46 20 50 Q16 54 20 58 Z" fill="none" stroke="#8b6914" stroke-width="7" stroke-linecap="round"/>
            <!-- 中央連接區域 -->
            <rect x="42" y="42" width="16" height="16" fill="#fff" stroke="#8b6914" stroke-width="3"/>
        </svg>`,

        // 2347 聯強 Synnex — 藍底 + SYN + NEX（金色）
        2347: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#0052cc"/>
            <text x="50" y="52" text-anchor="middle" font-size="22" font-weight="900" fill="#fff" font-family="Arial,sans-serif">SYN</text>
            <text x="50" y="78" text-anchor="middle" font-size="22" font-weight="900" fill="#f59e0b" font-family="Arial,sans-serif">NEX</text>
        </svg>`,

        // === 台灣餐飲娛樂 ===
        // 2727 王品 — 深紅底 + 白色「王品」
        2727: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#cc0000"/>
            <text x="50" y="62" text-anchor="middle" font-size="36" font-weight="900" fill="#fff" font-family="sans-serif">王品</text>
        </svg>`,

        // 2723 美食-KY (85°C Daily Cafe) — 紅色圓形 + 白色 85°C + Daily Cafe 字樣（85°C品牌商標）
        2723: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="50" fill="#cc0033"/>
            <text x="50" y="46" text-anchor="middle" font-size="32" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">85°C</text>
            <text x="50" y="65" text-anchor="middle" font-size="13" font-weight="600" fill="#fff" font-family="Georgia,serif" font-style="italic">Daily</text>
            <text x="50" y="79" text-anchor="middle" font-size="13" font-weight="600" fill="#fff" font-family="Georgia,serif" font-style="italic">Cafe</text>
        </svg>`,

        // 3293 鈊象 IGS — 紫底 + 金色 IGS
        3293: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#4a0e8f"/>
            <text x="50" y="64" text-anchor="middle" font-size="36" font-weight="900" fill="#f5c842" font-family="Arial,sans-serif">IGS</text>
        </svg>`,

        // 2347 聯強 → already defined above
        // 2731 雄獅旅遊 Lion Travel — 白底 + 紅色獅頭側臉（面向左，張口）+ 白色弧線切出往右下飄的鬃毛
        2731: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#fff"/>
            <!-- 獅頭剪影：左側為有稜角的側臉（額、鼻、張口、下巴），右側為圓弧鬃毛 -->
            <path fill="#EE3B43" d="M22,22 L16,32 L8,42 L10,47 L15,50 L25,53 L14,57 L17,64 L30,70 L36,86 C44,94 56,97 68,92 C86,84 96,64 94,44 C92,22 74,6 52,6 C40,6 28,12 22,22 Z"/>
            <!-- 白色弧線：臉與鬃毛分界、鬃毛紋路、眼睛 -->
            <g fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round">
                <path d="M30,14 C40,30 42,52 34,72"/>
                <path d="M36,24 Q62,16 86,30"/>
                <path d="M40,42 Q66,36 92,54"/>
                <path d="M39,58 Q64,56 84,80"/>
                <path d="M35,74 Q52,76 62,94"/>
                <path d="M18,36 L26,34.5"/>
            </g>
        </svg>`,

        // === 台灣半導體/電子 ===
        // 1102 亞泥 Asia Cement — 白底 + 藍色 AC 雙字
        1102: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <circle cx="50" cy="50" r="44" fill="#003087"/>
            <text x="50" y="64" text-anchor="middle" font-size="44" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">AC</text>
        </svg>`,

        // 1402 遠東新 Far Eastern New Century — 橘底 + FE
        1402: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <circle cx="50" cy="50" r="44" fill="#f57c00"/>
            <text x="50" y="64" text-anchor="middle" font-size="44" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">FE</text>
        </svg>`,

        // 6223 旺矽 MPI — 深海軍藍底 + 金黃色 MPI 粗體（旺矽科技品牌商標）
        6223: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#001a4e"/>
            <text x="50" y="64" text-anchor="middle" font-size="40" font-weight="900" fill="#f5c000" font-family="Arial Black,sans-serif">MPI</text>
        </svg>`,

        // 3037 欣興 Unimicron — 紅底 + UMC風格 + 白字
        3037: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#c62828"/>
            <text x="50" y="48" text-anchor="middle" font-size="16" font-weight="700" fill="#fff" font-family="Arial,sans-serif">UMC</text>
            <text x="50" y="70" text-anchor="middle" font-size="11" font-weight="600" fill="#ffcdd2" font-family="Arial,sans-serif">Unimicron</text>
        </svg>`,

        // 8046 南電 Nan Ya PCB — 綠底 + 電路板風格
        8046: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#1b5e20"/>
            <!-- 電路板線條 -->
            <line x1="20" y1="35" x2="50" y2="35" stroke="#a5d6a7" stroke-width="3"/>
            <line x1="50" y1="35" x2="50" y2="20" stroke="#a5d6a7" stroke-width="3"/>
            <line x1="80" y1="65" x2="50" y2="65" stroke="#a5d6a7" stroke-width="3"/>
            <line x1="50" y1="65" x2="50" y2="80" stroke="#a5d6a7" stroke-width="3"/>
            <circle cx="20" cy="35" r="5" fill="#69f0ae"/>
            <circle cx="80" cy="65" r="5" fill="#69f0ae"/>
            <text x="50" y="58" text-anchor="middle" font-size="22" font-weight="900" fill="#fff" font-family="Arial,sans-serif">NPC</text>
        </svg>`,

        // 3702 大聯大 WPG Holdings — 藍底 + WPG
        3702: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#0044aa"/>
            <text x="50" y="64" text-anchor="middle" font-size="30" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">WPG</text>
        </svg>`,

        // 3036 文曄 Wah Lee — 紫色球形 + 白色橫帶 + 粉紅箭頭元素（文曄品牌商標）
        3036: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <defs><clipPath id="wl-c"><circle cx="50" cy="50" r="44"/></clipPath></defs>
            <circle cx="50" cy="50" r="44" fill="#6a0dad"/>
            <!-- 白色橫向帶狀（緯線） -->
            <path d="M8 34 Q50 26 92 34" stroke="#fff" stroke-width="7" fill="none" clip-path="url(#wl-c)" stroke-linecap="round"/>
            <path d="M8 50 Q50 46 92 50" stroke="#fff" stroke-width="7" fill="none" clip-path="url(#wl-c)" stroke-linecap="round"/>
            <path d="M8 66 Q50 70 92 66" stroke="#fff" stroke-width="7" fill="none" clip-path="url(#wl-c)" stroke-linecap="round"/>
            <!-- 粉紅箭頭元素（右上角） -->
            <path d="M62 26 Q72 14 84 22 Q90 30 82 40 Q70 32 62 26 Z" fill="#e91e8c" clip-path="url(#wl-c)"/>
        </svg>`,

        // 2637 慧洋KY Kuang Yang — 深藍底 + 錨形 + KY
        2637: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#1a237e"/>
            <!-- 錨形 -->
            <line x1="50" y1="25" x2="50" y2="75" stroke="#90caf9" stroke-width="5"/>
            <line x1="30" y1="38" x2="70" y2="38" stroke="#90caf9" stroke-width="5"/>
            <path d="M30 75 Q50 85 70 75" stroke="#90caf9" stroke-width="4" fill="none"/>
            <circle cx="50" cy="25" r="8" fill="none" stroke="#90caf9" stroke-width="4"/>
        </svg>`,

        // 2606 裕民 U-Ming Marine — 深藍底 + 船形波浪 + UM
        2606: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#0d47a1"/>
            <!-- 波浪線 -->
            <path d="M10 70 Q25 60 40 70 Q55 80 70 70 Q85 60 95 70" stroke="#90caf9" stroke-width="4" fill="none"/>
            <text x="50" y="58" text-anchor="middle" font-size="28" font-weight="900" fill="#fff" font-family="Arial,sans-serif">UM</text>
        </svg>`,

        // 1215 卜蜂 Charoen Pokphand — 金黃圓底 + 紅色外框 + 紅色 CP
        1215: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="50" fill="#cc0000"/>
            <rect x="5" y="5" width="90" height="90" rx="45" fill="#ffd700"/>
            <text x="50" y="62" text-anchor="middle" font-size="40" font-weight="900" fill="#cc0000" font-family="Arial Black,sans-serif">CP</text>
        </svg>`,

        // 6239 力成 Powertech Tech — 橙底 + PTC
        6239: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#e65100"/>
            <text x="50" y="64" text-anchor="middle" font-size="26" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">PTC</text>
        </svg>`,

        // 3105 穩懋 Win Semiconductors — 深藍底 + WIN
        3105: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#283593"/>
            <text x="50" y="64" text-anchor="middle" font-size="28" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">WIN</text>
        </svg>`,

        // 2382 廣達 Quanta — 白底 + 藍色 Q 圓形
        2382: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <circle cx="50" cy="50" r="40" fill="#003087"/>
            <text x="50" y="62" text-anchor="middle" font-size="50" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">Q</text>
        </svg>`,

        // 2357 duplicate → updated above (earlier entry wins since updated)
        // 2353 duplicate → updated above (earlier entry wins since updated)

        // 2395 研華 Advantech — 藍底 + ADV
        2395: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#004f9f"/>
            <text x="50" y="48" text-anchor="middle" font-size="22" font-weight="900" fill="#fff" font-family="Arial,sans-serif">ADV</text>
            <text x="50" y="72" text-anchor="middle" font-size="13" font-weight="600" fill="#ffd600" font-family="Arial,sans-serif">ANTECH</text>
        </svg>`,

        // 3008 大立光 Largan — 白底 + 亮藍色 LARGAN 粗體字（品牌 wordmark）
        3008: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <!-- LARGAN 品牌名稱兩行 -->
            <text x="50" y="46" text-anchor="middle" font-size="22" font-weight="900"
                  fill="#0083ca" font-family="Arial Black,sans-serif" letter-spacing="2">LAR</text>
            <text x="50" y="70" text-anchor="middle" font-size="22" font-weight="900"
                  fill="#0083ca" font-family="Arial Black,sans-serif" letter-spacing="2">GAN</text>
            <!-- 底部藍線裝飾 -->
            <rect x="14" y="78" width="72" height="4" rx="2" fill="#0083ca"/>
        </svg>`,

        // 4904 遠傳 Far EasTone — 橘底 + FET
        4904: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#e65800"/>
            <text x="50" y="64" text-anchor="middle" font-size="30" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">FET</text>
        </svg>`,

        // 4938 和碩 Pegatron — 深藍底 + P 幾何
        4938: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#002366"/>
            <text x="50" y="64" text-anchor="middle" font-size="50" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">P</text>
        </svg>`,

        // 5347 世界先進 Vanguard — 橙紅底 + VIS
        5347: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#bf360c"/>
            <text x="50" y="64" text-anchor="middle" font-size="34" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">VIS</text>
        </svg>`,

        // 1201 味全 Wei Chuan — 白底 + 5 個紅色圓形（上3下2排列，味全品牌商標）
        1201: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <circle cx="22" cy="36" r="16" fill="#e50000"/>
            <circle cx="50" cy="36" r="16" fill="#e50000"/>
            <circle cx="78" cy="36" r="16" fill="#e50000"/>
            <circle cx="36" cy="68" r="16" fill="#e50000"/>
            <circle cx="64" cy="68" r="16" fill="#e50000"/>
        </svg>`,

        // 1560 中砂 KINIK — 白底 + 橘色 C 弧環 + 藍色 KINIK 文字（中砂品牌商標）
        1560: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <!-- 橘色弧環（C 形，開口朝右） -->
            <path d="M46 14 A28 28 0 1 0 46 86" stroke="#f07020" stroke-width="14" fill="none" stroke-linecap="round"/>
            <!-- 藍色 KINIK 文字 -->
            <text x="70" y="57" text-anchor="middle" font-size="16" font-weight="900" fill="#1565c0" font-family="Arial Black,sans-serif">KINIK</text>
        </svg>`,

        // 1611 中電 — 藍色圓形 + 白色對稱方括弧交叉符號（中電品牌商標）
        1611: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <circle cx="50" cy="50" r="48" fill="#1e54be"/>
            <!-- 左側 C 型方括弧 -->
            <path d="M24 30 L24 70 L44 70 L44 62 L32 62 L32 38 L44 38 L44 30 Z" fill="#fff"/>
            <!-- 右側反向 C 型方括弧 -->
            <path d="M76 30 L76 70 L56 70 L56 62 L68 62 L68 38 L56 38 L56 30 Z" fill="#fff"/>
            <!-- 中央連結橫條 -->
            <rect x="38" y="44" width="24" height="12" fill="#fff"/>
        </svg>`,

        // === AI 主題台股 ===
        // 6805 富世達 FSK — 深灰底 + FSK
        6805: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#37474f"/>
            <text x="50" y="64" text-anchor="middle" font-size="36" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">FSK</text>
        </svg>`,

        // 6442 光聖 Luxtera — 深紫底 + 光子波形
        6442: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#4a148c"/>
            <path d="M14 50 Q26 30 38 50 Q50 70 62 50 Q74 30 86 50" stroke="#ce93d8" stroke-width="7" fill="none" stroke-linecap="round"/>
            <text x="50" y="82" text-anchor="middle" font-size="14" font-weight="700" fill="#fff" font-family="Arial,sans-serif">LUXTERA</text>
        </svg>`,

        // 3081 聯亞 UAM — 深藍底 + UAM
        3081: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#003366"/>
            <text x="50" y="64" text-anchor="middle" font-size="34" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">UAM</text>
        </svg>`,

        // === PCB / 電子材料 ===
        // 2313 華通 PCB — 橙底 + HTC
        2313: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#bf360c"/>
            <text x="50" y="64" text-anchor="middle" font-size="34" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">HTC</text>
        </svg>`,

        // 2367 燿華 PCB — 深棕底 + YHC
        2367: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#4e342e"/>
            <text x="50" y="64" text-anchor="middle" font-size="34" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">YHC</text>
        </svg>`,

        // 3044 健鼎 PCB — 藍底 + TTM
        3044: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#1565c0"/>
            <text x="50" y="64" text-anchor="middle" font-size="30" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">TTM</text>
        </svg>`,

        // 3374 精材 Xintec — 青藍底 + XTC
        3374: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#006064"/>
            <text x="50" y="64" text-anchor="middle" font-size="30" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">XTC</text>
        </svg>`,

        // === 太陽能/新能源 ===
        // 6244 茂迪 Motech — 橙黃底 + 太陽形 + MOT
        6244: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#f57f17"/>
            <!-- 太陽放射線 -->
            <circle cx="50" cy="44" r="18" fill="#fff"/>
            <line x1="50" y1="14" x2="50" y2="22" stroke="#fff" stroke-width="4"/>
            <line x1="50" y1="66" x2="50" y2="74" stroke="#fff" stroke-width="4"/>
            <line x1="20" y1="44" x2="28" y2="44" stroke="#fff" stroke-width="4"/>
            <line x1="72" y1="44" x2="80" y2="44" stroke="#fff" stroke-width="4"/>
            <text x="50" y="90" text-anchor="middle" font-size="15" font-weight="900" fill="#fff" font-family="Arial,sans-serif">Motech</text>
        </svg>`,

        // 6443 元晶 Sino-American — 黃底 + 藍色 SA
        6443: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fdd835"/>
            <text x="50" y="64" text-anchor="middle" font-size="40" font-weight="900" fill="#0d47a1" font-family="Arial Black,sans-serif">SA</text>
        </svg>`,

        // === IC 設計/半導體 ===
        // 3227 原相 PixArt — 深藍底 + PAI
        3227: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#1a237e"/>
            <text x="50" y="64" text-anchor="middle" font-size="32" font-weight="900" fill="#7986cb" font-family="Arial Black,sans-serif">PAI</text>
        </svg>`,

        // 6415 矽力-KY Silergy — 綠底 + SLG
        6415: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#1b5e20"/>
            <text x="50" y="64" text-anchor="middle" font-size="30" font-weight="900" fill="#a5d6a7" font-family="Arial Black,sans-serif">SLG</text>
        </svg>`,

        // 4966 譜瑞-KY Parade — 深紫底 + PRD
        4966: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#4a148c"/>
            <text x="50" y="64" text-anchor="middle" font-size="30" font-weight="900" fill="#e1bee7" font-family="Arial Black,sans-serif">PRD</text>
        </svg>`,

        // 3558 神準 Sercomm — 深青底 + SRC
        3558: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#006064"/>
            <text x="50" y="64" text-anchor="middle" font-size="30" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">SRC</text>
        </svg>`,

        // 2363 矽統 SiS — 橙紅底 + SiS
        2363: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#d84315"/>
            <text x="50" y="64" text-anchor="middle" font-size="36" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">SiS</text>
        </svg>`,

        // 6462 神盾 EGIS — 深藍底 + 盾形
        6462: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#002255"/>
            <!-- 盾形 -->
            <path d="M50 16 L78 28 L78 54 Q78 76 50 88 Q22 76 22 54 L22 28 Z" fill="#0044aa"/>
            <text x="50" y="58" text-anchor="middle" font-size="22" font-weight="900" fill="#fff" font-family="Arial,sans-serif">EGIS</text>
        </svg>`,

        // 2458 義隆 Elan — 橙底 + Elan
        2458: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#e65100"/>
            <text x="50" y="64" text-anchor="middle" font-size="30" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">Elan</text>
        </svg>`,

        // 2388 威盛 VIA Tech — 青綠底 + VIA
        2388: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#00838f"/>
            <text x="50" y="64" text-anchor="middle" font-size="36" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">VIA</text>
        </svg>`,

        // 3264 欣銓 SCI — 深藍底 + SCI
        3264: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#003399"/>
            <text x="50" y="64" text-anchor="middle" font-size="34" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">SCI</text>
        </svg>`,

        // 8150 南茂 Chipmos — 深紅底 + CMT
        8150: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#b71c1c"/>
            <text x="50" y="64" text-anchor="middle" font-size="30" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">CMT</text>
        </svg>`,

        // 6147 頎邦 Chipbond — 深青底 + CBT
        6147: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#004d40"/>
            <text x="50" y="64" text-anchor="middle" font-size="30" font-weight="900" fill="#80cbc4" font-family="Arial Black,sans-serif">CBT</text>
        </svg>`,

        // 2492 華新科 Walsin — 深藍底 + 白色 WL
        2492: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#003366"/>
            <text x="50" y="64" text-anchor="middle" font-size="40" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">WL</text>
        </svg>`,

        // 2354 鴻準 Foxconn Tech — 深灰底 + FTL
        2354: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#212121"/>
            <text x="50" y="64" text-anchor="middle" font-size="30" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">FTL</text>
        </svg>`,

        // 2474 可成 Catcher — 白底 + 藍色 CATCHER 橫幅（平行四邊形背景 + 白字）
        2474: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="12" fill="#fff"/>
            <!-- 藍色橫幅（左右斜角平行四邊形）-->
            <path d="M8 36 L20 26 L92 26 L80 74 L8 74 Z" fill="#1e3a8a"/>
            <text x="48" y="58" text-anchor="middle" font-size="17" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif" letter-spacing="0">CATCHER</text>
        </svg>`,

        // === 工業/汽車/機械 ===
        // 1590 亞德客-KY AirTAC — 深藍底 + AT
        1590: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#1a237e"/>
            <text x="50" y="64" text-anchor="middle" font-size="40" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">AT</text>
        </svg>`,

        // 2105 正新 Cheng Shin Tire — 黑底 + CS + 輪胎紋
        2105: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#212121"/>
            <!-- 輪胎圓形外框 -->
            <circle cx="50" cy="50" r="36" fill="none" stroke="#616161" stroke-width="10"/>
            <circle cx="50" cy="50" r="20" fill="#212121" stroke="#616161" stroke-width="3"/>
            <text x="50" y="56" text-anchor="middle" font-size="20" font-weight="900" fill="#fff" font-family="Arial,sans-serif">CST</text>
        </svg>`,

        // 2106 建大 Kenda — 深紅底 + KENDA
        2106: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#b71c1c"/>
            <text x="50" y="58" text-anchor="middle" font-size="22" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">KENDA</text>
            <!-- 下方橫線 -->
            <rect x="20" y="66" width="60" height="5" rx="2" fill="#ef9a9a"/>
        </svg>`,

        // 2201 裕隆 Yulon Motor — 深藍底 + 白色 Y 形車頭輪廓
        2201: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#003087"/>
            <text x="50" y="56" text-anchor="middle" font-size="24" font-weight="900" fill="#fff" font-family="Arial,sans-serif">YULON</text>
            <text x="50" y="76" text-anchor="middle" font-size="14" font-weight="700" fill="#90caf9" font-family="Arial,sans-serif">MOTOR</text>
        </svg>`,

        // 2227 裕日車 Yulon Nissan — 深藍底 + YN
        2227: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#001a6e"/>
            <text x="50" y="64" text-anchor="middle" font-size="40" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">YN</text>
        </svg>`,

        // 1504 東元 TECO — 深藍底 + TECO
        1504: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#003087"/>
            <text x="50" y="64" text-anchor="middle" font-size="32" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">TECO</text>
        </svg>`,

        // 1503 士電 SEC — 灰藍底 + SEC
        1503: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#37474f"/>
            <text x="50" y="64" text-anchor="middle" font-size="36" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">SEC</text>
        </svg>`,

        // 3324 雙鴻 Cooler Master-related cooling — 青底 + DH
        3324: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#006064"/>
            <text x="50" y="64" text-anchor="middle" font-size="40" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">DH</text>
        </svg>`,

        // === 食品/消費 ===
        // 1707 葡萄王 Grape King — 深紫底 + 葡萄圖案
        1707: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#4a148c"/>
            <!-- 葡萄串 -->
            <circle cx="50" cy="26" r="9" fill="#ce93d8"/>
            <circle cx="38" cy="38" r="9" fill="#ce93d8"/>
            <circle cx="62" cy="38" r="9" fill="#ce93d8"/>
            <circle cx="26" cy="50" r="9" fill="#ce93d8"/>
            <circle cx="50" cy="50" r="9" fill="#ce93d8"/>
            <circle cx="74" cy="50" r="9" fill="#ce93d8"/>
            <circle cx="38" cy="62" r="9" fill="#ce93d8"/>
            <circle cx="62" cy="62" r="9" fill="#ce93d8"/>
            <circle cx="50" cy="74" r="9" fill="#ce93d8"/>
        </svg>`,

        // 1234 黑松 Hey-Song — 深棕底 + 黑松品牌標誌
        1234: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#3e2723"/>
            <text x="50" y="50" text-anchor="middle" font-size="16" font-weight="900" fill="#fff" font-family="sans-serif">黑松</text>
            <text x="50" y="72" text-anchor="middle" font-size="15" font-weight="700" fill="#ffcc80" font-family="Arial,sans-serif">Hey-Song</text>
        </svg>`,

        // 1702 南僑 Namchow — 深紅底 + NC
        1702: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#880e4f"/>
            <text x="50" y="64" text-anchor="middle" font-size="40" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">NC</text>
        </svg>`,

        // === 零售/百貨 ===
        // 2903 遠百 Far Eastern Dept — 深藍底 + FE
        2903: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#003366"/>
            <text x="50" y="56" text-anchor="middle" font-size="40" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">FE</text>
            <text x="50" y="78" text-anchor="middle" font-size="14" font-weight="700" fill="#90caf9" font-family="Arial,sans-serif">百貨</text>
        </svg>`,

        // 5706 鳳凰旅遊 Phoenix Tourism — 紅底 + 鳳凰
        5706: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#c62828"/>
            <!-- 鳳凰展翅形狀 -->
            <path d="M50 28 Q30 18 16 30 Q26 34 32 44 Q40 36 50 28 Z" fill="#fff" opacity="0.9"/>
            <path d="M50 28 Q70 18 84 30 Q74 34 68 44 Q60 36 50 28 Z" fill="#fff" opacity="0.9"/>
            <!-- 身體 -->
            <path d="M50 28 Q44 50 42 72 Q50 80 58 72 Q56 50 50 28 Z" fill="#fff" opacity="0.9"/>
            <text x="50" y="94" text-anchor="middle" font-size="13" font-weight="700" fill="#ffcdd2" font-family="sans-serif">鳳凰</text>
        </svg>`,

        // === 造紙/包材 ===
        // 1904 正隆 Cheng Loong — 深綠底 + CL
        1904: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#1b5e20"/>
            <text x="50" y="64" text-anchor="middle" font-size="40" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">CL</text>
        </svg>`,

        // 1907 永豐餘 YFY — 綠底 + YFY
        1907: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#2e7d32"/>
            <text x="50" y="64" text-anchor="middle" font-size="34" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">YFY</text>
        </svg>`,

        // 1909 榮成 Lung Ching — 深棕底 + RC
        1909: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#4e342e"/>
            <text x="50" y="64" text-anchor="middle" font-size="40" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">RC</text>
        </svg>`,

        // === 石化/化工 ===
        // 1314 中石化 CPDC — 深藍底 + CPDC
        1314: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#003366"/>
            <text x="50" y="64" text-anchor="middle" font-size="26" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">CPDC</text>
        </svg>`,

        // 1313 聯成 UPC — 深藍底 + UPC
        1313: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#1a237e"/>
            <text x="50" y="64" text-anchor="middle" font-size="34" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">UPC</text>
        </svg>`,

        // 1718 中纖 CMC — 灰底 + CMC
        1718: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#455a64"/>
            <text x="50" y="64" text-anchor="middle" font-size="32" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">CMC</text>
        </svg>`,

        // === 鋼鐵 ===
        // 2006 東和鋼鐵 Tung Ho — 深灰底 + TH
        2006: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#37474f"/>
            <text x="50" y="64" text-anchor="middle" font-size="40" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">TH</text>
        </svg>`,

        // 2027 大成鋼 Ta Chen Stainless — 灰底 + TCS
        2027: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#546e7a"/>
            <text x="50" y="64" text-anchor="middle" font-size="30" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">TCS</text>
        </svg>`,

        // === 生技醫療 ===
        // 6446 藥華藥 PharmaEssentia — 深紫底 + PE
        6446: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#4527a0"/>
            <!-- 細胞/分子圖案 -->
            <circle cx="50" cy="42" r="22" fill="none" stroke="#b39ddb" stroke-width="4"/>
            <circle cx="50" cy="42" r="10" fill="#7e57c2"/>
            <text x="50" y="82" text-anchor="middle" font-size="20" font-weight="900" fill="#fff" font-family="Arial,sans-serif">PharEss</text>
        </svg>`,

        // 1707 葡萄王 already added above
        // 6919 康霈 Kineta — 藍底 + KNT
        6919: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#0d47a1"/>
            <text x="50" y="64" text-anchor="middle" font-size="30" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">KNT</text>
        </svg>`,

        // === 不動產 ===
        // 2548 華固 Highwealth — 深棕金底 + HW
        2548: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#6d4c41"/>
            <!-- 建築輪廓 -->
            <polygon points="50,18 20,50 80,50" fill="#bcaaa4"/>
            <rect x="32" y="50" width="36" height="34" fill="#a1887f"/>
            <rect x="42" y="60" width="16" height="24" fill="#6d4c41"/>
            <text x="50" y="100" text-anchor="middle" font-size="0" fill="none"/>
        </svg>`,

        // 5522 遠雄 Far Glory — 深藍底 + FG
        5522: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#003366"/>
            <text x="50" y="64" text-anchor="middle" font-size="40" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">FG</text>
        </svg>`,

        // === 高速傳輸/連接器 ===
        // 5388 中磊 Sercomm — 深藍底 + SRC2
        5388: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#1565c0"/>
            <text x="50" y="56" text-anchor="middle" font-size="22" font-weight="900" fill="#fff" font-family="Arial,sans-serif">Sercomm</text>
            <text x="50" y="76" text-anchor="middle" font-size="12" font-weight="700" fill="#90caf9" font-family="Arial,sans-serif">5388</text>
        </svg>`,

        // 3189 景碩 GCE — 橙紅底 + GCE
        3189: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#e64a19"/>
            <text x="50" y="64" text-anchor="middle" font-size="34" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">GCE</text>
        </svg>`,

        // 2485 兆赫 Zyxel — 深藍底 + ZyXEL
        2485: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#002244"/>
            <text x="50" y="56" text-anchor="middle" font-size="18" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">ZyXEL</text>
            <rect x="22" y="63" width="56" height="5" rx="2" fill="#3399ff"/>
        </svg>`,

        // 2404 漢唐 Han Tang — 深青底 + HTC2
        2404: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#00838f"/>
            <text x="50" y="64" text-anchor="middle" font-size="32" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">HTG</text>
        </svg>`,

        // 6257 矽格 Sigurd — 深藍底 + SIG
        6257: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#003399"/>
            <text x="50" y="64" text-anchor="middle" font-size="34" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">SIG</text>
        </svg>`,

        // 2441 超豐 AMKOR Taiwan — 深灰底 + AMK
        2441: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#263238"/>
            <text x="50" y="64" text-anchor="middle" font-size="30" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">AMK</text>
        </svg>`,

        // 8039 台虹 Advanced Chem — 橙紅底 + ACM
        8039: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#bf360c"/>
            <text x="50" y="64" text-anchor="middle" font-size="30" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">ACM</text>
        </svg>`,

        // 1785 光洋科 MRC — 深藍底 + MRC
        1785: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#1565c0"/>
            <text x="50" y="64" text-anchor="middle" font-size="32" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">MRC</text>
        </svg>`,

        // 2455 全新 Advanced Analog — 深紫底 + AAC
        2455: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#4527a0"/>
            <text x="50" y="64" text-anchor="middle" font-size="30" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">AAC</text>
        </svg>`,

        // 8086 宏捷科 AWL — 深藍底 + AWL
        8086: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#003366"/>
            <text x="50" y="64" text-anchor="middle" font-size="32" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">AWL</text>
        </svg>`,

        // 6104 創惟 Genesys — 深藍底 + GLG
        6104: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#003087"/>
            <text x="50" y="64" text-anchor="middle" font-size="32" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">GLG</text>
        </svg>`,

        // 4958 臻鼎-KY ZDT — 橙底 + ZDT
        4958: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#e65100"/>
            <text x="50" y="64" text-anchor="middle" font-size="34" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">ZDT</text>
        </svg>`,

        // 6274 台燿 TFC — 深棕底 + TFC
        6274: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#4e342e"/>
            <text x="50" y="64" text-anchor="middle" font-size="34" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">TFC</text>
        </svg>`,

        // 1605 華新 Walsin — 深藍底 + WSW
        1605: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#1a237e"/>
            <text x="50" y="64" text-anchor="middle" font-size="30" font-weight="900" fill="#fff" font-family="Arial Black,sans-serif">WSW</text>
        </svg>`,

        // 2014 中鴻 Chung Hung Steel — 白底 + 藍色 'ch' 字母組合（大 C 弧 + h 豎線+腳弧）
        2014: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <!-- 左側大 C 弧（開口向右）-->
            <path d="M55 16 A32 32 0 1 0 55 84" fill="none" stroke="#1c3d8c" stroke-width="14" stroke-linecap="round"/>
            <!-- 右側 h：豎線 -->
            <line x1="58" y1="16" x2="58" y2="84" stroke="#1c3d8c" stroke-width="13" stroke-linecap="round"/>
            <!-- 右側 h：右腳弧（從中段向右下）-->
            <path d="M58 52 C62 42 78 40 82 54 L82 84" fill="none" stroke="#1c3d8c" stroke-width="13" stroke-linecap="round"/>
        </svg>`,

        // === 加密貨幣 ===
        // BTC 比特幣 — 白底 + 官方橘色圓 + 白色傾斜 ₿（SimpleIcons 路徑，CC0）
        BTCUSDT: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#fff"/>
            <!-- 原始 viewBox=0 0 24 24，放大 3.833 倍；₿ 為鏤空，透出白底 -->
            <path transform="translate(4 4) scale(3.833)" fill="#F7931A" d="M23.638 14.904c-1.602 6.43-8.113 10.34-14.542 8.736C2.67 22.05-1.244 15.525.362 9.105 1.962 2.67 8.475-1.243 14.9.358c6.43 1.605 10.342 8.115 8.738 14.548v-.002zm-6.35-4.613c.24-1.59-.974-2.45-2.64-3.03l.54-2.153-1.315-.33-.525 2.107c-.345-.087-.705-.167-1.064-.25l.526-2.127-1.32-.33-.54 2.165c-.285-.067-.565-.132-.84-.2l-1.815-.45-.35 1.407s.975.225.955.236c.535.136.63.486.615.766l-1.477 5.92c-.075.166-.24.406-.614.314.015.02-.96-.24-.96-.24l-.66 1.51 1.71.426.93.242-.54 2.19 1.32.327.54-2.17c.36.1.705.19 1.05.273l-.51 2.154 1.32.33.545-2.19c2.24.427 3.93.257 4.64-1.774.57-1.637-.03-2.58-1.217-3.196.854-.193 1.5-.76 1.68-1.93h.01zm-3.01 4.22c-.404 1.64-3.157.75-4.05.53l.72-2.9c.896.23 3.757.67 3.33 2.37zm.41-4.24c-.37 1.49-2.662.735-3.405.55l.654-2.64c.744.18 3.137.524 2.75 2.084v.006z"/>
        </svg>`,

        // === 指數 ===
        // TAIEX 加權指數 — 台灣國旗（紅底 + 藍色左上角（含圓角）+ 白色十二芒星＋中心圓）
        TAIEX: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fe0000"/>
            <!-- 藍色旗角，僅左上圓角與外框 rx=18 一致 -->
            <path d="M18,0 Q0,0 0,18 L0,50 L50,50 L50,0 Z" fill="#000095"/>
            <!-- 白色十二芒星：12 個三角形射芒 + 中心圓，圓心 (25,25) -->
            <g transform="translate(25,25)" fill="#fff">
                <polygon points="0,-13 -3.5,-6 3.5,-6"/>
                <polygon points="0,-13 -3.5,-6 3.5,-6" transform="rotate(30)"/>
                <polygon points="0,-13 -3.5,-6 3.5,-6" transform="rotate(60)"/>
                <polygon points="0,-13 -3.5,-6 3.5,-6" transform="rotate(90)"/>
                <polygon points="0,-13 -3.5,-6 3.5,-6" transform="rotate(120)"/>
                <polygon points="0,-13 -3.5,-6 3.5,-6" transform="rotate(150)"/>
                <polygon points="0,-13 -3.5,-6 3.5,-6" transform="rotate(180)"/>
                <polygon points="0,-13 -3.5,-6 3.5,-6" transform="rotate(210)"/>
                <polygon points="0,-13 -3.5,-6 3.5,-6" transform="rotate(240)"/>
                <polygon points="0,-13 -3.5,-6 3.5,-6" transform="rotate(270)"/>
                <polygon points="0,-13 -3.5,-6 3.5,-6" transform="rotate(300)"/>
                <polygon points="0,-13 -3.5,-6 3.5,-6" transform="rotate(330)"/>
                <circle cx="0" cy="0" r="5.5"/>
            </g>
        </svg>`,

        // SP500 標普500 — 美國國旗（紅白條紋+藍色左上角+白色星星）
        SP500: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#fff"/>
            <rect y="0" width="100" height="8" rx="18" ry="0" fill="#b22234"/>
            <rect y="15" width="100" height="8" fill="#b22234"/>
            <rect y="31" width="100" height="8" fill="#b22234"/>
            <rect y="46" width="100" height="8" fill="#b22234"/>
            <rect y="62" width="100" height="8" fill="#b22234"/>
            <rect y="77" width="100" height="8" fill="#b22234"/>
            <rect y="92" width="100" height="8" rx="0" ry="18" fill="#b22234"/>
            <rect x="0" y="0" width="45" height="54" rx="18" ry="0" fill="#3c3b6e"/>
            <text x="22" y="22" text-anchor="middle" font-size="10" fill="#fff">★ ★ ★</text>
            <text x="22" y="36" text-anchor="middle" font-size="10" fill="#fff">★ ★ ★</text>
            <text x="22" y="50" text-anchor="middle" font-size="10" fill="#fff">★ ★ ★</text>
        </svg>`,

        // SOX 費城半導體 — 深藍底 + 白色晶片（方形本體 + 四邊接腳）
        SOX: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#1f3a68"/>
            <rect x="30" y="30" width="40" height="40" rx="5" fill="#fff"/>
            <rect x="40" y="40" width="20" height="20" rx="2" fill="#1f3a68"/>
            <g stroke="#fff" stroke-width="5" stroke-linecap="round">
                <line x1="40" y1="16" x2="40" y2="28"/><line x1="60" y1="16" x2="60" y2="28"/>
                <line x1="40" y1="72" x2="40" y2="84"/><line x1="60" y1="72" x2="60" y2="84"/>
                <line x1="16" y1="40" x2="28" y2="40"/><line x1="16" y1="60" x2="28" y2="60"/>
                <line x1="72" y1="40" x2="84" y2="40"/><line x1="72" y1="60" x2="84" y2="60"/>
            </g>
        </svg>`,

        // === 匯率 ===
        // USDTWD 美元匯率 — 紅色底 + 白色 $ 符號
        USDTWD: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#cc2222"/>
            <text x="50" y="68" text-anchor="middle" font-size="62" font-weight="900" fill="#fff" font-family="Arial,sans-serif">$</text>
        </svg>`,

        // USD 美元匯率（other_list 使用 id=USD） — 紅色底 + 白色 $ 符號
        USD: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="18" fill="#cc2222"/>
            <text x="50" y="68" text-anchor="middle" font-size="62" font-weight="900" fill="#fff" font-family="Arial,sans-serif">$</text>
        </svg>`,

        // === 資產分類（股債金圓餅圖用）===
        // 股票 — 藍底 + 白色上升折線 + 箭頭
        股票: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#36a2eb"/>
            <polyline points="18,70 40,52 56,60 82,30" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
            <polygon points="84,26 62,28 80,46" fill="#fff"/>
        </svg>`,

        // 債券 — 橙底 + 白色憑證文件 + $
        債券: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#ff9f40"/>
            <rect x="26" y="18" width="48" height="64" rx="5" fill="#fff"/>
            <line x1="34" y1="30" x2="66" y2="30" stroke="#ffc890" stroke-width="4" stroke-linecap="round"/>
            <text x="50" y="66" text-anchor="middle" font-size="34" font-weight="900" fill="#ff9f40" font-family="Arial,sans-serif">$</text>
        </svg>`,

        // 黃金 — 金底 + 金條（梯形 + 高光）
        黃金: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="#ffcd56"/>
            <polygon points="28,44 72,44 82,68 18,68" fill="#fff8e1" stroke="#e0a800" stroke-width="2"/>
            <polygon points="28,44 72,44 67,55 33,55" fill="#ffe082"/>
        </svg>`,
    };

    // 台積電 ADR 沿用台股台積電圖示
    LOGOS.TSM = LOGOS['2330'];

    // 不顯示 logo 的股票類型（含台股 ETF type='etf'）
    const NO_LOGO_TYPES = new Set(['fund', 'etf', 'us_etf', 'currency', 'index', 'crypto']);

    // fallback 色板（用於沒有自訂 logo 的個股）
    const COLOR_PALETTE = [
        '#2563eb',
        '#7c3aed',
        '#dc2626',
        '#16a34a',
        '#d97706',
        '#0891b2',
        '#be185d',
        '#4f46e5',
        '#059669',
        '#b45309',
        '#1d4ed8',
        '#6d28d9',
        '#b91c1c',
        '#15803d',
        '#ca8a04',
    ];

    /**
     * 根據 ID 雜湊產生一致的色彩
     * @param {string} id
     */
    function hashColor(id) {
        let h = 0;
        for (let i = 0; i < id.length; i++) {
            h = (h << 5) - h + id.charCodeAt(i);
            h |= 0;
        }
        return COLOR_PALETTE[Math.abs(h) % COLOR_PALETTE.length];
    }

    /**
     * 判斷是否應顯示 logo（排除 ETF、基金、匯率、指數）
     * @param {string} stockId
     * @param {string} type
     */
    export function shouldShowLogo(stockId, type) {
        if (!stockId || typeof stockId !== 'string') return false;
        // 若 LOGOS 中已有自定義 logo，直接允許顯示
        if (LOGOS[stockId]) return true;
        if (type && NO_LOGO_TYPES.has(type)) return false;
        // 無論是否有 type，都排除基金代碼格式與台股 ETF 代碼
        if (stockId.startsWith('F')) return false; // 基金
        if (/^0\d/.test(stockId)) return false; // 台股 ETF (0050, 0056, 00878…)
        return true;
    }

    /**
     * 產生 fallback SVG（簡易色塊 + 代碼文字）
     * @param {string} stockId
     * @param {string} [labelOverride] - 強制指定顯示文字
     */
    function generateFallback(stockId, labelOverride) {
        const color = hashColor(stockId);
        let label;
        if (labelOverride) {
            label = String(labelOverride).slice(0, 2);
        } else if (/^[A-Z]/.test(stockId)) {
            // 美股：取前2碼大寫字母
            label = stockId.replace(/[^A-Z]/g, '').slice(0, 2);
        } else {
            // 台股：顯示完杙4碼（而非只取後3碼）
            label = stockId.replace(/\D/g, '').slice(0, 4);
        }
        const fontSize = label.length <= 2 ? 38 : label.length <= 3 ? 32 : 26;
        return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <rect width="100" height="100" rx="22" fill="${color}"/>
            <text x="50" y="63" text-anchor="middle" font-size="${fontSize}" font-weight="700" fill="#fff" font-family="Arial,sans-serif">${label}</text>
        </svg>`;
    }

    /**
     * 取得最終 logo SVG 字串（純函式，供元件與圖表共用）
     * 解析順序：自訂 logo → fallback → null
     * @param {string} stockId - 股票代碼或分類名稱（如 '股票'）
     * @param {string} [type] - 股票類型（可選，用於排除 ETF/基金等）
     * @param {string} [fallbackText] - 無 logo 時的回退顯示文字（可選）
     * @param {boolean} [isDark] - 是否為暗色主題（影響 AMD 背景）
     * @returns {string|null}
     */
    export function getStockLogoSvg(stockId, type = '', fallbackText = '', isDark = false) {
        let svg;
        if (!shouldShowLogo(stockId, type)) {
            // 當有傳入 fallbackText（如 ETF、基金）時，產生彩色 fallback SVG
            if (fallbackText) svg = generateFallback(stockId || fallbackText, fallbackText);
            else return null;
        } else {
            svg = LOGOS[stockId] ?? generateFallback(stockId);
        }
        // AMD 背景隨主題切換：暗色模式 = 黑，亮色模式 = 白
        if (svg && svg.includes('__AMD_BG__')) {
            svg = svg.replace('__AMD_BG__', isDark ? '#0d0d0d' : '#ffffff');
        }
        return svg;
    }
