/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/* 登入與會員（對應 iKDx 的 stores/auth.js，後端沿用 iKDx 的 Cloudflare Worker：ikdx-auth-worker）。
 *
 * - 用 Google Identity Services（GIS）登入：拿到 Google 的 ID token，送到 POST /auth/google 換成自己的 JWT（效期 7 天）。
 * - 會員等級以後端為準：tier 'paid' = Pro，'free' = 免費版；沒登入的訪客也算免費版。
 *   免費版自選股最多 FREE_STOCK_LIMIT 檔（隱藏的系統股票 USD / TAIEX… 不算），Pro 不限（picks/store.js 的 add 檢查）。
 * - 登入狀態存在 localStorage（所有身份共用：身份是同一個使用者的多組資料，不是不同帳號）。
 * - 每次載入頁面 / 切回分頁時，距離上次同步超過 SYNC_GAP 就打 POST /auth/refresh：延長 token 效期並取回最新的 tier
 *   （管理員剛開通 / 取消 Pro、到期自動降級都靠這裡反映到畫面）。被刪除的帳號（401 / 404）會在這裡登出；
 *   離線或伺服器錯誤只是暫時的，保留登入狀態等下次再試。
 * - 第一版不登錄裝置（不送 deviceId）：裝置數上限、裝置管理之後和雲端同步一起做。
 *
 * 狀態改變時在 window 發出 'stockv:auth' 事件（其它分頁登入 / 登出也會，靠 storage 事件）。
 * 這支檔案要在 app.js 與 picks/ 之前載入。
 */
