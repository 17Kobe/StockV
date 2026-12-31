/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/* 管理後台（移植 iKDx 的 pages/Admin.vue + services/admin.js），後端是 ikdx-auth-worker 的 /admin/*：
 * 用 Worker secret 的管理員帳密登入，拿到 role:'admin' 的 JWT（8 小時），之後每個請求帶 Authorization。
 * - 使用者：列表（線上狀態、Pro、到期日、裝置數）、搜尋、只看 Pro、以 Email 新增 Pro 會員（還沒登入過也可以先開通）、
 *   編輯名稱 / 描述 / Pro 與到期日、檢視裝置、刪除帳號
 * - 意見回饋：列表（依狀態篩選）、圖片、回覆 / 回覆並結案
 * 只給開發者用，不做多語系。
 */
(function () {
    'use strict';
    var API = window.STOCKV_AUTH_API || 'https://ikdx-auth-worker.kobe701028.workers.dev';
    var TOKEN_KEY = 'stockv.admin.token';
    var root = document.getElementById('adm');

    var esc = function (s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    };
    var toastT = 0;
    function toast(msg) {
        var el = document.getElementById('admToast');
        el.textContent = msg;
        el.classList.add('show');
        clearTimeout(toastT);
        toastT = setTimeout(function () {
            el.classList.remove('show');
        }, 2600);
    }
    var pad = function (n) {
        return String(n).padStart(2, '0');
    };
    function fmtDate(ms) {
        var d = new Date(ms);
        return d.getFullYear() + '/' + pad(d.getMonth() + 1) + '/' + pad(d.getDate());
    }
    function fmtTime(ms) {
        if (!ms) return '—';
        var d = new Date(ms);
        return fmtDate(ms) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    }
    var ymd = function (d) {
        return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    };
    function startOfToday() {
        var d = new Date();
        return new Date(d.getFullYear(), d.getMonth(), d.getDate());
    }
    // 加月份：1/31 + 1 個月 = 2/28（不溢位到 3 月）
    function addMonths(base, n) {
        var d = new Date(base);
        var day = d.getDate();
        d.setDate(1);
        d.setMonth(d.getMonth() + n);
        d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
        return d;
    }
    // 名稱格式「名稱 (描述)」：拆開顯示與編輯
    function parseName(raw) {
        var s = String(raw || '').trim();
        var m = s.match(/^(.*?)\s*[(（]([^()（）]*)[)）]\s*$/);
        return m ? { name: m[1].trim(), desc: m[2].trim() } : { name: s, desc: '' };
    }

    /* ---------- API ---------- */
    var token = localStorage.getItem(TOKEN_KEY);
    function api(method, path, body, raw) {
        var opt = { method: method, headers: {} };
        if (token) opt.headers.Authorization = 'Bearer ' + token;
        if (body !== undefined) {
            opt.headers['Content-Type'] = 'application/json';
            opt.body = JSON.stringify(body);
        }
        return fetch(API + path, opt).then(function (r) {
            if (r.status === 401 || r.status === 403) {
                if (path !== '/admin/login') {
                    logout();
                    toast('登入已過期，請重新登入');
                }
            }
            if (raw && r.ok) return r;
            return r.json().then(
                function (d) {
                    if (!r.ok) throw new Error((d && (d.error || d.message)) || 'HTTP ' + r.status);
                    return d;
                },
                function () {
                    throw new Error('HTTP ' + r.status);
                },
            );
        });
    }
    function logout() {
        token = null;
        localStorage.removeItem(TOKEN_KEY);
        objectUrls.forEach(URL.revokeObjectURL);
        objectUrls = [];
        render();
    }

    /* ---------- 狀態 ---------- */
    var S = {
        tab: 'users',
        users: [],
        usersLoading: false,
        onlyPaid: false,
        kw: '',
        onlineSec: 300,
        openDev: null, // 展開裝置的使用者 id
        devices: null,
        feedback: [],
        fbLoading: false,
        fbStatus: '',
        form: null, // 新增 / 編輯使用者的表單
        busy: false,
    };
    var objectUrls = [];
    var fbImages = {}; // 回饋 id → [object URL]

    /* ---------- 畫面 ---------- */
    function render() {
        if (!token) return renderLogin();
        var head =
            '<header class="adm-hd gpanel"><b>🛠️ 股市村 管理後台</b><a class="gbtn adm-sm" href="./">← 回股市村</a><button class="gbtn adm-sm" data-a="logout">登出</button></header>' +
            '<nav class="adm-tabs">' +
            [
                ['users', '👥 使用者'],
                ['feedback', '💬 意見回饋'],
            ]
                .map(function (x) {
                    return '<button class="gtab gbtn' + (S.tab === x[0] ? ' on' : '') + '" data-a="tab" data-v="' + x[0] + '"><b>' + x[1] + '</b></button>';
                })
                .join('') +
            '</nav>';
        root.innerHTML = head + '<section class="adm-body">' + (S.tab === 'users' ? usersHtml() : feedbackHtml()) + '</section>' + (S.form ? formHtml() : '');
        if (S.form) {
            var f = root.querySelector('.adm-form [name="email"]');
            if (f && !S.form.id && !S.form.touched) f.focus();
        }
    }

    function renderLogin() {
        root.innerHTML =
            '<form class="adm-login gpanel" data-a="login"><h1>🛠️ 股市村 管理後台</h1><p>請輸入管理員帳號與密碼</p>' +
            '<label>帳號<input name="u" autocomplete="username" required value="' +
            esc(S.loginUser || '') +
            '"></label>' +
            '<label>密碼<input name="p" type="password" autocomplete="current-password" required></label>' +
            '<button class="gbtn adm-pri" type="submit"' +
            (S.busy ? ' disabled' : '') +
            '>' +
            (S.busy ? '登入中…' : '登入') +
            '</button><a class="adm-back" href="./">← 回股市村</a></form>';
        var u = root.querySelector(S.loginUser ? '[name="p"]' : '[name="u"]');
        if (u) u.focus();
    }

    function filteredUsers() {
        var kw = S.kw.trim().toLowerCase();
        if (!kw) return S.users;
        return S.users.filter(function (u) {
            return [u.email, u.name, u.id].some(function (v) {
                return String(v || '')
                    .toLowerCase()
                    .includes(kw);
            });
        });
    }

    function usersHtml() {
        var bar =
            '<div class="adm-bar">' +
            '<input class="adm-in" type="search" data-a="kw" placeholder="搜尋 Email、名稱或描述" value="' +
            esc(S.kw) +
            '">' +
            '<label class="adm-chk"><input type="checkbox" data-a="onlyPaid"' +
            (S.onlyPaid ? ' checked' : '') +
            '> 只看 Pro</label>' +
            '<button class="gbtn adm-sm" data-a="reloadUsers"' +
            (S.usersLoading ? ' disabled' : '') +
            '>' +
            (S.usersLoading ? '載入中…' : '重新整理') +
            '</button>' +
            '<button class="gbtn adm-sm adm-pri" data-a="add">＋ 新增 Pro 會員</button></div>';
        return bar + '<div class="adm-ulist">' + userListHtml() + '</div>';
    }
    // 統計列 + 使用者卡片（搜尋時只重畫這一塊，輸入框不重建，中文輸入法才不會被打斷）
    function userListHtml() {
        var list = filteredUsers();
        var online = S.users.filter(function (u) {
            return u.online;
        }).length;
        var paid = S.users.filter(function (u) {
            return u.tier === 'paid';
        }).length;
        var bar =
            '<div class="adm-stat">共 ' +
            S.users.length +
            ' 人 · <i class="dot on"></i>線上 ' +
            online +
            ' 人（' +
            Math.round(S.onlineSec / 60) +
            ' 分鐘內）· ⭐ Pro ' +
            paid +
            ' 人' +
            (S.kw.trim() ? ' · 符合 ' + list.length + ' 人' : '') +
            '</div>';
        if (!list.length) return bar + '<p class="adm-empty">' + (S.usersLoading ? '載入中…' : S.users.length ? '沒有符合的使用者' : '沒有使用者') + '</p>';
        return (
            bar +
            '<div class="adm-list">' +
            list
                .map(function (u) {
                    var pn = parseName(u.name);
                    var pro = u.tier === 'paid';
                    var meta = ['裝置 ' + (u.deviceCount || 0) + ' 台', '最後上線 ' + fmtTime(u.lastSeen ? u.lastSeen * 1000 : 0)];
                    if (u.createdAt) meta.push('加入 ' + fmtDate(u.createdAt * 1000));
                    if (pro && u.expiresAt) meta.push('到期 ' + fmtDate(u.expiresAt * 1000));
                    else if (u.rawTier === 'paid' && u.expiresAt) meta.push('Pro 已於 ' + fmtDate(u.expiresAt * 1000) + ' 到期');
                    var av = u.avatar ? '<img class="adm-av" src="' + esc(u.avatar) + '" alt="" referrerpolicy="no-referrer">' : '<div class="adm-av">👤</div>';
                    var dev = '';
                    if (S.openDev === u.id) {
                        dev =
                            '<div class="adm-dev">' +
                            (S.devices == null
                                ? '載入中…'
                                : !S.devices.length
                                  ? '沒有裝置'
                                  : S.devices
                                        .map(function (d) {
                                            return (
                                                '<div><i class="dot' +
                                                (d.online ? ' on' : '') +
                                                '"></i>' +
                                                esc(d.name || '未命名裝置') +
                                                ' <span class="adm-mut">' +
                                                esc(d.platform || '—') +
                                                (d.isActive ? '' : ' · 已移除') +
                                                ' · ' +
                                                fmtTime(d.lastSeen ? d.lastSeen * 1000 : 0) +
                                                '</span></div>'
                                            );
                                        })
                                        .join('')) +
                            '</div>';
                    }
                    return (
                        '<article class="adm-card gpanel' +
                        (pro ? ' pro' : '') +
                        '"><div class="adm-row">' +
                        av +
                        '<div class="adm-info"><div class="adm-nm"><i class="dot' +
                        (u.online ? ' on' : '') +
                        '" title="' +
                        (u.online ? '線上' : '離線') +
                        '"></i>' +
                        esc(pn.name || '（未命名）') +
                        (pro ? '<span class="adm-tag">⭐ Pro</span>' : '') +
                        (String(u.id).indexOf('manual:') === 0 ? '<span class="adm-tag mut">預先開通</span>' : '') +
                        '</div>' +
                        (pn.desc ? '<div class="adm-desc">' + esc(pn.desc) + '</div>' : '') +
                        '<div class="adm-mut">' +
                        esc(u.email || u.id) +
                        '</div><div class="adm-mut sm">' +
                        meta.join(' · ') +
                        '</div></div></div>' +
                        '<div class="adm-acts"><button class="gbtn adm-sm" data-a="edit" data-id="' +
                        esc(u.id) +
                        '">編輯</button><button class="gbtn adm-sm" data-a="dev" data-id="' +
                        esc(u.id) +
                        '">' +
                        (S.openDev === u.id ? '收合裝置' : '檢視裝置') +
                        '</button><button class="gbtn adm-sm adm-warn" data-a="del" data-id="' +
                        esc(u.id) +
                        '">刪除</button></div>' +
                        dev +
                        '</article>'
                    );
                })
                .join('') +
            '</div>'
        );
    }

    var QUICK = [
        [1, '1 個月'],
        [3, '3 個月'],
        [6, '6 個月'],
        [12, '1 年'],
    ];
    function formHtml() {
        var f = S.form;
        var googleAcct = !!f.id && String(f.id).indexOf('manual:') !== 0;
        var remain = '';
        if (f.isPro && f.expiry) {
            var days = Math.round((new Date(f.expiry + 'T00:00:00') - startOfToday()) / 864e5);
            remain = days >= 0 ? '剩 ' + days + ' 天' : '已過期 ' + -days + ' 天';
        }
        return (
            '<div class="adm-modal"><div class="adm-bk" data-a="formClose"></div><form class="adm-form gpanel" data-a="formSubmit"><h3>' +
            (f.id ? '編輯使用者' : '新增 Pro 會員') +
            '</h3>' +
            '<label>Email<input class="adm-in" name="email" type="email" value="' +
            esc(f.email) +
            '"' +
            (googleAcct ? ' readonly title="Google 帳號的 Email 不能改"' : ' required') +
            ' autocomplete="off"></label>' +
            '<label>名稱<input class="adm-in" name="name" value="' +
            esc(f.name) +
            '" placeholder="選填，如 Kobe" autocomplete="off"></label>' +
            '<label>描述<input class="adm-in" name="desc" value="' +
            esc(f.desc) +
            '" placeholder="選填，如 測試付費" autocomplete="off"></label>' +
            (f.id ? '<label class="adm-chk big"><input type="checkbox" name="isPro"' + (f.isPro ? ' checked' : '') + '> Pro 會員</label>' : '') +
            (f.isPro
                ? '<label>到期日<input class="adm-in" name="expiry" type="date" value="' +
                  esc(f.expiry || '') +
                  '" min="' +
                  ymd(startOfToday()) +
                  '" required></label><div class="adm-quick"><span class="adm-mut">' +
                  esc(remain) +
                  '</span>' +
                  QUICK.map(function (q) {
                      return '<button type="button" class="gbtn adm-sm" data-a="extend" data-v="' + q[0] + '">+' + q[1] + '</button>';
                  }).join('') +
                  '</div>'
                : '') +
            '<div class="adm-acts end"><button type="button" class="gbtn adm-sm" data-a="formClose">取消</button><button class="gbtn adm-sm adm-pri" type="submit"' +
            (S.busy ? ' disabled' : '') +
            '>' +
            (S.busy ? '處理中…' : '確定') +
            '</button></div></form></div>'
        );
    }

    function feedbackHtml() {
        var bar =
            '<div class="adm-bar"><select class="adm-in" data-a="fbStatus">' +
            [
                ['', '全部'],
                ['open', '待處理'],
                ['replied', '已回覆'],
                ['closed', '已結案'],
            ]
                .map(function (o) {
                    return '<option value="' + o[0] + '"' + (S.fbStatus === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
                })
                .join('') +
            '</select><button class="gbtn adm-sm" data-a="reloadFb"' +
            (S.fbLoading ? ' disabled' : '') +
            '>' +
            (S.fbLoading ? '載入中…' : '重新整理') +
            '</button></div>';
        if (!S.feedback.length) return bar + '<p class="adm-empty">' + (S.fbLoading ? '載入中…' : '目前沒有留言') + '</p>';
        var LABEL = { open: '待處理', replied: '已回覆', closed: '已結案' };
        return (
            bar +
            '<div class="adm-list">' +
            S.feedback
                .map(function (fb) {
                    var imgs = fbImages[fb.id] || [];
                    return (
                        '<article class="adm-card gpanel"><div class="adm-row">' +
                        (fb.user.avatar ? '<img class="adm-av sm" src="' + esc(fb.user.avatar) + '" alt="" referrerpolicy="no-referrer">' : '<div class="adm-av sm">👤</div>') +
                        '<div class="adm-info"><div class="adm-nm">' +
                        esc(fb.user.name || '（未命名）') +
                        '<span class="adm-tag st-' +
                        esc(fb.status) +
                        '">' +
                        esc(LABEL[fb.status] || fb.status) +
                        '</span></div><div class="adm-mut">' +
                        esc(fb.user.email || fb.userId) +
                        ' · ' +
                        fmtTime(fb.createdAt) +
                        '</div></div></div>' +
                        '<div class="adm-fb">' +
                        esc(fb.content) +
                        '</div>' +
                        (imgs.length
                            ? '<div class="adm-imgs">' +
                              imgs
                                  .map(function (u) {
                                      return '<a href="' + u + '" target="_blank" rel="noopener"><img src="' + u + '" alt="圖片"></a>';
                                  })
                                  .join('') +
                              '</div>'
                            : fb.images.length
                              ? '<div class="adm-mut sm">圖片載入中…</div>'
                              : '') +
                        (fb.adminReply ? '<div class="adm-reply"><div class="adm-mut sm">管理員回覆 · ' + fmtTime(fb.repliedAt) + '</div>' + esc(fb.adminReply) + '</div>' : '') +
                        '<textarea class="adm-in" rows="2" data-fb="' +
                        fb.id +
                        '" placeholder="' +
                        (fb.adminReply ? '補充回覆…' : '輸入回覆…') +
                        '">' +
                        esc(drafts[fb.id] || '') +
                        '</textarea><div class="adm-acts end"><button class="gbtn adm-sm" data-a="reply" data-id="' +
                        fb.id +
                        '">送出回覆</button><button class="gbtn adm-sm adm-pri" data-a="replyClose" data-id="' +
                        fb.id +
                        '">回覆並結案</button></div></article>'
                    );
                })
                .join('') +
            '</div>'
        );
    }
    var drafts = {};

    /* ---------- 資料 ---------- */
    function loadUsers() {
        S.usersLoading = true;
        render();
        return api('GET', '/admin/users' + (S.onlyPaid ? '?tier=paid' : ''))
            .then(function (d) {
                S.users = d.items || [];
                if (d.online_threshold_sec) S.onlineSec = d.online_threshold_sec;
            })
            .catch(function (e) {
                if (token) toast('載入使用者失敗：' + e.message);
            })
            .then(function () {
                S.usersLoading = false;
                render();
            });
    }
    function loadFeedback() {
        S.fbLoading = true;
        render();
        return api('GET', '/admin/feedback' + (S.fbStatus ? '?status=' + S.fbStatus : ''))
            .then(function (d) {
                S.feedback = d.items || [];
                S.feedback.forEach(function (fb) {
                    if (fb.images.length && !fbImages[fb.id]) loadImages(fb);
                });
            })
            .catch(function (e) {
                if (token) toast('載入回饋失敗：' + e.message);
            })
            .then(function () {
                S.fbLoading = false;
                render();
            });
    }
    // <img> 不能帶 Authorization：用 fetch 取回圖片再轉成 object URL
    function loadImages(fb) {
        Promise.all(
            fb.images.map(function (key) {
                return api('GET', '/admin/feedback/image/' + encodeURIComponent(key), undefined, true)
                    .then(function (r) {
                        return r.blob();
                    })
                    .then(function (b) {
                        var u = URL.createObjectURL(b);
                        objectUrls.push(u);
                        return u;
                    })
                    .catch(function (e) {
                        console.warn('[admin] 圖片載入失敗', key, e);
                        return null;
                    });
            }),
        ).then(function (urls) {
            fbImages[fb.id] = urls.filter(Boolean);
            if (S.tab === 'feedback') render();
        });
    }

    function openForm(u) {
        if (u) {
            var pn = parseName(u.name);
            S.form = {
                id: u.id,
                email: u.email || '',
                name: pn.name,
                desc: pn.desc,
                isPro: u.tier === 'paid',
                expiry: u.expiresAt ? ymd(new Date(u.expiresAt * 1000)) : '',
            };
        } else S.form = { id: null, email: '', name: '', desc: '', isPro: true, expiry: ymd(addMonths(startOfToday(), 12)) };
        render();
    }
    // 把表單目前輸入的值收回 S.form（重畫前要先做，不然打到一半的字會不見）
    function readForm() {
        var el = root.querySelector('.adm-form');
        if (!el || !S.form) return;
        ['email', 'name', 'desc', 'expiry'].forEach(function (k) {
            if (el.elements[k]) S.form[k] = el.elements[k].value;
        });
        if (el.elements.isPro) S.form.isPro = el.elements.isPro.checked;
        S.form.touched = true;
    }
    function submitForm() {
        readForm();
        var f = S.form;
        var email = f.email.trim().toLowerCase();
        if (!f.id && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast('Email 格式不正確');
        if (f.isPro && !f.expiry) return toast('請選擇到期日');
        var name = f.name.trim(),
            desc = f.desc.trim();
        var fullName = desc ? (name + ' (' + desc + ')').trim() : name;
        var expiresAt;
        if (f.isPro) {
            var p = f.expiry.split('-').map(Number);
            expiresAt = Math.floor(new Date(p[0], p[1] - 1, p[2], 23, 59, 59).getTime() / 1000); // 到期日當天結束前都有效
        }
        var req;
        if (f.id) {
            var body = { name: fullName, tier: f.isPro ? 'paid' : 'free' };
            if (f.isPro) body.expiresAt = expiresAt;
            if (String(f.id).indexOf('manual:') === 0) body.email = email;
            req = api('PUT', '/admin/users/' + encodeURIComponent(f.id), body);
        } else req = api('POST', '/admin/users', { email: email, name: fullName, expiresAt: expiresAt });
        S.busy = true;
        render();
        req.then(
            function () {
                toast(f.id ? '已儲存' : '已開通 ' + email);
                S.form = null;
                S.busy = false;
                loadUsers();
            },
            function (e) {
                S.busy = false;
                toast((f.id ? '儲存失敗：' : '新增失敗：') + e.message);
                render();
            },
        );
    }

    /* ---------- 事件 ---------- */
    root.addEventListener('submit', function (e) {
        e.preventDefault();
        var a = e.target.dataset.a;
        if (a === 'login') {
            var u = e.target.elements.u.value,
                p = e.target.elements.p.value;
            S.loginUser = u;
            S.busy = true;
            renderLogin();
            api('POST', '/admin/login', { username: u, password: p })
                .then(function (d) {
                    token = d.token;
                    localStorage.setItem(TOKEN_KEY, token);
                    toast('登入成功');
                    S.busy = false;
                    start();
                })
                .catch(function (err) {
                    S.busy = false;
                    toast(err.message || '登入失敗');
                    renderLogin();
                });
        } else if (a === 'formSubmit') submitForm();
    });
    root.addEventListener('click', function (e) {
        var b = e.target.closest('[data-a]');
        if (!b || b.tagName === 'FORM' || b.tagName === 'INPUT' || b.tagName === 'SELECT') return;
        var a = b.dataset.a,
            id = b.dataset.id;
        var user = function () {
            return S.users.filter(function (u) {
                return u.id === id;
            })[0];
        };
        if (a === 'logout') logout();
        else if (a === 'tab') {
            S.tab = b.dataset.v;
            if (S.tab === 'feedback' && !S.feedback.length) loadFeedback();
            else render();
        } else if (a === 'reloadUsers') loadUsers();
        else if (a === 'reloadFb') loadFeedback();
        else if (a === 'add') openForm(null);
        else if (a === 'edit') openForm(user());
        else if (a === 'formClose') {
            S.form = null;
            render();
        } else if (a === 'extend') {
            readForm();
            var today = startOfToday();
            var cur = S.form.expiry ? new Date(S.form.expiry + 'T00:00:00') : null;
            S.form.expiry = ymd(addMonths(cur && cur > today ? cur : today, +b.dataset.v));
            render();
        } else if (a === 'dev') {
            if (S.openDev === id) {
                S.openDev = null;
                return render();
            }
            S.openDev = id;
            S.devices = null;
            render();
            api('GET', '/admin/users/' + encodeURIComponent(id) + '/devices')
                .then(function (d) {
                    if (S.openDev === id) S.devices = d.items || [];
                })
                .catch(function (err) {
                    toast('載入裝置失敗：' + err.message);
                    S.devices = [];
                })
                .then(render);
        } else if (a === 'del') {
            var u = user();
            if (!u || !confirm('確定要刪除 ' + (u.email || u.id) + '？\n會一併刪除訂閱、裝置、同步資料與意見回饋，無法復原。')) return;
            api('DELETE', '/admin/users/' + encodeURIComponent(id)).then(
                function () {
                    S.users = S.users.filter(function (x) {
                        return x.id !== id;
                    });
                    if (S.openDev === id) S.openDev = null;
                    toast('已刪除');
                    render();
                },
                function (err) {
                    toast('刪除失敗：' + err.message);
                },
            );
        } else if (a === 'reply' || a === 'replyClose') {
            var fid = +id;
            var text = (drafts[fid] || '').trim();
            if (!text) return toast('請輸入回覆內容');
            api('POST', '/admin/feedback/' + fid + '/reply', { reply: text, close: a === 'replyClose' }).then(
                function (d) {
                    var fb = S.feedback.filter(function (x) {
                        return x.id === fid;
                    })[0];
                    if (fb) {
                        fb.adminReply = text;
                        fb.repliedAt = d.repliedAt;
                        fb.status = d.status;
                    }
                    drafts[fid] = '';
                    toast('已回覆');
                    render();
                },
                function (err) {
                    toast('回覆失敗：' + err.message);
                },
            );
        }
    });
    root.addEventListener('input', function (e) {
        var t = e.target;
        if (t.dataset.a === 'kw') {
            S.kw = t.value;
            var ul = root.querySelector('.adm-ulist');
            if (ul) ul.innerHTML = userListHtml();
        } else if (t.dataset.fb) drafts[t.dataset.fb] = t.value;
    });
    root.addEventListener('change', function (e) {
        var t = e.target;
        if (t.dataset.a === 'onlyPaid') {
            S.onlyPaid = t.checked;
            loadUsers();
        } else if (t.dataset.a === 'fbStatus') {
            S.fbStatus = t.value;
            loadFeedback();
        } else if (t.name === 'isPro' && S.form) {
            readForm();
            if (S.form.isPro && (!S.form.expiry || new Date(S.form.expiry + 'T00:00:00') < startOfToday())) S.form.expiry = ymd(addMonths(startOfToday(), 12));
            render();
        } else if (t.name === 'expiry' && S.form) {
            readForm();
            render();
        }
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && S.form) {
            S.form = null;
            render();
        }
    });

    function start() {
        render();
        loadUsers();
    }
    if (token) start();
    else render();
})();
