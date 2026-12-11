/* Settings: language, office, times, grace, weekly off, PIN, install, reset */
'use strict';

Object.assign(I18N.en, {
  'home.title': 'Mark Attendance', 'home.sub': 'Look at the camera to check in or out.', soon: 'Coming soon',
  'nav.home': 'Attend', 'nav.today': 'Today', 'nav.staff': 'Staff', 'nav.reports': 'Reports', 'nav.settings': 'Settings',
  'net.on': 'Online', 'net.off': 'Offline', 'storage.full': 'Phone storage is full',
  's.lang': 'Language', 's.office': 'Office', 's.officeName': 'Office name', 's.start': 'Office start', 's.end': 'Office end',
  's.grace': 'Grace minutes (late after this)', 's.weekOff': 'Weekly off days', 's.pin': 'Admin PIN',
  's.pinNew': 'New PIN (leave empty to keep)', 's.saved': 'Settings saved', 's.bad': 'Check the times and PIN (4-8 digits)',
  's.data': 'Data', 's.reset': 'Delete all data', 's.resetAsk': 'Delete ALL staff and records from this phone?', 's.resetDone': 'All data deleted',
  's.install': 'Install app on home screen', 's.installed': 'App is installed',
  's.iosTip': 'iPhone: tap Share, then "Add to Home Screen".', 's.about': 'Face data stays on this phone only. Nothing is uploaded.'
});

const LANGS = [['en', 'English'], ['ur', 'اردو'], ['hi', 'हिन्दी'], ['gu', 'ગુજરાતી']];

/* Install prompt (Android / Chrome) */
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
addEventListener('appinstalled', () => { installEvt = null; toast(t('s.installed'), 'ok'); });
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;

views.settings = function () {
  const box = $('#settingsBody'); box.className = '';
  const loc = { en: 'en-GB', ur: 'ur-PK', hi: 'hi-IN', gu: 'gu-IN' }[settings.lang];
  const dayName = i => new Date(2024, 0, 7 + i).toLocaleDateString(loc, { weekday: 'short' });   // 7 Jan 2024 = Sunday
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  box.innerHTML = `
    <label>${t('s.lang')}</label>
    <div class="langs">${LANGS.map(([k, n]) => `<button class="${settings.lang === k ? 'on' : ''}" data-l="${k}">${n}</button>`).join('')}</div>

    <h3 class="sec">${t('s.office')}</h3>
    <label>${t('s.officeName')}</label><input id="sOffice" value="${esc(settings.office)}">
    <div class="row2" style="margin-top:0">
      <div style="flex:1"><label>${t('s.start')}</label><input type="time" id="sStart" value="${settings.start}"></div>
      <div style="flex:1"><label>${t('s.end')}</label><input type="time" id="sEnd" value="${settings.end}"></div></div>
    <label>${t('s.grace')}</label><input type="number" id="sGrace" min="0" max="120" value="${settings.grace}" inputmode="numeric">
    <label>${t('s.weekOff')}</label>
    <div class="days">${[0, 1, 2, 3, 4, 5, 6].map(i => `<label class="day"><input type="checkbox" value="${i}" ${(settings.weekOff || []).includes(i) ? 'checked' : ''}><span>${dayName(i)}</span></label>`).join('')}</div>
    <label>${t('s.pinNew')}</label><input type="password" id="sPin" inputmode="numeric" maxlength="8" autocomplete="new-password">
    <button class="btn block" id="sSave" style="margin-top:14px">${t('save')}</button>

    <h3 class="sec">${t('s.install')}</h3>
    ${isStandalone() ? `<div class="muted">✓ ${t('s.installed')}</div>`
      : `<button class="btn ghost block" id="sInstall">📲 ${t('s.install')}</button>${ios ? `<p class="muted">${t('s.iosTip')}</p>` : ''}`}

    <h3 class="sec">${t('s.data')}</h3>
    <div id="sDataBtns"></div>
    <button class="btn bad block" id="sReset" style="margin-top:10px">${t('s.reset')}</button>
    <p class="muted" style="margin-top:14px">🔒 ${t('s.about')}</p>
    <p class="muted ltr" style="text-align:center">Face Attendance demo · v1.0</p>`;

  box.querySelectorAll('.langs button').forEach(b => b.onclick = () => {
    settings.lang = b.dataset.l; Store.set('settings', settings); applyLang(); netState(); views.settings();
  });
  $('#sSave').onclick = async () => {
    if (!(await pinPrompt())) return;
    const start = $('#sStart').value, end = $('#sEnd').value, pin = $('#sPin').value.trim();
    const grace = Math.max(0, Math.min(120, parseInt($('#sGrace').value, 10) || 0));
    if (!start || !end || toMin(end) <= toMin(start) || (pin && !/^\d{4,8}$/.test(pin))) return toast(t('s.bad'), 'bad');
    Object.assign(settings, {
      office: $('#sOffice').value.trim() || 'Face Attendance', start, end, grace,
      weekOff: [...box.querySelectorAll('.days input:checked')].map(i => +i.value)
    });
    if (pin) settings.pin = pin;
    Store.set('settings', settings); refreshHeader(); toast(t('s.saved'), 'ok'); views.settings();
  };
  const ib = $('#sInstall');
  if (ib) ib.onclick = async () => {
    if (installEvt) { installEvt.prompt(); await installEvt.userChoice; installEvt = null; views.settings(); }
    else toast(ios ? t('s.iosTip') : '⋮ → Install app / Add to Home screen');
  };
  $('#sReset').onclick = async () => {
    if (!(await pinPrompt()) || !confirm(t('s.resetAsk'))) return;
    DB.saveEmployees([]); DB.saveRecords([]); toast(t('s.resetDone')); views.settings();
  };
  if (window.demoButtons) demoButtons($('#sDataBtns'));
};
