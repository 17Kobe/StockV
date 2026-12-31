const store = await import('/picks/store.js');
await store.init();
const list = store.list();
const s = list[0];
if (s) { try { await store.refreshOne(s.id, { force: true }); } catch (e) { return 'refresh err ' + e.message; } }
const out = [];
for (const x of list.slice(0, 6)) {
  const d = await store.getStockData(x.id);
  out.push([x.id, x.name, x.type, d?.weekly?.length || 0, !!store.get(x.id).policy?.stats]);
}
return { n: list.length, out };
