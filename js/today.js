/* Today list + full history with search. Calc is reused by Reports. */
'use strict';

Object.assign(I18N.en, {
  'tab.today': 'Today', 'tab.history': 'History',
  'sum.present': 'Present', 'sum.break': 'On break', 'sum.out': 'Left', 'sum.absent': 'Absent', 'sum.leave': 'Leave', 'sum.late': 'Late',
  'col.in': 'In', 'col.out': 'Out', 'col.work': 'Worked', 'col.break': 'Break',
  'h.from': 'From', 'h.to': 'To', 'h.all': 'All types', 'h.count': '{n} records', 'h.more': 'Showing latest {n}', 'h.none': 'No records found',
  'tl.title': 'Timeline', 'manual': 'manual'
});

/* ---------- Day calculation ---------- */
const Calc = {
  /* recs = one employee, one day, sorted by time */
  day(recs, day) {
    const out = { firstIn: null, lastOut: null, workMin: 0, breakMin: 0, late: 0, early: 0, ot: 0, leave: null, present: false };
    const lv = recs.find(r => r.type === 'leave');
    if (lv) { out.leave = lv.leaveType || 'leave'; return out; }
    let workFrom = null, breakFrom = null;
    for (const r of recs) {
      const m = new Date(r.ts).getTime();
      if (r.type === 'in') { out.present = true; if (!out.firstIn) out.firstIn = r.ts; if (workFrom === null) workFrom = m; }
      if (r.type === 'bout' && workFrom !== null) { out.workMin += (m - workFrom) / 6e4; workFrom = null; breakFrom = m; }
      if (r.type === 'bin') { if (breakFrom !== null) out.breakMin += (m - breakFrom) / 6e4; breakFrom = null; workFrom = m; }
      if (r.type === 'out') { if (workFrom !== null) out.workMin += (m - workFrom) / 6e4; workFrom = null; out.lastOut = r.ts; }
    }
    const isToday = day === dateKey(new Date());
    if (isToday && workFrom !== null) out.workMin += (Date.now() - workFrom) / 6e4;
    if (isToday && breakFrom !== null) out.breakMin += (Date.now() - breakFrom) / 6e4;
    out.workMin = Math.round(out.workMin); out.breakMin = Math.round(out.breakMin);
    if (out.firstIn) { const l = minOfDay(out.firstIn) - toMin(settings.start); if (l > settings.grace) out.late = l; }
    if (out.lastOut && !(isToday && workFrom !== null)) {
      const end = toMin(settings.end), o = minOfDay(out.lastOut);
      if (o < end) out.early = end - o; else out.ot = o - end;
    }
    return out;
  },
  /* Map "empId|date" -> sorted records, built once per render */
  index(records) {
    const map = new Map();
    for (const r of records) { const k = r.empId + '|' + r.date; (map.get(k) || map.set(k, []).get(k)).push(r); }
    for (const v of map.values()) v.sort((a, b) => a.ts.localeCompare(b.ts));
    return map;
  }
};
const fmtH = m => m ? Math.floor(m / 60) + 'h ' + pad2(m % 60) + 'm' : '-';

/* ---------- View ---------- */
let todayTab = 'today';
views.today = function () {
  const box = $('#todayBody'); box.className = '';
  box.innerHTML = `<div class="seg"><button data-t="today">${t('tab.today')}</button><button data-t="history">${t('tab.history')}</button></div><div id="tBody"></div>`;
  box.querySelectorAll('.seg button').forEach(b => {
    b.classList.toggle('on', b.dataset.t === todayTab);
    b.onclick = () => { todayTab = b.dataset.t; views.today(); };
  });
  todayTab === 'today' ? renderToday() : renderHistory();
};

function renderToday() {
  const day = dateKey(new Date());
  const emps = DB.employees();
  const idx = Calc.index(DB.records().filter(r => r.date === day));
  const rows = emps.map(e => {
    const recs = idx.get(e.id + '|' + day) || [];
    return { e, recs, c: Calc.day(recs, day), st: Att.state(e.id, day).s };
  });
  const cnt = k => rows.filter(k).length;
  const sum = [
    ['present', cnt(r => r.st === 'in'), 'ok'], ['break', cnt(r => r.st === 'break'), 'warn'],
    ['out', cnt(r => r.st === 'out'), ''], ['absent', cnt(r => r.st === 'none'), 'bad'],
    ['leave', cnt(r => r.st === 'leave'), 'lv'], ['late', cnt(r => r.c.late > 0), 'warn']
  ];
  const order = { in: 0, break: 1, out: 2, leave: 3, none: 4 };
  rows.sort((a, b) => order[a.st] - order[b.st] || a.e.name.localeCompare(b.e.name));
  const stLabel = r => ({ in: t('sum.present'), break: t('sum.break'), out: t('sum.out'), none: t('sum.absent'),
                          leave: t('sum.leave') + (r.c.leave ? ' · ' + t('lv.' + r.c.leave) : '') })[r.st];
  $('#tBody').innerHTML = `
    <div class="muted ltr" style="margin:6px 0 10px">${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
    <div class="sum">${sum.map(([k, n, c]) => `<div class="sbox ${c}"><b>${n}</b><span>${t('sum.' + k)}</span></div>`).join('')}</div>
    ${rows.length ? rows.map(r => `
      <div class="emp" data-id="${r.e.id}">
        ${r.e.photo ? `<img class="avatar" src="${r.e.photo}" alt="">` : `<div class="avatar">${esc(r.e.name[0])}</div>`}
        <div class="info"><div class="name">${esc(r.e.name)} ${r.c.late ? `<span class="tag warn">${t('late', { m: r.c.late })}</span>` : ''}</div>
          <div class="meta">${t('col.in')} <span class="ltr">${r.c.firstIn ? hhmm(r.c.firstIn) : '--'}</span> · ${t('col.out')} <span class="ltr">${r.c.lastOut ? hhmm(r.c.lastOut) : '--'}</span> · ${t('col.work')} <span class="ltr">${fmtH(r.c.workMin)}</span></div></div>
        <span class="badge st-${r.st}">${stLabel(r)}</span>
      </div>`).join('') : `<div class="empty">${t('home.noStaff')}</div>`}`;
  $('#tBody').querySelectorAll('.emp').forEach(el => el.onclick = () => {
    const r = rows.find(x => x.e.id === el.dataset.id); timeline(r.e, day, r.recs);
  });
}

