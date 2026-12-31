const store = await import('/picks/store.js');
const out = {};
for (const id of ['0050', '2330']) out[id] = (await store.getStockData(id)).daily;
return out;
