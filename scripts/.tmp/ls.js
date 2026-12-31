const store = await import('/picks/store.js');
await store.init();
const out = [];
for (const x of store.all()) {
  const d = await store.getStockData(x.id);
  out.push([x.id, x.name, x.type, !!x.hidden, d?.weekly?.length || 0, d?.daily?.length || 0, store.get(x.id).policy?.stats?.cagr]);
}
return out;
