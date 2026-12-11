/* Face Attendance – core: storage, i18n, navigation, clock, PWA */
'use strict';

/* ---------- Storage (all data stays on this phone) ---------- */
const Store = {
  get(key, def) { try { const v = localStorage.getItem('fa.' + key); return v ? JSON.parse(v) : def; } catch { return def; } },
  set(key, val) { localStorage.setItem('fa.' + key, JSON.stringify(val)); }
};

const DEFAULT_SETTINGS = {
  office: 'Face Attendance', start: '09:00', end: '18:00',
  grace: 10, pin: '1234', lang: 'en', weekOff: [0]   // 0 = Sunday
};
let settings = Object.assign({}, DEFAULT_SETTINGS, Store.get('settings', {}));

/* Data tables */
const DB = {
  employees() { return Store.get('employees', []); },
  saveEmployees(list) { Store.set('employees', list); },
  records() { return Store.get('records', []); },
  saveRecords(list) { Store.set('records', list); }
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- i18n (other languages added in Step 7) ---------- */
const I18N = { en: {} };
function t(key, vars) {
  let s = (I18N[settings.lang] && I18N[settings.lang][key]) || I18N.en[key] || key;
  if (vars) for (const k in vars) s = s.replace('{' + k + '}', vars[k]);
  return s;
}
function applyLang() {
  document.documentElement.lang = settings.lang;
  document.documentElement.dir = settings.lang === 'ur' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const v = t(el.dataset.i18n); if (v !== el.dataset.i18n) el.textContent = v;
  });
}

/* ---------- Helpers ---------- */
const $ = s => document.querySelector(s);
function toast(msg, type = '') {
  const el = $('#toast'); el.textContent = msg; el.className = 'toast show ' + type;
  clearTimeout(toast._t); toast._t = setTimeout(() => el.className = 'toast', 2600);
}

/* ---------- Modal + admin PIN ---------- */
function modal(html) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = '<div class="modal">' + html + '</div>';
  document.body.appendChild(wrap);
  return { el: wrap, close: () => wrap.remove() };
}
let pinOkUntil = 0;
function pinPrompt() {
  if (Date.now() < pinOkUntil) return Promise.resolve(true);
  return new Promise(res => {
    const m = modal(`<h3>${t('pin.title')}</h3>
      <input type="password" inputmode="numeric" maxlength="8" class="pin-in" autocomplete="off">
      <div class="row2"><button class="btn ghost" data-a="no">${t('cancel')}</button><button class="btn" data-a="ok">${t('ok')}</button></div>`);
    const inp = m.el.querySelector('input'); setTimeout(() => inp.focus(), 50);
    const done = ok => { m.close(); res(ok); };
    const check = () => {
      if (inp.value === String(settings.pin)) { pinOkUntil = Date.now() + 5 * 60000; done(true); }
      else { inp.value = ''; inp.classList.add('shake'); toast(t('pin.wrong'), 'bad'); setTimeout(() => inp.classList.remove('shake'), 400); }
    };
    m.el.querySelector('[data-a=ok]').onclick = check;
    m.el.querySelector('[data-a=no]').onclick = () => done(false);
    inp.onkeydown = e => { if (e.key === 'Enter') check(); };
  });
}

Object.assign(I18N.en, {
  ok: 'OK', cancel: 'Cancel', save: 'Save', back: 'Back', delete: 'Delete', search: 'Search…',
  'pin.title': 'Enter admin PIN', 'pin.wrong': 'Wrong PIN',
  'eng.loading': 'Loading face engine…', 'eng.fail': 'Face engine failed to load',
  'cam.fail': 'Camera not available. Allow camera permission.'
});

/* ---------- Navigation ---------- */
const views = {};   // modules register: views.today = () => {...}
function go(name) {
  Face.stopCamera();
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.view === name));
  if (views[name]) views[name]();
  window.scrollTo(0, 0);
}
document.querySelectorAll('.tabbar button').forEach(b => b.addEventListener('click', () => go(b.dataset.view)));

/* ---------- Header: clock + office + online state ---------- */
function tick() {
  const d = new Date();
  $('#clock').textContent = d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' }) +
    '  ' + d.toLocaleTimeString('en-GB');
}
function netState() { $('#netState').textContent = navigator.onLine ? t('net.on') : t('net.off'); }
function refreshHeader() { $('#officeName').textContent = settings.office; }

/* ---------- PWA: offline cache ---------- */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

/* ---------- Start ---------- */
applyLang(); refreshHeader(); tick(); netState();
setInterval(tick, 1000);
addEventListener('online', netState); addEventListener('offline', netState);
