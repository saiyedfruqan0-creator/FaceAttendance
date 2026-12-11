/* Attendance: face check-in/out, break out/in, leave records */
'use strict';

Object.assign(I18N.en, {
  'home.scan': 'Scan Face', 'home.stop': 'Stop', 'home.leave': 'Record Leave',
  'home.noStaff': 'No staff registered yet. Go to Staff → Register.',
  'scan.look': 'Look at the camera…', 'scan.unknown': 'Face not recognised',
  'act.in': 'Check In', 'act.out': 'Check Out', 'act.bout': 'Break Out', 'act.bin': 'Break In', 'act.leave': 'Leave',
  'st.none': 'Not checked in', 'st.in': 'Working since {t}', 'st.break': 'On break since {t}', 'st.out': 'Checked out at {t}',
  'st.leave': 'On leave today',
  'done.in': 'Checked in at {t}', 'done.out': 'Checked out at {t}', 'done.bout': 'Break started {t}', 'done.bin': 'Back from break {t}',
  'late': 'Late by {m} min', 'early': 'Left early by {m} min', 'again': 'Check in again', 'notMe': 'Not me',
  'lv.emp': 'Employee', 'lv.type': 'Leave type', 'lv.from': 'From', 'lv.to': 'To', 'lv.note': 'Note',
  'lv.sick': 'Sick', 'lv.casual': 'Casual', 'lv.annual': 'Annual', 'lv.unpaid': 'Unpaid',
  'lv.saved': '{n} leave day(s) saved', 'lv.bad': 'Check the dates'
});

/* ---------- Helpers shared by Today / Reports ---------- */
const pad2 = n => String(n).padStart(2, '0');
const dateKey = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const hhmm = iso => { const d = new Date(iso); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };
const hhmmss = iso => new Date(iso).toLocaleTimeString('en-GB');
const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const minOfDay = iso => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes(); };

const Att = {
  dayRecords(empId, day) {
    return DB.records().filter(r => r.empId === empId && r.date === day).sort((a, b) => a.ts.localeCompare(b.ts));
  },
  /* none | in | break | out | leave  (+ the record that set it) */
  state(empId, day = dateKey(new Date())) {
    const recs = this.dayRecords(empId, day);
    if (recs.some(r => r.type === 'leave')) return { s: 'leave' };
    const last = recs.filter(r => r.type !== 'leave').pop();
    if (!last) return { s: 'none' };
    return { s: { in: 'in', bin: 'in', bout: 'break', out: 'out' }[last.type], at: last.ts,
             since: last.type === 'bin' ? (recs.find(r => r.type === 'in') || last).ts : last.ts };
  },
  add(empId, type, extra = {}) {
    const now = new Date();
    const rec = Object.assign({ id: uid(), empId, type, ts: now.toISOString(), date: dateKey(now), method: 'face' }, extra);
    const list = DB.records(); list.push(rec); DB.saveRecords(list);
    return rec;
  }
};

/* ---------- Home view ---------- */
let scanning = false;

views.home = function () {
  scanning = false;
  const box = $('#homeBody'); box.className = '';
  const emps = DB.employees(), n = emps.length, day = dateKey(new Date());
  const states = emps.map(e => Att.state(e.id, day).s);
  const c = k => states.filter(s => s === k).length;
  box.innerHTML = `
    ${n ? `<div class="hstats" id="hStats">
      <div><b>${c('in') + c('break') + c('out')}<small>/${n}</small></b><span>${t('sum.present')}</span></div>
      <div><b>${c('break')}</b><span>${t('sum.break')}</span></div>
      <div><b>${c('none')}</b><span>${t('sum.absent')}</span></div>
      <div><b>${c('leave')}</b><span>${t('sum.leave')}</span></div></div>` : ''}
    <div id="homeCam"><div class="idle"><img src="icons/icon.svg" alt=""></div></div>
    <div id="homeCard"></div>
    ${n ? `<button class="btn block big" id="scanBtn">📷 ${t('home.scan')}</button>`
        : `<div class="empty">${t('home.noStaff')}</div><div id="homeDemo"></div>`}
    <button class="btn ghost block" id="leaveBtn" style="margin-top:10px">${t('home.leave')}</button>`;
  if (n) { $('#scanBtn').onclick = () => scanning ? stopScan() : startScan(); $('#hStats').onclick = () => go('today'); }
  else if (window.demoButtons) {
    $('#homeDemo').innerHTML = `<button class="btn ok block" id="hDemo">✨ ${t('demo.load')}</button>`;
    $('#hDemo').onclick = async () => { if (await pinPrompt()) { loadDemo(); views.home(); } };
  }
  $('#leaveBtn').onclick = async () => { stopScan(); if (await pinPrompt()) leaveForm(); };
};

function stopScan() {
  scanning = false; Face.stopCamera();
  const c = $('#homeCam'); if (c) c.innerHTML = '<div class="idle"><img src="icons/icon.svg" alt=""></div>';
  const b = $('#scanBtn'); if (b) b.textContent = '📷 ' + t('home.scan');
}