function timeline(emp, day, recs) {
  const c = Calc.day(recs, day);
  const m = modal(`<h3>${esc(emp.name)} — ${t('tl.title')}</h3><div class="muted ltr">${day}</div>
    <div class="tl">${recs.length ? recs.map(r => `<div class="tl-row"><span class="dot t-${r.type}"></span>
      <b>${r.type === 'leave' ? t('act.leave') + ' · ' + t('lv.' + r.leaveType) : t('act.' + r.type)}</b>
      <span class="ltr">${r.type === 'leave' ? '' : hhmmss(r.ts)}</span>${r.method === 'manual' ? ` <small class="muted">(${t('manual')})</small>` : ''}</div>`).join('') : `<div class="empty">${t('h.none')}</div>`}</div>
    <div class="kv" style="margin-top:10px"><b>${t('col.work')}</b><span class="ltr">${fmtH(c.workMin)}</span><b>${t('col.break')}</b><span class="ltr">${fmtH(c.breakMin)}</span></div>
    <div class="row2"><button class="btn" data-a="ok">${t('ok')}</button></div>`);
  m.el.querySelector('[data-a=ok]').onclick = m.close;
}

const hState = { q: '', from: '', to: '', type: '' };
function renderHistory() {
  const emps = DB.employees(), byId = Object.fromEntries(emps.map(e => [e.id, e]));
  if (!hState.from) { const d = new Date(); d.setDate(d.getDate() - 30); hState.from = dateKey(d); hState.to = dateKey(new Date()); }
  $('#tBody').innerHTML = `
    <input type="search" id="hQ" placeholder="${t('search')}" value="${esc(hState.q)}">
    <div class="row2" style="margin-top:8px">
      <div style="flex:1"><label>${t('h.from')}</label><input type="date" id="hFrom" value="${hState.from}"></div>
      <div style="flex:1"><label>${t('h.to')}</label><input type="date" id="hTo" value="${hState.to}"></div></div>
    <select id="hType" style="margin-top:8px"><option value="">${t('h.all')}</option>
      ${['in', 'out', 'bout', 'bin', 'leave'].map(k => `<option value="${k}" ${hState.type === k ? 'selected' : ''}>${t('act.' + k)}</option>`).join('')}</select>
    <div id="hList"></div>`;
  const draw = () => {
    const q = hState.q.toLowerCase();
    const list = DB.records().filter(r => {
      if (hState.from && r.date < hState.from) return false;
      if (hState.to && r.date > hState.to) return false;
      if (hState.type && r.type !== hState.type) return false;
      const e = byId[r.empId]; if (!e) return false;
      return !q || (e.name + ' ' + e.empId + ' ' + (e.dept || '')).toLowerCase().includes(q);
    }).sort((a, b) => b.date.localeCompare(a.date) || b.ts.localeCompare(a.ts));
    const shown = list.slice(0, 300);
    let lastDay = '', html = `<div class="muted" style="margin:10px 0">${t('h.count', { n: list.length })}${list.length > 300 ? ' · ' + t('h.more', { n: 300 }) : ''}</div>`;
    for (const r of shown) {
      if (r.date !== lastDay) { lastDay = r.date; html += `<div class="dayhead ltr">${new Date(r.date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}</div>`; }
      const e = byId[r.empId];
      html += `<div class="hrow"><span class="dot t-${r.type}"></span><span class="hn">${esc(e.name)} <small class="muted ltr">${esc(e.empId)}</small></span>
        <span>${r.type === 'leave' ? t('act.leave') + ' · ' + t('lv.' + r.leaveType) : t('act.' + r.type)}</span>
        <span class="ltr ht">${r.type === 'leave' ? '' : hhmmss(r.ts)}</span></div>`;
    }
    $('#hList').innerHTML = list.length ? html : `<div class="empty">${t('h.none')}</div>`;
  };
  $('#hQ').oninput = e => { hState.q = e.target.value; draw(); };
  $('#hFrom').onchange = e => { hState.from = e.target.value; draw(); };
  $('#hTo').onchange = e => { hState.to = e.target.value; draw(); };
  $('#hType').onchange = e => { hState.type = e.target.value; draw(); };
  draw();
}
