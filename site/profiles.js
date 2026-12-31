/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/* 身份（Profile）：每個身份各自一套自選股、交易記錄、資產負債、預算（對應 iKDx 的 profile-store）。
 *
 * 隔離方式：每個身份一個獨立的 IndexedDB 資料庫（picks/libs/idb-lib.js 用 Profiles.dbName() 決定開哪一個），
 * 預設身份沿用原本的 stockv-picks，舊資料不用搬。存在 localStorage 的介面偏好（主題、語言、檢視方式…）
 * 與 EPS 手動修正（修正的是股票本身的資料，不是個人持股）所有身份共用。
 *
 * 一個頁面從載入到關閉只屬於一個身份（Profiles.current 載入時就固定）：切換 = 先把所有還沒寫進去的資料寫完，
 * 再記下新身份、重新載入頁面。這樣記憶體裡的舊資料、計時器、Worker 的計算結果都不可能寫進另一個身份，
 * 不用像 iKDx 那樣在每個非同步流程裡檢查「身份是不是換了」。
 *
 * 這支檔案要在 app.js 與 picks/ 之前載入（picks 的 module、Worker 都依賴 Profiles.dbName()）。
 */
(function () {
    'use strict';
    var LIST_KEY = 'stockv.profiles';
    var ACTIVE_KEY = 'stockv.profile';
    var SWITCHED_KEY = 'stockv.profileSwitched'; // sessionStorage：重新載入後顯示「已切換至…」
    var DEL_KEY = 'stockv.profiles.deleted'; // 跨裝置同步用的墓碑：{ 身份 id: 刪除時間 }，推送成功後清掉
    var DEFAULT_ID = 'default';
    var DB_BASE = 'stockv-picks';
    var ICONS = ['👤', '👩', '👴', '👶', '💼', '🏠', '🎯', '📊'];

    function read(k) {
        try {
            return JSON.parse(localStorage.getItem(k));
        } catch (e) {
            return null;
        }
    }
    // 寫入失敗（儲存空間滿、無痕模式）要讓呼叫端知道，不能默默當作成功
    function write(k, v) {
        localStorage.setItem(k, JSON.stringify(v));
    }
    function list() {
        var l = read(LIST_KEY);
        l = Array.isArray(l)
            ? l.filter(function (p) {
                  return p && typeof p.id === 'string' && p.id;
              })
            : [];
        return l.length ? l : [{ id: DEFAULT_ID, name: '', icon: ICONS[0], createdAt: 0 }];
    }
    function find(id) {
        return list().filter(function (p) {
            return p.id === id;
        })[0];
    }

    var saved = read(ACTIVE_KEY);
    var current = find(saved) ? saved : list()[0].id;
    var hooks = [];
    var switching = false;

    function dbName(id) {
        id = id || current;
        return id === DEFAULT_ID ? DB_BASE : DB_BASE + '@' + id;
    }
    // 顯示給使用者的錯誤訊息要翻譯
    function tr(s) {
        return window.I18n ? I18n.t(s) : s;
    }
    function label(p) {
        if (!p) return '';
        return p.name || tr('我的投資');
    }
    function cleanName(name) {
        name = String(name == null ? '' : name).trim().slice(0, 20);
        if (!name) throw new Error(tr('身份名稱不能空白'));
        return name;
    }
    function deleteDb(name) {
        return new Promise(function (resolve, reject) {
            var rq = indexedDB.deleteDatabase(name);
            rq.onsuccess = function () {
                resolve();
            };
            rq.onerror = function () {
                reject(rq.error);
            };
            // 其它分頁還開著這個身份：它們會收到 versionchange 自行關閉（idb-lib.js），刪除會在之後完成
            rq.onblocked = function () {
                console.warn('[profiles] 刪除資料庫 ' + name + ' 等待其它分頁關閉連線');
                resolve();
            };
        });
    }

    var Profiles = {
        DEFAULT_ID: DEFAULT_ID,
        /** 這個頁面使用中的身份 id（載入時固定，切換會重新載入頁面） */
        current: current,
        list: list,
        get: find,
        exists: function (id) {
            return !!find(id);
        },
        currentProfile: function () {
            return find(current);
        },
        label: label,
        /** 身份的 IndexedDB 資料庫名稱（預設身份是原本的 stockv-picks） */
        dbName: dbName,
        create: function (name) {
            var l = list();
            var p = {
                id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
                name: cleanName(name),
                icon: ICONS[l.length % ICONS.length],
                createdAt: Date.now(),
                updatedAt: Date.now(),
            };
            l.push(p);
            write(LIST_KEY, l);
            return p;
        },
        rename: function (id, name) {
            var l = list();
            var p = l.filter(function (x) {
                return x.id === id;
            })[0];
            if (!p) throw new Error(tr('找不到身份') + ' ' + id);
            p.name = cleanName(name);
            p.updatedAt = Date.now();
            write(LIST_KEY, l);
            return p;
        },
        /**
         * 刪除身份與它的全部資料。使用中的身份不能刪（要先切到別的身份），所以清單永遠至少留一個。
         * 先從清單拿掉再刪資料庫：其它分頁若正開著這個身份，idb-lib 會因為身份已不存在而拒絕再寫入，不會重建出空資料庫
         */
        remove: function (id) {
            if (id === current) return Promise.reject(new Error(tr('不能刪除使用中的身份')));
            var l = list();
            var rest = l.filter(function (p) {
                return p.id !== id;
            });
            if (rest.length === l.length) return Promise.reject(new Error(tr('找不到身份') + ' ' + id));
            try {
                var del = read(DEL_KEY) || {};
                del[id] = Date.now();
                write(DEL_KEY, del);
                write(LIST_KEY, rest);
            } catch (e) {
                return Promise.reject(e);
            }
            return deleteDb(dbName(id));
        },
        /**
         * 切換前要做的事（把延遲存檔寫出去、等 IndexedDB 寫完）。order 小的先跑完，同 order 的並行；
         * 任何一個失敗就取消切換，資料不會因為重新載入而遺失
         */
        beforeSwitch: function (fn, order) {
            hooks.push({ fn: fn, order: order || 0 });
        },
        isSwitching: function () {
            return switching;
        },
        switchTo: function (id) {
            if (id === current) return Promise.resolve(false);
            if (switching) return Promise.reject(new Error(tr('正在切換身份')));
            if (!find(id)) return Promise.reject(new Error(tr('找不到身份') + ' ' + id));
            // 先記下新身份（這個頁面寫入的資料庫在載入時就固定了，不受影響）：
            // 這樣鎖住寫入之後就沒有會失敗的步驟，不會卡在「寫入已鎖、頁面卻沒重新載入」
            try {
                write(ACTIVE_KEY, id);
            } catch (e) {
                return Promise.reject(e);
            }
            switching = true;
            var orders = hooks
                .map(function (h) {
                    return h.order;
                })
                .filter(function (o, i, a) {
                    return a.indexOf(o) === i;
                })
                .sort(function (a, b) {
                    return a - b;
                });
            var chain = Promise.resolve();
            orders.forEach(function (o) {
                chain = chain.then(function () {
                    return Promise.all(
                        hooks
                            .filter(function (h) {
                                return h.order === o;
                            })
                            .map(function (h) {
                                return h.fn();
                            }),
                    );
                });
            });
            return chain.then(
                function () {
                    try {
                        sessionStorage.setItem(SWITCHED_KEY, id);
                    } catch (e) {}
                    if (window.Dbg) Dbg.ev('[profiles] 切換 ' + current + ' → ' + id + '，重新載入');
                    location.reload();
                    return true;
                },
                function (e) {
                    try {
                        write(ACTIVE_KEY, current);
                    } catch (e2) {}
                    switching = false;
                    throw e;
                },
            );
        },
        /** 跨裝置同步：since 之後有變動的身份（含刪除）。沒有 updatedAt 的舊資料視為 1 */
        syncCollect: function (since) {
            var out = [];
            list().forEach(function (p) {
                var at = p.updatedAt || 1;
                if (at > since)
                    out.push({ id: p.id, data: { name: p.name, icon: p.icon, createdAt: p.createdAt }, updated_at: at, deleted: 0 });
            });
            var del = read(DEL_KEY) || {};
            Object.keys(del).forEach(function (id) {
                if (del[id] > since) out.push({ id: id, data: {}, updated_at: del[id], deleted: 1 });
            });
            return out;
        },
        /** 跨裝置同步：刪除墓碑已推送成功，清掉（推送後又被改過的不動） */
        syncPruned: function (pushed) {
            var del = read(DEL_KEY) || {};
            var n = 0;
            pushed.forEach(function (e) {
                if (e.deleted && del[e.id] === e.updated_at) {
                    delete del[e.id];
                    n++;
                }
            });
            if (n) write(DEL_KEY, del);
        },
        /**
         * 跨裝置同步：套用遠端的身份清單（遠端比本機新才寫入，last-write-wins）。
         * 使用中的身份不會被遠端刪除（頁面正在用它）。回傳 Promise<有沒有變動>，有變動時發出 'stockv:profiles'
         */
        syncApply: function (entries) {
            var l = list();
            var del = read(DEL_KEY) || {};
            var changed = false;
            var dbs = [];
            entries.forEach(function (e) {
                var i = -1;
                l.forEach(function (p, k) {
                    if (p.id === e.id) i = k;
                });
                var local = i >= 0 ? l[i] : null;
                var localAt = local ? local.updatedAt || 1 : -1;
                if (e.deleted) {
                    if (!local || e.updated_at <= localAt) return;
                    if (e.id === current) {
                        console.warn('[profiles] 其它裝置刪除了使用中的身份 ' + e.id + '，本機保留');
                        return;
                    }
                    l.splice(i, 1);
                    dbs.push(dbName(e.id));
                    changed = true;
                } else {
                    if ((del[e.id] || 0) >= e.updated_at || e.updated_at <= localAt) return;
                    var p = {
                        id: e.id,
                        name: String(e.data.name == null ? '' : e.data.name),
                        icon: e.data.icon || ICONS[0],
                        createdAt: e.data.createdAt || 0,
                        updatedAt: e.updated_at,
                    };
                    if (local) l[i] = p;
                    else l.push(p);
                    changed = true;
                }
            });
            if (!changed) return Promise.resolve(false);
            write(LIST_KEY, l);
            return Promise.all(dbs.map(deleteDb)).then(function () {
                window.dispatchEvent(new Event('stockv:profiles'));
                return true;
            });
        },
        /** 重新載入後取一次「剛剛切換過來」的身份（顯示提示用），沒有就回傳 null */
        takeSwitched: function () {
            try {
                var id = sessionStorage.getItem(SWITCHED_KEY);
                sessionStorage.removeItem(SWITCHED_KEY);
                return id === current ? find(id) : null;
            } catch (e) {
                return null;
            }
        },
    };
    window.Profiles = Profiles;
})();