(function () {
    'use strict';
    var API = window.STOCKV_AUTH_API || 'https://ikdx-auth-worker.kobe701028.workers.dev';
    // Google OAuth 用戶端 ID（公開資訊，和 iKDx 同一組）：網站的網域要加進 Google Cloud Console 這組 ID 的「已授權的 JavaScript 來源」
    var CLIENT_ID = window.STOCKV_GOOGLE_CLIENT_ID || '413956757228-51s4kgikl0dr146dbet3923c0ciu47re.apps.googleusercontent.com';
    var TOKEN_KEY = 'stockv.auth.token';
    var USER_KEY = 'stockv.auth.user';
    var SYNC_KEY = 'stockv.auth.syncedAt';
    var SYNC_GAP = 60 * 60 * 1000;
    var FREE_STOCK_LIMIT = 3;
    // 開發者帳號：設定裡多顯示「管理後台」的入口（後台本身另外用管理員帳密登入）
    var ADMIN_EMAILS = ['kobe701028@gmail.com', 'kobe1028@gmail.com'];

    function readJson(k) {
        try {
            return JSON.parse(localStorage.getItem(k));
        } catch (e) {
            return null;
        }
    }
    function tokenExp(tk) {
        try {
            var p = JSON.parse(atob(tk.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
            return p.exp || null;
        } catch (e) {
            return null;
        }
    }
    function expired(tk) {
        var exp = tokenExp(tk);
        return !exp || exp * 1000 <= Date.now();
    }

    var token = null;
    var user = null;
    function load() {
        token = localStorage.getItem(TOKEN_KEY);
        user = readJson(USER_KEY);
        if (token && (!user || expired(token))) clear(false);
    }
    function emit() {
        window.dispatchEvent(new Event('stockv:auth'));
    }
    function save(tk, u) {
        token = tk;
        user = u;
        localStorage.setItem(TOKEN_KEY, tk);
        localStorage.setItem(USER_KEY, JSON.stringify(u));
        localStorage.setItem(SYNC_KEY, String(Date.now()));
        emit();
    }
    function clear(notify) {
        token = null;
        user = null;
        try {
            localStorage.removeItem(TOKEN_KEY);
            localStorage.removeItem(USER_KEY);
            localStorage.removeItem(SYNC_KEY);
        } catch (e) {}
        if (notify !== false) emit();
    }
    load();
    window.addEventListener('storage', function (e) {
        if (e.key === TOKEN_KEY || e.key === USER_KEY || e.key === null) {
            load();
            emit();
        }
    });

    // 回傳 { status, data }；網路錯誤會 throw
    function api(path, body, tk) {
        var headers = { 'Content-Type': 'application/json' };
        if (tk) headers.Authorization = 'Bearer ' + tk;
        return fetch(API + path, { method: 'POST', headers: headers, body: JSON.stringify(body || {}) }).then(function (r) {
            return r.json().then(
                function (data) {
                    return { status: r.status, data: data || {} };
                },
                function () {
                    return { status: r.status, data: {} };
                },
            );
        });
    }

    function loginWithCredential(credential) {
        return api('/auth/google', { token: credential }).then(function (res) {
            if (res.status === 200 && res.data.success && res.data.token) {
                save(res.data.token, res.data.user);
                return res.data.user;
            }
            var err = new Error(res.data.message || res.data.error || 'HTTP ' + res.status);
            err.code = res.data.error;
            throw err;
        });
    }

    var refreshing = null;
    function refresh(force) {
        if (!token) return Promise.resolve(false);
        if (expired(token)) {
            clear();
            return Promise.resolve(false);
        }
        var last = +localStorage.getItem(SYNC_KEY) || 0;
        if (!force && Date.now() - last < SYNC_GAP) return Promise.resolve(false);
        if (refreshing) return refreshing;
        var tk = token;
        refreshing = api('/auth/refresh', {}, tk)
            .then(
                function (res) {
                    if (token !== tk) return false; // 等回應的期間登出或換了帳號
                    if (res.status === 200 && res.data.success && res.data.token) {
                        save(res.data.token, Object.assign({}, user, res.data.user));
                        return true;
                    }
                    if (res.status === 401 || res.status === 404) {
                        console.warn('[auth] 登入已失效，自動登出', res.status, res.data);
                        clear();
                    }
                    return false;
                },
                function (e) {
                    console.warn('[auth] 同步會員狀態失敗（稍後再試）', e);
                    return false;
                },
            )
            .then(function (v) {
                refreshing = null;
                return v;
            });
        return refreshing;
    }
    document.addEventListener('visibilitychange', function () {
        if (!document.hidden) refresh();
    });

    /* ---------- Google 登入按鈕 ---------- */
    var gisPromise = null;
    var onCredential = null; // 目前畫面上那顆按鈕的處理函式（initialize 只做一次）
    function loadGis() {
        if (window.google && google.accounts && google.accounts.id) return Promise.resolve();
        if (gisPromise) return gisPromise;
        gisPromise = new Promise(function (resolve, reject) {
            var s = document.createElement('script');
            // 按鈕文字的語言要靠網址的 hl，只傳 renderButton 的 locale 不一定生效
            s.src = 'https://accounts.google.com/gsi/client?hl=' + ((window.I18n && I18n.lang) || 'zh-TW');
            s.async = true;
            s.onload = function () {
                resolve();
            };
            s.onerror = function () {
                gisPromise = null;
                reject(new Error(window.I18n ? I18n.t('無法載入 Google 登入服務') : '無法載入 Google 登入服務'));
            };
            document.head.appendChild(s);
        });
        return gisPromise;
    }
    var inited = false;
    /**
     * 在 el 裡畫出 Google 登入按鈕。opts：{ theme: 'dark' | 'light', width, onStart(), onDone(user), onError(err) }
     * 回傳 Promise（GIS 載入失敗會 reject）
     */
    var renderSeq = 0;
    function renderButton(el, opts) {
        opts = opts || {};
        var seq = ++renderSeq;
        return loadGis().then(function () {
            onCredential = function (resp) {
                if (opts.onStart) opts.onStart();
                loginWithCredential(resp.credential).then(
                    function (u) {
                        if (opts.onDone) opts.onDone(u);
                    },
                    function (e) {
                        console.error('[auth] Google 登入失敗', e);
                        if (opts.onError) opts.onError(e);
                    },
                );
            };
            if (!inited) {
                google.accounts.id.initialize({
                    client_id: CLIENT_ID,
                    callback: function (resp) {
                        if (onCredential) onCredential(resp);
                    },
                    auto_select: false,
                    cancel_on_tap_outside: false,
                });
                inited = true;
            }
            if (!el.isConnected || seq !== renderSeq) return; // 已經有更新的一次重畫，這次不畫
            // GIS 是非同步把按鈕塞進容器的：同一個容器連續畫兩次會出現兩顆。每次都換一個新的子容器，
            // 舊的子容器被移除後，GIS 晚到的內容塞進去也不會顯示
            [].slice.call(el.querySelectorAll('.gsi-box')).forEach(function (b) {
                b.remove();
            });
            var box = document.createElement('div');
            box.className = 'gsi-box';
            el.appendChild(box);
            // GIS 會先畫一顆 HTML 的備用按鈕，iframe 版載入後才把它收起來：中間有一小段時間兩顆疊在一起（手機上看得到、版面會跳）。
            // 先藏起來（容器裡原本的「載入中」文字留著），等 iframe 有高度（真正的按鈕好了）再顯示；iframe 一直沒好（被擋、網路慢）就 3 秒後照樣顯示備用按鈕
            var t0 = Date.now();
            (function reveal() {
                if (!box.isConnected) return;
                var f = box.querySelector('iframe');
                if ((f && f.offsetHeight > 0) || Date.now() - t0 > 3000) {
                    box.classList.add('ready');
                    [].slice.call(el.children).forEach(function (c) {
                        if (c !== box) c.remove();
                    });
                } else setTimeout(reveal, 60);
            })();
            google.accounts.id.renderButton(box, {
                theme: opts.theme === 'light' ? 'outline' : 'filled_black',
                size: 'large',
                shape: 'pill',
                text: 'signin_with',
                logo_alignment: 'left',
                width: opts.width || 280,
                locale: (window.I18n && I18n.lang) || 'zh-TW',
            });
        });
    }

    function isPro() {
        if (!user || user.tier !== 'paid') return false;
        return !user.expiresAt || user.expiresAt * 1000 > Date.now();
    }

    window.Auth = {
        API: API,
        FREE_STOCK_LIMIT: FREE_STOCK_LIMIT,
        isLoggedIn: function () {
            return !!token && !!user;
        },
        /** { id, email, name, avatar, tier, expiresAt(秒) } 或 null */
        user: function () {
            return user;
        },
        isPro: isPro,
        /** 自選股上限（Pro 為 Infinity） */
        stockLimit: function () {
            return isPro() ? Infinity : FREE_STOCK_LIMIT;
        },
        isAdmin: function () {
            return !!user && ADMIN_EMAILS.indexOf(String(user.email || '').toLowerCase()) >= 0;
        },
        token: function () {
            return token;
        },
        renderButton: renderButton,
        refresh: refresh,
        logout: function () {
            clear();
            try {
                if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect();
            } catch (e) {}
        },
    };
    refresh();
})();