async function startScan() {
  $('#homeCard').innerHTML = '';
  const cam = cameraBlock(); $('#homeCam').innerHTML = ''; $('#homeCam').appendChild(cam.el);
  $('#scanBtn').textContent = t('home.stop');
  scanning = true;
  cam.status.textContent = t('eng.loading');
  try { await Face.load(); } catch { cam.status.textContent = t('eng.fail'); return; }
  try { await Face.startCamera(cam.video); } catch { cam.status.textContent = t('cam.fail'); return; }

  const emps = DB.employees();
  let lastId = null, hits = 0;
  while (scanning && Face.stream) {
    const r = await Face.detect(cam.video);
    if (!r) { Face.draw(cam.canvas, cam.video, null); cam.status.textContent = t('scan.look'); hits = 0; await sleep(120); continue; }
    const m = Face.match(r.descriptor, emps);
    Face.draw(cam.canvas, cam.video, r, m.emp ? '#1e9e4a' : '#d64545');
    if (!m.emp) { cam.status.textContent = t('scan.unknown'); hits = 0; await sleep(150); continue; }
    cam.status.textContent = m.emp.name;
    hits = (m.emp.id === lastId) ? hits + 1 : 1; lastId = m.emp.id;
    if (hits >= 2) {                        // same person in 2 frames in a row = confident
      if (navigator.vibrate) navigator.vibrate(80);
      stopScan();
      showPerson(m.emp, m.dist);
      return;
    }
    await sleep(80);
  }
}

function showPerson(emp, dist) {
  const st = Att.state(emp.id);
  const stTxt = {
    none: t('st.none'), in: t('st.in', { t: st.since && hhmm(st.since) }),
    break: t('st.break', { t: st.at && hhmm(st.at) }), out: t('st.out', { t: st.at && hhmm(st.at) }), leave: t('st.leave')
  }[st.s];
  const btns = {
    none: [['in', 'ok']], in: [['bout', 'warn'], ['out', 'bad']], break: [['bin', 'ok']],
    out: [['in', 'ghost', t('again')]], leave: [['in', 'ghost']]
  }[st.s];
  const score = Math.max(0, Math.round((1 - dist) * 100));
  $('#homeCard').innerHTML = `
    <div class="person">
      ${emp.photo ? `<img class="big-photo" src="${emp.photo}" alt="">` : ''}
      <div class="pname">${esc(emp.name)}</div>
      <div class="muted"><span class="ltr">${esc(emp.empId)}</span> · ${esc(emp.dept || '')} · ${score}%</div>
      <div class="pstate st-${st.s}">${stTxt}</div>
      <div class="acts">${btns.map(([a, cls, label]) => `<button class="btn ${cls}" data-a="${a}">${label || t('act.' + a)}</button>`).join('')}</div>
      <button class="btn ghost block" id="notMe">${t('notMe')}</button>
    </div>`;
  $('#homeCard').querySelectorAll('[data-a]').forEach(b => b.onclick = () => doAction(emp, b.dataset.a, dist));
  $('#notMe').onclick = () => { $('#homeCard').innerHTML = ''; startScan(); };
  clearTimeout(showPerson._t);
  showPerson._t = setTimeout(() => { if ($('#homeCard .person')) $('#homeCard').innerHTML = ''; }, 15000);
}

function doAction(emp, type, dist) {
  const rec = Att.add(emp.id, type, { dist: +dist.toFixed(3) });
  let msg = t('done.' + type, { t: hhmmss(rec.ts) });
  const now = minOfDay(rec.ts);
  if (type === 'in' && !Att.dayRecords(emp.id, rec.date).some(r => r.type === 'in' && r.id !== rec.id)) {
    const late = now - toMin(settings.start);
    if (late > settings.grace) msg += ' · ' + t('late', { m: late });
  }
  if (type === 'out') {
    const early = toMin(settings.end) - now;
    if (early > 0) msg += ' · ' + t('early', { m: early });
  }
  clearTimeout(showPerson._t);
  $('#homeCard').innerHTML = `<div class="person done"><div class="tick">✓</div>
    <div class="pname">${esc(emp.name)}</div><div class="pstate">${msg}</div></div>`;
  toast(t('done.' + type, { t: hhmm(rec.ts) }), 'ok');
  setTimeout(() => { if ($('#homeCard .done')) $('#homeCard').innerHTML = ''; }, 6000);
}

/* ---------- Leave form (admin) ---------- */
function leaveForm() {
  const emps = DB.employees();
  const today = dateKey(new Date());
  const m = modal(`<h3>${t('home.leave')}</h3>
    <label>${t('lv.emp')}</label><select id="lvEmp">${emps.map(e => `<option value="${e.id}">${esc(e.name)} (${esc(e.empId)})</option>`).join('')}</select>
    <label>${t('lv.type')}</label><select id="lvType">${['sick', 'casual', 'annual', 'unpaid'].map(k => `<option value="${k}">${t('lv.' + k)}</option>`).join('')}</select>
    <div class="row2" style="margin-top:0"><div style="flex:1"><label>${t('lv.from')}</label><input type="date" id="lvFrom" value="${today}"></div>
      <div style="flex:1"><label>${t('lv.to')}</label><input type="date" id="lvTo" value="${today}"></div></div>
    <label>${t('lv.note')}</label><input id="lvNote">
    <div class="row2"><button class="btn ghost" data-a="no">${t('cancel')}</button><button class="btn" data-a="ok">${t('save')}</button></div>`);
  const q = s => m.el.querySelector(s);
  q('[data-a=no]').onclick = m.close;
  q('[data-a=ok]').onclick = () => {
    if (!emps.length) return m.close();
    const from = new Date(q('#lvFrom').value + 'T12:00'), to = new Date(q('#lvTo').value + 'T12:00');
    if (isNaN(from) || isNaN(to) || to < from || (to - from) / 864e5 > 366) return toast(t('lv.bad'), 'bad');
    const empId = q('#lvEmp').value, list = DB.records(); let n = 0;
    for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
      const day = dateKey(d);
      if (list.some(r => r.empId === empId && r.date === day && r.type === 'leave')) continue;
      list.push({ id: uid(), empId, type: 'leave', date: day, ts: new Date().toISOString(), method: 'manual',
                  leaveType: q('#lvType').value, note: q('#lvNote').value.trim() });
      n++;
    }
    DB.saveRecords(list); m.close(); toast(t('lv.saved', { n }), 'ok');
  };
}
