const store = await import('/picks/store.js');
await store.init();
const race = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r('timeout'), ms))]);
const r1 = await race(store.add({ id: '0050', name: '元大台灣50', type: 'tw' }), 10000);
const r2 = await race(store.add({ id: '2330', name: '台積電', type: 'tw' }), 10000);
return { r1, r2, limit: window.Auth?.stockLimit?.(), n: store.all().length, imp: [...document.scripts].map((s) => s.src).filter((s) => s.includes('picks')) };
