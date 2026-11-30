/* نبض — منطق المنصة. كل قسم يبدأ بمعرّفه من architecture/graph.json */
(() => {
  'use strict';
  const CFG = window.NABD_CONFIG || {};
  const SEED = window.SEED || { accounts: [], posts: [] };

  const PLAT = {
    youtube:   { name: 'يوتيوب',   ab: 'YT', c: '#B91C1C' },
    tiktok:    { name: 'تيك توك',  ab: 'TT', c: '#111827' },
    facebook:  { name: 'فيسبوك',   ab: 'FB', c: '#1D4ED8' },
    instagram: { name: 'إنستغرام', ab: 'IG', c: '#B4235A' },
    linkedin:  { name: 'لينكدإن',  ab: 'IN', c: '#0E5A8A' },
    x:         { name: 'إكس',      ab: 'X',  c: '#27272A' },
    snapchat:  { name: 'سناب شات', ab: 'SC', c: '#A16207' },
    threads:   { name: 'ثريدز',    ab: 'TH', c: '#3F3F46' }
  };
  const LEVEL = {
    viral: { label: 'فيرال', cls: 'lv-viral' },
    super: { label: 'سوبر ترند', cls: 'lv-super' },
    trend: { label: 'ترند', cls: 'lv-trend' }
  };

  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => (n == null || isNaN(n) ? '—' : Number(n).toLocaleString('en-US'));
  const pct = (n, d = 1) => (n == null || !isFinite(n) ? '—' : (n * 100).toFixed(d) + '%');
  const money = (n) => (n == null || !isFinite(n) ? '—' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ر.س');
  const badge = (p, sm) => { const m = PLAT[p] || { ab: '?', c: '#5A6072' }; return `<span class="pbadge${sm ? ' sm' : ''}" style="background:${m.c}">${m.ab}</span>`; };
  const pname = (p) => (PLAT[p] ? PLAT[p].name : p);
  const kindName = (k) => (k === 'short' ? 'شورتس' : '');
  const uid = () => Math.random().toString(36).slice(2, 10);
  const today = () => new Date().toISOString().slice(0, 10);

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, 3500);
  }

  /* [MOD-AUTH] المصادقة بحساب جوجل */
  const Auth = {
    user: null, token: null, tokenExp: 0,
    hasClient: () => !!(CFG.GOOGLE_CLIENT_ID && CFG.GOOGLE_CLIENT_ID.includes('.apps.googleusercontent.com')),
    restore() {
      try { const s = JSON.parse(localStorage.getItem('nabd:session') || 'null'); if (s && s.email) this.user = s; } catch (e) { /* ignore */ }
      return this.user;
    },
    persist() { try { localStorage.setItem('nabd:session', JSON.stringify(this.user)); } catch (e) { /* ignore */ } },
    waitGis(ms = 6000) {
      return new Promise((res) => {
        const t0 = Date.now();
        (function poll() { if (window.google && google.accounts) return res(true); if (Date.now() - t0 > ms) return res(false); setTimeout(poll, 100); })();
      });
    },
    async mountButton() {
      const note = $('#login-note');
      if (!this.hasClient()) {
        note.hidden = false;
        note.textContent = 'تسجيل الدخول بجوجل غير مفعّل بعد: ضع معرّف OAuth في assets/config.js. تقدر تجرب المنصة الآن بدون تسجيل.';
        return;
      }
      const ok = await this.waitGis();
      if (!ok) { note.hidden = false; note.textContent = 'تعذّر تحميل خدمة جوجل. تحقق من الاتصال وأعد تحميل الصفحة.'; return; }
      google.accounts.id.initialize({ client_id: CFG.GOOGLE_CLIENT_ID, callback: (r) => this.onCredential(r), auto_select: false, ux_mode: 'popup' });
      google.accounts.id.renderButton($('#gbtn'), { theme: 'filled_blue', size: 'large', shape: 'pill', text: 'signin_with', locale: 'ar', width: 300 });
    },
    onCredential(resp) {
      try {
        const b64 = resp.credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const p = JSON.parse(new TextDecoder().decode(bytes));
        this.user = { name: p.name, email: p.email, picture: p.picture, demo: false };
        this.persist();
        start();
      } catch (e) { toast('تعذّر قراءة بيانات تسجيل الدخول'); }
    },
    demo() { this.user = { name: 'وضع التجربة', email: 'demo', demo: true }; this.persist(); start(); },
    signOut() {
      try { if (window.google && google.accounts) google.accounts.id.disableAutoSelect(); } catch (e) { /* ignore */ }
      try { if (this.token && window.google) google.accounts.oauth2.revoke(this.token, () => {}); } catch (e) { /* ignore */ }
      localStorage.removeItem('nabd:session'); this.user = null; this.token = null; location.hash = ''; location.reload();
    },
    async getToken() {
      if (this.token && Date.now() < this.tokenExp) return this.token;
      if (!this.hasClient()) throw new Error('فعّل الدخول بجوجل أولًا (معرّف OAuth في config.js)');
      if (!(await this.waitGis())) throw new Error('خدمة جوجل غير متاحة');
      return new Promise((resolve, reject) => {
        const tc = google.accounts.oauth2.initTokenClient({
          client_id: CFG.GOOGLE_CLIENT_ID,
          scope: 'https://www.googleapis.com/auth/youtube.readonly',
          hint: this.user && !this.user.demo ? this.user.email : undefined,
          callback: (t) => {
            if (t.error) return reject(new Error(t.error_description || t.error));
            this.token = t.access_token; this.tokenExp = Date.now() + ((t.expires_in || 3600) - 60) * 1000; resolve(this.token);
          },
          error_callback: (e) => reject(new Error(e && e.type === 'popup_closed' ? 'أُغلقت نافذة جوجل قبل الموافقة' : 'تعذّر الحصول على إذن يوتيوب'))
        });
        tc.requestAccessToken();
      });
    }
  };

  /* [MOD-STORE] التخزين المحلي لكل مستخدم */
  let state = null;
  const Store = {
    key: () => 'nabd:data:' + (Auth.user ? Auth.user.email : 'demo'),
    blank: () => ({ accounts: [], posts: [], campaigns: [], competitors: [], updated: null }),
    seeded() { return { accounts: JSON.parse(JSON.stringify(SEED.accounts)), posts: JSON.parse(JSON.stringify(SEED.posts)), campaigns: [], competitors: [], updated: SEED.snapshotDate }; },
    load() {
      try { const raw = localStorage.getItem(this.key()); if (raw) return JSON.parse(raw); } catch (e) { /* ignore */ }
      return Auth.user && Auth.user.demo ? this.seeded() : this.blank();
    },
    save() { try { localStorage.setItem(this.key(), JSON.stringify(state)); } catch (e) { toast('تعذّر الحفظ في المتصفح'); } }
  };

  /* [MOD-VIRAL] كاشف الفيرال — [RULE-VIRAL-THRESHOLDS] */
  const Viral = {
    median(a) { const s = a.filter((x) => x != null).slice().sort((x, y) => x - y); if (!s.length) return 0; const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; },
    level(r) { return r >= 10 ? 'viral' : r >= 5 ? 'super' : r >= 2 ? 'trend' : null; },
    groupKey: (p) => p.platform + ':' + (p.kind || 'video'),
    classify(posts) {
      const groups = {};
      posts.forEach((p) => { (groups[this.groupKey(p)] = groups[this.groupKey(p)] || []).push(p.views); });
      const med = {}; Object.keys(groups).forEach((k) => { med[k] = this.median(groups[k]); });
      return posts.map((p) => {
        const m = med[this.groupKey(p)] || 0;
        const ratio = m > 0 && p.views != null ? p.views / m : 0;
        return Object.assign({}, p, { median: m, ratio, level: groups[this.groupKey(p)].length >= 3 ? this.level(ratio) : null });
      });
    }
  };

  /* كلمات المواضيع الرابحة (بدون ذكاء اصطناعي) */
  const STOP = new Set('في من على عن إلى الى مع هذا هذه ذلك التي الذي كيف ما ماذا لماذا هل أو او و ثم كل بين عند بعد قبل حتى لكل أهم اهم شرح دليل كامل مكمل الشامل شاملة the and of for to in a an is with your how what & | - — : ؟ ? ! ، , . 100% اللي يا انا انت هو هي نحن اكثر أكثر'.split(/\s+/));
  function keywords(titles, n = 12) {
    const cnt = {};
    titles.forEach((t) => {
      const seen = new Set();
      String(t || '').replace(/[#@]/g, ' ').replace(/[^\p{L}\p{N}\s_]/gu, ' ').split(/\s+/).forEach((w) => {
        const k = w.replace(/^ال(?=\p{L}{3})/u, '').toLowerCase();
        if (k.length < 3 || STOP.has(w) || STOP.has(k) || /^\d+$/.test(k) || seen.has(k)) return;
        seen.add(k); cnt[k] = cnt[k] || { w, n: 0 }; cnt[k].n++;
      });
    });
    return Object.values(cnt).filter((x) => x.n >= 2).sort((a, b) => b.n - a.n).slice(0, n).map((x) => x.w);
  }
  function ideasFrom(top, kws) {
    const out = [];
    const best = top.slice(0, 3);
    best.forEach((p) => out.push({ t: `جزء ثانٍ أو تكملة لـ «${p.title.slice(0, 60)}»`, why: `${LEVEL[p.level].label} على ${pname(p.platform)} — ${p.ratio.toFixed(1)}× وسيط حسابك` }));
    kws.slice(0, 3).forEach((k) => out.push({ t: `سلسلة قصيرة: «${k}» في 60 ثانية`, why: 'كلمة تتكرر في أعلى منشوراتك أداءً' }));
    if (kws[0]) out.push({ t: `أخطاء شائعة في «${kws[0]}» وكيف تتجنبها`, why: 'زاوية المشكلة والحل لموضوعك الرابح' });
    return out.slice(0, 6);
  }

  /* [MOD-YT] مزامنة يوتيوب — [EXT-YTAPI] */
  const YT = {
    async get(path, params) {
      const token = await Auth.getToken();
      const u = new URL('https://www.googleapis.com/youtube/v3/' + path);
      Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
      const r = await fetch(u, { headers: { Authorization: 'Bearer ' + token } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { if (r.status === 401) Auth.token = null; throw new Error((j.error && j.error.message) || 'خطأ من يوتيوب ' + r.status); }
      return j;
    },
    secs(iso) { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso || ''); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; },
    async videos(ids) {
      const out = [];
      for (let i = 0; i < ids.length; i += 50) {
        const r = await this.get('videos', { part: 'snippet,statistics,contentDetails', id: ids.slice(i, i + 50).join(',') });
        out.push(...(r.items || []));
      }
      return out;
    },
    async syncMine() {
      const ch = await this.get('channels', { part: 'snippet,statistics,contentDetails', mine: 'true' });
      const c = ch.items && ch.items[0];
      if (!c) throw new Error('لا توجد قناة يوتيوب على حساب جوجل هذا');
      let ids = [], page = '';
      for (let i = 0; i < 2; i++) {
        const pl = await this.get('playlistItems', Object.assign({ part: 'contentDetails', playlistId: c.contentDetails.relatedPlaylists.uploads, maxResults: 50 }, page ? { pageToken: page } : {}));
        ids.push(...pl.items.map((x) => x.contentDetails.videoId)); page = pl.nextPageToken; if (!page) break;
      }
      const vids = await this.videos(ids);
      const acc = { platform: 'youtube', name: c.snippet.title, handle: c.snippet.customUrl || '', channelId: c.id, url: 'https://www.youtube.com/channel/' + c.id, followers: +c.statistics.subscriberCount || 0, videos: +c.statistics.videoCount || 0, totalViews: +c.statistics.viewCount || 0, status: 'live', synced: today() };
      const posts = vids.map((v) => ({
        id: 'yt-' + v.id, platform: 'youtube', kind: this.secs(v.contentDetails.duration) <= 70 ? 'short' : 'video',
        title: v.snippet.title, date: v.snippet.publishedAt.slice(0, 10), views: +v.statistics.viewCount || 0,
        likes: v.statistics.likeCount != null ? +v.statistics.likeCount : null, comments: v.statistics.commentCount != null ? +v.statistics.commentCount : null,
        url: 'https://youtu.be/' + v.id
      }));
      return { acc, posts };
    },
    trending(region) { return this.get('videos', { part: 'snippet,statistics', chart: 'mostPopular', regionCode: region || CFG.TRENDING_REGION || 'SA', maxResults: 24, hl: 'ar' }); },
    async channel(input) {
      let s = String(input || '').trim(); const params = { part: 'snippet,statistics' };
      const idm = /channel\/(UC[\w-]{20,})/.exec(s) || /^(UC[\w-]{20,})$/.exec(s);
      const hm = /@([\w.\-؀-ۿ]+)/.exec(s);
      if (idm) params.id = idm[1]; else if (hm) params.forHandle = '@' + hm[1]; else params.forHandle = '@' + s.replace(/^@/, '');
      const r = await this.get('channels', params);
      const c = r.items && r.items[0]; if (!c) throw new Error('لم أجد هذه القناة');
      return { id: c.id, title: c.snippet.title, handle: c.snippet.customUrl || '', thumb: (c.snippet.thumbnails.default || {}).url, subs: +c.statistics.subscriberCount || 0, views: +c.statistics.viewCount || 0, videos: +c.statistics.videoCount || 0, added: today() };
    }
  };

  /* حسابات مشتقة */
  function platformStats() {
    const by = {};
    const cls = Viral.classify(state.posts);
    cls.forEach((p) => {
      const b = (by[p.platform] = by[p.platform] || { platform: p.platform, posts: 0, views: 0, likes: 0, comments: 0, eng: 0, engViews: 0, list: [] });
      b.posts++; b.views += p.views || 0; b.list.push(p);
      if (p.likes != null || p.comments != null) { b.likes += p.likes || 0; b.comments += p.comments || 0; b.engViews += p.views || 0; }
    });
    Object.values(by).forEach((b) => {
      b.median = Viral.median(b.list.map((p) => p.views));
      b.er = b.engViews ? (b.likes + b.comments) / b.engViews : null;
      b.top = b.list.slice().sort((x, y) => (y.views || 0) - (x.views || 0))[0];
      const acc = state.accounts.find((a) => a.platform === b.platform); b.followers = acc ? acc.followers : null;
    });
    return { by: Object.values(by).sort((a, b) => b.views - a.views), cls };
  }
  const ranked = (cls) => cls.filter((p) => p.level).sort((a, b) => b.ratio - a.ratio);

  /* [MOD-ROUTER] */
  const ROUTES = { summary: renderSummary, accounts: renderAccounts, trends: renderTrends, campaigns: renderCampaigns, competitors: renderCompetitors, reports: renderReports };
  function route() {
    const r = (location.hash.replace(/^#\/?/, '') || 'summary').split('?')[0];
    const fn = ROUTES[r] || renderSummary;
    document.querySelectorAll('#menu a').forEach((a) => { if (a.dataset.r === r) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    $('#view').innerHTML = fn();
    $('#view').focus({ preventScroll: true });
    if (fn.after) fn.after();
  }

  function levelPill(l) { return l ? `<span class="pill ${LEVEL[l].cls}">${LEVEL[l].label}</span>` : '<span class="muted small">عادي</span>'; }
  function emptyData() {
    return `<div class="empty">لا توجد بيانات بعد. اربط قناة يوتيوب أو أضف منشوراتك من <a href="#/accounts">حساباتي</a>${Auth.user.demo ? '' : '، أو <button class="btn btn-sm" data-action="import-seed" type="button">استورد لقطة الحسابات التجريبية</button>'}.</div>`;
  }
  function postsTable(list, withMedian) {
    if (!list.length) return '<div class="empty">لا توجد منشورات مصنّفة بعد.</div>';
    return `<div class="tbl-wrap"><table><thead><tr><th>المنشور</th><th>المنصة</th><th>التاريخ</th><th>المشاهدات</th>${withMedian ? '<th>الوسيط</th>' : ''}<th>× الوسيط</th><th>التصنيف</th></tr></thead><tbody>
      ${list.map((p) => `<tr><td class="t">${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.title)}</a>` : esc(p.title)}</td>
      <td>${badge(p.platform, true)} ${esc(pname(p.platform))} ${esc(kindName(p.kind))}</td><td class="muted num">${esc(p.date || p.ago || '—')}</td>
      <td class="num">${fmt(p.views)}</td>${withMedian ? `<td class="num muted">${fmt(Math.round(p.median))}</td>` : ''}<td class="up num">${p.ratio ? p.ratio.toFixed(1) + '×' : '—'}</td><td>${levelPill(p.level)}</td></tr>`).join('')}
    </tbody></table></div>`;
  }

  /* [UI-SUMMARY] */
  function renderSummary() {
    const { by, cls } = platformStats();
    const tot = by.reduce((s, b) => ({ v: s.v + b.views, l: s.l + b.likes, c: s.c + b.comments, ev: s.ev + b.engViews }), { v: 0, l: 0, c: 0, ev: 0 });
    const followers = state.accounts.reduce((s, a) => s + (a.followers || 0), 0);
    const rk = ranked(cls);
    const maxV = Math.max(1, ...by.map((b) => b.views));
    return `
    <div class="head"><div><div class="muted small">${esc(Auth.user.demo ? 'وضع التجربة · لقطة حقيقية بتاريخ ' + (state.updated || '') : 'آخر تحديث: ' + (state.updated || '—'))}</div><h1>ملخص العلامة</h1></div>
      <div class="actions"><a class="btn" href="#/reports">تقرير PDF</a><a class="btn btn-primary" href="#/accounts">إدارة الحسابات</a></div></div>
    ${!state.posts.length ? emptyData() : `
    <section class="kpis" aria-label="المؤشرات الرئيسية">
      <div class="kpi"><div class="l">المتابعون المعروفون</div><div class="v">${fmt(followers)}</div><div class="s">${state.accounts.length} حسابات</div></div>
      <div class="kpi"><div class="l">مشاهدات المنشورات المتتبعة</div><div class="v">${fmt(tot.v)}</div><div class="s">${state.posts.length} منشور</div></div>
      <div class="kpi"><div class="l">التفاعلات</div><div class="v">${fmt(tot.l + tot.c)}</div><div class="s">إعجابات وتعليقات</div></div>
      <div class="kpi"><div class="l">معدل التفاعل</div><div class="v">${pct(tot.ev ? (tot.l + tot.c) / tot.ev : null)}</div><div class="s">على المنشورات ذات البيانات</div></div>
      <div class="kpi"><div class="l">منشورات فيرال</div><div class="v">${rk.filter((p) => p.level === 'viral').length}</div><div class="s">${rk.filter((p) => p.level === 'super').length} سوبر ترند · ${rk.filter((p) => p.level === 'trend').length} ترند</div></div>
    </section>
    <div class="row">
      <section class="card"><div class="card-head"><h2>المشاهدات حسب المنصة</h2></div>
        <div class="bars" role="img" aria-label="مقارنة المشاهدات بين المنصات">
        ${by.map((b) => `<div class="bar"><span>${badge(b.platform, true)} ${esc(pname(b.platform))}</span><div class="track"><div class="fill" style="width:${(b.views / maxV) * 100}%;background:${PLAT[b.platform] ? PLAT[b.platform].c : '#4F46E5'}"></div></div><span class="num">${fmt(b.views)}</span></div>`).join('')}
        </div></section>
      <section class="card"><div class="card-head"><h2>أعلى منشوراتك انتشارًا</h2><a href="#/trends">الرادار ←</a></div>
        ${rk.slice(0, 5).map((p) => `<div style="display:flex;align-items:center;gap:12px;padding:10px 0;border-top:1px solid var(--line2)"><div style="flex:1;min-width:0"><div style="font-weight:600">${esc(p.title.slice(0, 80))}</div><div class="muted small">${esc(pname(p.platform))} · ${fmt(p.views)} مشاهدة · ${p.ratio.toFixed(1)}×</div></div>${levelPill(p.level)}</div>`).join('') || '<div class="empty">لا يوجد منشور تجاوز ضعف الوسيط بعد.</div>'}
      </section>
    </div>
    <section class="card"><h2 style="margin-bottom:12px">أداء كل منصة</h2>
      <div class="tbl-wrap"><table><thead><tr><th>المنصة</th><th>المتابعون</th><th>منشورات متتبعة</th><th>المشاهدات</th><th>وسيط المشاهدات</th><th>معدل التفاعل</th><th>أعلى منشور</th></tr></thead><tbody>
      ${by.map((b) => `<tr><td>${badge(b.platform, true)} <strong>${esc(pname(b.platform))}</strong></td><td class="num">${fmt(b.followers)}</td><td class="num">${b.posts}</td><td class="num">${fmt(b.views)}</td><td class="num">${fmt(Math.round(b.median))}</td><td class="num">${pct(b.er)}</td><td class="t">${esc((b.top && b.top.title || '').slice(0, 60))}</td></tr>`).join('')}
      </tbody></table></div></section>`}`;
  }

  /* [UI-ACCOUNTS] */
  function renderAccounts() {
    const plats = Object.keys(PLAT);
    const stLabel = { live: ['متصل مباشرة', 'ok'], snapshot: ['لقطة', 'ok'], partial: ['متصل جزئيًا', 'warn'], pending: ['يحتاج ربط رسمي', 'warn'], manual: ['يدوي', 'gray'] };
    const cards = state.accounts.map((a, i) => {
      const n = state.posts.filter((p) => p.platform === a.platform).length;
      const st = stLabel[a.status] || stLabel.manual;
      return `<div class="card acc"><div class="acc-top">${badge(a.platform)}<div style="min-width:0"><div style="font-weight:700">${esc(a.name)}</div><div class="muted small" dir="ltr">${esc(a.handle || '')}</div></div><span class="pill ${st[1]} ms">${st[0]}</span></div>
        <div class="stats2"><div><div class="muted small">المتابعون</div><div class="v num">${fmt(a.followers)}</div></div><div><div class="muted small">منشورات متتبعة</div><div class="v num">${n}</div></div></div>
        <div class="actions">${a.url ? `<a class="btn btn-sm" href="${esc(a.url)}" target="_blank" rel="noopener">فتح الحساب</a>` : ''}<button class="btn btn-sm" data-action="del-acc" data-i="${i}" type="button">حذف</button></div></div>`;
    }).join('');
    return `
    <div class="head"><div><h1>حساباتي</h1><p class="muted">اربط يوتيوب مباشرة بحساب جوجل، وأضف حسابات ومنشورات المنصات الأخرى يدويًا.</p></div>
      <div class="actions"><button class="btn btn-primary" data-action="sync-yt" type="button">ربط / تحديث قناة يوتيوب</button></div></div>
    ${Auth.user.demo && !Auth.hasClient() ? '<div class="card small muted">في وضع التجربة بدون معرّف جوجل لا يعمل ربط يوتيوب المباشر؛ البيانات المعروضة لقطة حقيقية.</div>' : ''}
    <section class="grid-cards">${cards || '<div class="empty">لا توجد حسابات بعد.</div>'}</section>
    <section class="card"><details><summary>+ إضافة حساب يدويًا</summary>
      <form data-form="acc" class="form-grid" style="margin-top:12px">
        <label class="field">المنصة<select name="platform">${plats.map((p) => `<option value="${p}">${PLAT[p].name}</option>`).join('')}</select></label>
        <label class="field">الاسم<input name="name" required></label>
        <label class="field">المعرّف<input name="handle" dir="ltr" placeholder="@name"></label>
        <label class="field">الرابط<input name="url" type="url" dir="ltr" placeholder="https://"></label>
        <label class="field">المتابعون<input name="followers" type="number" min="0" inputmode="numeric"></label>
        <button class="btn btn-dark" type="submit">حفظ الحساب</button>
      </form></details></section>
    <section class="card"><details><summary>+ إضافة منشور يدويًا (تيك توك، فيسبوك، إنستغرام…)</summary>
      <form data-form="post" class="form-grid" style="margin-top:12px">
        <label class="field">المنصة<select name="platform">${plats.map((p) => `<option value="${p}">${PLAT[p].name}</option>`).join('')}</select></label>
        <label class="field" style="grid-column:span 2">عنوان أو وصف المنشور<input name="title" required></label>
        <label class="field">التاريخ<input name="date" type="date" value="${today()}"></label>
        <label class="field">المشاهدات<input name="views" type="number" min="0" required inputmode="numeric"></label>
        <label class="field">الإعجابات<input name="likes" type="number" min="0" inputmode="numeric"></label>
        <label class="field">التعليقات<input name="comments" type="number" min="0" inputmode="numeric"></label>
        <label class="field">الرابط<input name="url" type="url" dir="ltr"></label>
        <button class="btn btn-dark" type="submit">حفظ المنشور</button>
      </form></details></section>
    <section class="card"><div class="card-head"><h2>المنشورات المتتبعة (${state.posts.length})</h2>
      <div class="actions">${!Auth.user.demo ? '<button class="btn btn-sm" data-action="import-seed" type="button">استيراد اللقطة التجريبية</button>' : ''}<button class="btn btn-sm" data-action="export" type="button">تصدير JSON</button><label class="btn btn-sm">استيراد JSON<input type="file" accept="application/json" data-action="import-file" hidden></label></div></div>
      <div class="tbl-wrap"><table><thead><tr><th>المنشور</th><th>المنصة</th><th>التاريخ</th><th>المشاهدات</th><th>الإعجابات</th><th>التعليقات</th><th><span class="muted small">حذف</span></th></tr></thead><tbody>
      ${state.posts.slice().sort((a, b) => (b.views || 0) - (a.views || 0)).map((p) => `<tr><td class="t">${esc(p.title.slice(0, 90))}</td><td>${badge(p.platform, true)} ${esc(kindName(p.kind))}</td><td class="muted num">${esc(p.date || p.ago || '—')}</td><td class="num">${fmt(p.views)}</td><td class="num">${fmt(p.likes)}</td><td class="num">${fmt(p.comments)}</td><td><button class="btn btn-sm" data-action="del-post" data-id="${esc(p.id)}" type="button" aria-label="حذف المنشور">×</button></td></tr>`).join('') || '<tr><td colspan="7" class="muted">لا توجد منشورات.</td></tr>'}
      </tbody></table></div></section>`;
  }

  /* [UI-TRENDS] */
  let trendFilter = 'all', trendingCache = null;
  function renderTrends() {
    const cls = Viral.classify(state.posts);
    const rk = ranked(cls).filter((p) => trendFilter === 'all' || p.platform === trendFilter);
    const plats = [...new Set(state.posts.map((p) => p.platform))];
    const kws = keywords(ranked(cls).slice(0, 20).map((p) => p.title));
    const ideas = ideasFrom(ranked(cls), kws);
    return `
    <div class="head"><div><h1>رادار الترند والفيرال</h1><p class="muted">كل منشور يُقارن بوسيط حسابه على نفس المنصة ونوع المحتوى: ترند ≥ 2× · سوبر ترند ≥ 5× · فيرال ≥ 10×</p></div></div>
    <div class="chips" role="group" aria-label="تصفية حسب المنصة">
      <button class="chip" data-action="tf" data-p="all" aria-pressed="${trendFilter === 'all'}" type="button">الكل</button>
      ${plats.map((p) => `<button class="chip" data-action="tf" data-p="${p}" aria-pressed="${trendFilter === p}" type="button">${esc(pname(p))}</button>`).join('')}
    </div>
    <section class="kpis">
      ${['viral', 'super', 'trend'].map((l) => `<div class="kpi"><span class="pill ${LEVEL[l].cls}">${LEVEL[l].label}</span><div class="v">${rk.filter((p) => p.level === l).length}</div></div>`).join('')}
    </section>
    <section class="card"><div class="card-head"><h2>منشوراتك الصاعدة</h2></div>${state.posts.length ? postsTable(rk, true) : emptyData()}</section>
    <div class="row">
      <section class="card"><h2 style="margin-bottom:12px">المواضيع الرابحة</h2>
        ${kws.length ? `<div class="kw">${kws.map((k) => `<span>${esc(k)}</span>`).join('')}</div>` : '<div class="muted">تظهر بعد تصنيف منشورات كافية.</div>'}</section>
      <section class="card"><h2 style="margin-bottom:12px">اقتراح المواضيع</h2><div class="ideas">
        ${ideas.map((i) => `<div class="idea"><div><div style="font-weight:600;line-height:1.5">${esc(i.t)}</div><div class="muted small">${esc(i.why)}</div></div><button class="btn btn-sm btn-dark" data-action="copy" data-text="${esc(i.t)}" type="button">نسخ</button></div>`).join('') || '<div class="muted">لا توجد اقتراحات بعد.</div>'}
      </div></section>
    </div>
    <section class="card"><div class="card-head"><h2>الأكثر رواجًا الآن على يوتيوب</h2>
      <div class="actions"><label class="field" style="flex-direction:row;align-items:center">المنطقة <select id="region">${[['SA', 'السعودية'], ['EG', 'مصر'], ['AE', 'الإمارات'], ['KW', 'الكويت'], ['QA', 'قطر'], ['US', 'أمريكا']].map(([c, n]) => `<option value="${c}" ${(trendingCache && trendingCache.region === c) || (!trendingCache && c === (CFG.TRENDING_REGION || 'SA')) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <button class="btn btn-primary" data-action="load-trending" type="button">جلب الرائج</button></div></div>
      ${trendingCache ? `<div class="kw" style="margin-bottom:14px">${keywords(trendingCache.items.map((v) => v.snippet.title + ' ' + (v.snippet.tags || []).slice(0, 5).join(' '))).map((k) => `<span>${esc(k)}</span>`).join('')}</div>
        <div class="yt-list">${trendingCache.items.map((v) => `<a class="yt-item" href="https://youtu.be/${esc(v.id)}" target="_blank" rel="noopener"><img loading="lazy" alt="" src="${esc((v.snippet.thumbnails.medium || v.snippet.thumbnails.default || {}).url)}"><span class="t">${esc(v.snippet.title)}</span><span class="muted small">${esc(v.snippet.channelTitle)} · ${fmt(+v.statistics.viewCount)} مشاهدة</span></a>`).join('')}</div>`
        : '<div class="empty">اضغط «جلب الرائج» — يحتاج الدخول بجوجل وإذن قراءة يوتيوب.</div>'}
    </section>`;
  }

  /* [UI-CAMPAIGNS] */
  function renderCampaigns() {
    const rows = state.campaigns.map((c, i) => {
      const ctr = c.impressions ? c.clicks / c.impressions : null, cpc = c.clicks ? c.spend / c.clicks : null, cpr = c.results ? c.spend / c.results : null, roas = c.spend && c.revenue ? c.revenue / c.spend : null;
      return `<tr><td class="t">${esc(c.name)}</td><td>${badge(c.platform, true)} ${esc(pname(c.platform))}</td><td class="num">${money(c.spend)} / ${money(c.budget)}<div class="track" style="height:6px;border-radius:99px;background:var(--line2);margin-top:6px"><div style="height:6px;border-radius:99px;background:var(--brand);width:${c.budget ? Math.min(100, (c.spend / c.budget) * 100) : 0}%"></div></div></td>
        <td class="num">${fmt(c.impressions)}</td><td class="num">${fmt(c.clicks)}</td><td class="num">${pct(ctr, 2)}</td><td class="num">${money(cpc)}</td><td class="num">${fmt(c.results)}</td><td class="num">${money(cpr)}</td><td class="num"><strong>${roas ? roas.toFixed(1) + '×' : '—'}</strong></td>
        <td><button class="btn btn-sm" data-action="del-camp" data-i="${i}" type="button" aria-label="حذف الحملة">×</button></td></tr>`;
    }).join('');
    const sum = state.campaigns.reduce((s, c) => ({ sp: s.sp + (c.spend || 0), im: s.im + (c.impressions || 0), cl: s.cl + (c.clicks || 0), rs: s.rs + (c.results || 0), rv: s.rv + (c.revenue || 0) }), { sp: 0, im: 0, cl: 0, rs: 0, rv: 0 });
    return `
    <div class="head"><div><h1>الحملات الإعلانية</h1><p class="muted">أدخل أرقام حملاتك من مدير الإعلانات (ميتا، تيك توك، سناب، جوجل) والمنصة تحسب النتائج.</p></div></div>
    <section class="kpis">
      <div class="kpi"><div class="l">إجمالي الإنفاق</div><div class="v">${money(sum.sp)}</div></div>
      <div class="kpi"><div class="l">الظهور</div><div class="v">${fmt(sum.im)}</div></div>
      <div class="kpi"><div class="l">النقرات · CTR</div><div class="v">${fmt(sum.cl)}</div><div class="s">${pct(sum.im ? sum.cl / sum.im : null, 2)}</div></div>
      <div class="kpi"><div class="l">تكلفة النتيجة</div><div class="v">${money(sum.rs ? sum.sp / sum.rs : null)}</div></div>
      <div class="kpi"><div class="l">العائد ROAS</div><div class="v">${sum.sp && sum.rv ? (sum.rv / sum.sp).toFixed(1) + '×' : '—'}</div></div>
    </section>
    <section class="card"><h2 style="margin-bottom:12px">إضافة حملة</h2>
      <form data-form="camp" class="form-grid">
        <label class="field" style="grid-column:span 2">اسم الحملة<input name="name" required></label>
        <label class="field">المنصة<select name="platform">${['facebook', 'instagram', 'tiktok', 'snapchat', 'youtube', 'x', 'linkedin'].map((p) => `<option value="${p}">${PLAT[p].name}</option>`).join('')}</select></label>
        <label class="field">الميزانية (ر.س)<input name="budget" type="number" min="0" step="0.01"></label>
        <label class="field">المصروف (ر.س)<input name="spend" type="number" min="0" step="0.01" required></label>
        <label class="field">الظهور<input name="impressions" type="number" min="0"></label>
        <label class="field">النقرات<input name="clicks" type="number" min="0"></label>
        <label class="field">النتائج<input name="results" type="number" min="0"></label>
        <label class="field">الإيراد (ر.س)<input name="revenue" type="number" min="0" step="0.01"></label>
        <button class="btn btn-dark" type="submit">إضافة</button>
      </form></section>
    <section class="card"><h2 style="margin-bottom:12px">الحملات</h2>
      ${rows ? `<div class="tbl-wrap"><table><thead><tr><th>الحملة</th><th>المنصة</th><th>المصروف / الميزانية</th><th>الظهور</th><th>النقرات</th><th>CTR</th><th>تكلفة النقرة</th><th>النتائج</th><th>تكلفة النتيجة</th><th>ROAS</th><th><span class="muted small">حذف</span></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="empty">لا توجد حملات بعد.</div>'}
    </section>`;
  }

  /* [UI-COMPETITORS] */
  function renderCompetitors() {
    const mine = state.accounts.find((a) => a.platform === 'youtube');
    const list = (mine ? [{ title: mine.name + ' (أنت)', handle: mine.handle, subs: mine.followers, views: mine.totalViews, videos: mine.videos, me: true }] : []).concat(state.competitors);
    return `
    <div class="head"><div><h1>المنافسون</h1><p class="muted">أضف قنوات يوتيوب منافسة بالمعرّف (@name) أو الرابط، وقارن نفسك بها.</p></div></div>
    <section class="card"><form data-form="comp" class="form-grid">
      <label class="field" style="grid-column:span 2">معرّف القناة أو رابطها<input name="q" dir="ltr" placeholder="@channel أو https://youtube.com/@channel" required></label>
      <button class="btn btn-primary" type="submit">إضافة منافس</button></form></section>
    <section class="card">${list.length ? `<div class="tbl-wrap"><table><thead><tr><th>القناة</th><th>المشتركون</th><th>إجمالي المشاهدات</th><th>الفيديوهات</th><th>مشاهدات لكل فيديو</th><th></th></tr></thead><tbody>
      ${list.map((c, i) => `<tr style="${c.me ? 'background:#EEF2FF' : ''}"><td class="t">${esc(c.title)} <span class="muted small" dir="ltr">${esc(c.handle || '')}</span></td><td class="num">${fmt(c.subs)}</td><td class="num">${fmt(c.views)}</td><td class="num">${fmt(c.videos)}</td><td class="num">${c.views && c.videos ? fmt(Math.round(c.views / c.videos)) : '—'}</td><td>${c.me ? '' : `<button class="btn btn-sm" data-action="del-comp" data-i="${i - (mine ? 1 : 0)}" type="button" aria-label="حذف">×</button>`}</td></tr>`).join('')}
      </tbody></table></div>` : '<div class="empty">لا يوجد منافسون بعد.</div>'}</section>`;
  }

  /* [UI-REPORTS] */
  function reportText() {
    const { by, cls } = platformStats(); const rk = ranked(cls);
    const lines = [`تقرير نبض — ${today()}`, `الحساب: ${Auth.user.name}`, ''];
    by.forEach((b) => lines.push(`${pname(b.platform)}: ${fmt(b.views)} مشاهدة على ${b.posts} منشور · الوسيط ${fmt(Math.round(b.median))} · التفاعل ${pct(b.er)}`));
    lines.push('', `فيرال: ${rk.filter((p) => p.level === 'viral').length} · سوبر ترند: ${rk.filter((p) => p.level === 'super').length} · ترند: ${rk.filter((p) => p.level === 'trend').length}`, '', 'أعلى المنشورات:');
    rk.slice(0, 5).forEach((p, i) => lines.push(`${i + 1}. ${p.title.slice(0, 70)} — ${fmt(p.views)} (${p.ratio.toFixed(1)}×، ${LEVEL[p.level].label})`));
    return lines.join('\n');
  }
  function renderReports() {
    const { by, cls } = platformStats(); const rk = ranked(cls);
    return `
    <div class="head"><div><h1>تقرير الأداء</h1><p class="muted">${esc(Auth.user.name)} · ${today()}</p></div>
      <div class="actions"><button class="btn btn-primary" data-action="print" type="button">تنزيل PDF / طباعة</button><button class="btn" data-action="copy-report" type="button">نسخ ملخص للمشاركة</button></div></div>
    <section class="card"><h2 style="margin-bottom:12px">الأداء حسب المنصة</h2>
      <div class="tbl-wrap"><table><thead><tr><th>المنصة</th><th>المنشورات</th><th>المشاهدات</th><th>الوسيط</th><th>التفاعل</th></tr></thead><tbody>
      ${by.map((b) => `<tr><td>${esc(pname(b.platform))}</td><td class="num">${b.posts}</td><td class="num">${fmt(b.views)}</td><td class="num">${fmt(Math.round(b.median))}</td><td class="num">${pct(b.er)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">لا توجد بيانات.</td></tr>'}
      </tbody></table></div></section>
    <section class="card"><h2 style="margin-bottom:12px">أعلى 10 منشورات انتشارًا</h2>${postsTable(rk.slice(0, 10), false)}</section>
    <section class="card no-print"><h2 style="margin-bottom:8px">نص المشاركة</h2><pre style="white-space:pre-wrap;font-family:inherit;margin:0;font-size:14px;line-height:1.8">${esc(reportText())}</pre></section>`;
  }

  /* الأحداث */
  async function busy(btn, fn) {
    if (btn) { btn.disabled = true; btn.dataset.l = btn.textContent; btn.textContent = 'جارٍ التحميل…'; }
    try { await fn(); } catch (e) { toast(e.message || String(e)); } finally { if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = btn.dataset.l; } }
  }
  function num(v) { return v === '' || v == null ? null : Number(v); }

  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-action]'); if (!el || el.tagName === 'INPUT') return;
    const a = el.dataset.action;
    if (a === 'demo') return Auth.demo();
    if (a === 'signout') return Auth.signOut();
    if (a === 'tf') { trendFilter = el.dataset.p; return route(); }
    if (a === 'print') return window.print();
    if (a === 'copy' || a === 'copy-report') {
      const text = a === 'copy' ? el.dataset.text : reportText();
      return navigator.clipboard.writeText(text).then(() => toast('تم النسخ'), () => toast('تعذّر النسخ'));
    }
    if (a === 'del-post') { state.posts = state.posts.filter((p) => p.id !== el.dataset.id); Store.save(); return route(); }
    if (a === 'del-acc') { state.accounts.splice(+el.dataset.i, 1); Store.save(); return route(); }
    if (a === 'del-camp') { state.campaigns.splice(+el.dataset.i, 1); Store.save(); return route(); }
    if (a === 'del-comp') { state.competitors.splice(+el.dataset.i, 1); Store.save(); return route(); }
    if (a === 'import-seed') {
      const s = Store.seeded();
      s.accounts.forEach((acc) => { if (!state.accounts.some((x) => x.platform === acc.platform && x.handle === acc.handle)) state.accounts.push(acc); });
      const ids = new Set(state.posts.map((p) => p.id)); s.posts.forEach((p) => { if (!ids.has(p.id)) state.posts.push(p); });
      state.updated = state.updated || s.updated; Store.save(); toast('تم استيراد اللقطة'); return route();
    }
    if (a === 'export') {
      const blob = new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' });
      const u = URL.createObjectURL(blob); const l = document.createElement('a'); l.href = u; l.download = 'nabd-' + today() + '.json'; l.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); return;
    }
    if (a === 'sync-yt') return busy(el, async () => {
      const { acc, posts } = await YT.syncMine();
      state.accounts = state.accounts.filter((x) => !(x.platform === 'youtube' && (x.channelId === acc.channelId || x.status === 'snapshot')));
      state.accounts.unshift(acc);
      state.posts = state.posts.filter((p) => p.platform !== 'youtube').concat(posts);
      state.updated = today(); Store.save(); toast(`تمت مزامنة ${posts.length} فيديو من «${acc.name}»`); route();
    });
    if (a === 'load-trending') return busy(el, async () => {
      const region = ($('#region') || {}).value || 'SA';
      const r = await YT.trending(region); trendingCache = { region, items: r.items || [] }; route();
    });
  });

  document.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.dataset.action === 'import-file' && el.files[0]) {
      el.files[0].text().then((t) => {
        const d = JSON.parse(t);
        if (!d || !Array.isArray(d.posts)) throw new Error('bad');
        state = Object.assign(Store.blank(), d); Store.save(); toast('تم الاستيراد'); route();
      }).catch(() => toast('ملف غير صالح'));
    }
  });

  document.addEventListener('submit', (ev) => {
    const f = ev.target.closest('form[data-form]'); if (!f) return; ev.preventDefault();
    const d = Object.fromEntries(new FormData(f).entries()); const kind = f.dataset.form;
    if (kind === 'acc') { state.accounts.push({ platform: d.platform, name: d.name.trim(), handle: d.handle.trim(), url: d.url.trim(), followers: num(d.followers), status: 'manual' }); }
    if (kind === 'post') { state.posts.push({ id: 'm-' + uid(), platform: d.platform, kind: 'video', title: d.title.trim(), date: d.date || null, views: num(d.views) || 0, likes: num(d.likes), comments: num(d.comments), url: d.url.trim() || null }); }
    if (kind === 'camp') { state.campaigns.push({ name: d.name.trim(), platform: d.platform, budget: num(d.budget), spend: num(d.spend) || 0, impressions: num(d.impressions), clicks: num(d.clicks), results: num(d.results), revenue: num(d.revenue) }); }
    if (kind === 'comp') {
      const btn = f.querySelector('button[type=submit]');
      return busy(btn, async () => { const c = await YT.channel(d.q); if (state.competitors.some((x) => x.id === c.id)) throw new Error('القناة مضافة مسبقًا'); state.competitors.push(c); Store.save(); route(); });
    }
    state.updated = today(); Store.save(); toast('تم الحفظ'); route();
  });

  function renderMe() {
    const u = Auth.user;
    $('#me').innerHTML = `${u.picture ? `<img src="${esc(u.picture)}" alt="" referrerpolicy="no-referrer">` : ''}<div class="who"><div class="name">${esc(u.name)}</div><div>${esc(u.demo ? 'بدون تسجيل' : u.email)}</div></div><button data-action="signout" type="button">خروج</button>`;
  }

  function start() {
    $('#login').hidden = true; $('#app').hidden = false;
    state = Store.load(); renderMe(); route();
  }

  window.addEventListener('hashchange', () => { if (Auth.user) route(); });
  if (Auth.restore()) start();
  else { $('#login').hidden = false; Auth.mountButton(); }
})();
