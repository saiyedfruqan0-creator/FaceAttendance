/* Monthly / yearly reports + CSV and Excel export */
'use strict';

Object.assign(I18N.en, {
  'r.month': 'Monthly', 'r.year': 'Yearly', 'r.period': 'Period',
  'r.emp': 'Employee', 'r.days': 'Present', 'r.absent': 'Absent', 'r.hours': 'Total hours', 'r.avg': 'Avg/day',
  'r.late': 'Late', 'r.lateMin': 'Late min', 'r.early': 'Early leave', 'r.ot': 'Overtime', 'r.leaves': 'Leaves',
  'r.total': 'Total', 'r.csv': 'CSV', 'r.xls': 'Excel', 'r.share': 'Share',
  'r.date': 'Date', 'r.status': 'Status', 'r.workDays': '{n} working days', 'r.none': 'No staff to report',
  'r.detail': 'Daily detail', 'r.offday': 'Off day', 'r.saved': 'File saved: {f}'
});

const rState = { mode: 'month', month: dateKey(new Date()).slice(0, 7), year: new Date().getFullYear() };

/* ---------- Build report data ---------- */
function buildReport() {
  let from, to;
  if (rState.mode === 'month') {
    const [y, m] = rState.month.split('-').map(Number);
    from = new Date(y, m - 1, 1); to = new Date(y, m, 0);
  } else { from = new Date(rState.year, 0, 1); to = new Date(rState.year, 11, 31); }
  const today = dateKey(new Date());
  const fromK = dateKey(from), toK = dateKey(to);
  const recs = DB.records().filter(r => r.date >= fromK && r.date <= toK);
  const idx = Calc.index(recs);
  const off = settings.weekOff || [0];
  const days = [];
  for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) days.push({ k: dateKey(d), off: off.includes(d.getDay()) });
  const workDays = days.filter(d => !d.off && d.k <= today).length;

  const rows = DB.employees().map(e => {
    const startK = e.createdAt ? dateKey(new Date(e.createdAt)) : fromK;
    const s = { e, present: 0, absent: 0, work: 0, late: 0, lateMin: 0, early: 0, ot: 0, leaves: 0, leaveTypes: {}, daily: [] };
    for (const d of days) {
      if (d.k > today) break;
      const dr = idx.get(e.id + '|' + d.k) || [];
      const c = Calc.day(dr, d.k);
      let status;
      if (c.leave) { s.leaves++; s.leaveTypes[c.leave] = (s.leaveTypes[c.leave] || 0) + 1; status = t('act.leave') + ' · ' + t('lv.' + c.leave); }
      else if (c.present) {
        s.present++; s.work += c.workMin; s.ot += c.ot;
        if (c.late) { s.late++; s.lateMin += c.late; }
        if (c.early) s.early++;
        status = t('sum.present');
      } else if (d.off) status = t('r.offday');
      else if (d.k >= startK && d.k < today) { s.absent++; status = t('sum.absent'); }
      else status = '-';
      if (dr.length || !d.off) s.daily.push({ day: d.k, status, c });
    }
    return s;
  });
  const label = rState.mode === 'month'
    ? from.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : String(rState.year);
  return { rows, workDays, label, fromK, toK };
}

/* ---------- View ---------- */
views.reports = async function () {
  const box = $('#reportsBody'); box.className = '';
  if (!(await pinPrompt())) { box.innerHTML = `<div class="empty">🔒 ${t('pin.title')}</div><button class="btn block" id="rUnlock">${t('ok')}</button>`; $('#rUnlock').onclick = views.reports; return; }
  const years = []; for (let y = new Date().getFullYear(); y >= new Date().getFullYear() - 4; y--) years.push(y);
  box.innerHTML = `
    <div class="seg"><button data-m="month">${t('r.month')}</button><button data-m="year">${t('r.year')}</button></div>
    ${rState.mode === 'month' ? `<input type="month" id="rMonth" value="${rState.month}">`
      : `<select id="rYear">${years.map(y => `<option ${y == rState.year ? 'selected' : ''}>${y}</option>`).join('')}</select>`}
    <div id="rOut"></div>`;
  box.querySelectorAll('.seg button').forEach(b => {
    b.classList.toggle('on', b.dataset.m === rState.mode);
    b.onclick = () => { rState.mode = b.dataset.m; views.reports(); };
  });
  if ($('#rMonth')) $('#rMonth').onchange = e => { if (e.target.value) { rState.month = e.target.value; drawReport(); } };
  if ($('#rYear')) $('#rYear').onchange = e => { rState.year = +e.target.value; drawReport(); };
  drawReport();
};

function drawReport() {
  const R = buildReport();
  if (!R.rows.length) { $('#rOut').innerHTML = `<div class="empty">${t('r.none')}</div>`; return; }
  const T = R.rows.reduce((a, s) => { for (const k of ['present', 'absent', 'work', 'late', 'lateMin', 'early', 'ot', 'leaves']) a[k] += s[k]; return a; },
    { present: 0, absent: 0, work: 0, late: 0, lateMin: 0, early: 0, ot: 0, leaves: 0 });
  $('#rOut').innerHTML = `
    <div class="muted" style="margin:10px 0"><b>${R.label}</b> · ${t('r.workDays', { n: R.workDays })}</div>
    <div class="sum">
      <div class="sbox"><b class="ltr">${Math.round(T.work / 60)}</b><span>${t('r.hours')}</span></div>
      <div class="sbox warn"><b>${T.late}</b><span>${t('r.late')}</span></div>
      <div class="sbox bad"><b>${T.early}</b><span>${t('r.early')}</span></div>
      <div class="sbox ok"><b class="ltr">${Math.round(T.ot / 60)}h</b><span>${t('r.ot')}</span></div>
      <div class="sbox lv"><b>${T.leaves}</b><span>${t('r.leaves')}</span></div>
      <div class="sbox bad"><b>${T.absent}</b><span>${t('r.absent')}</span></div>
    </div>
    <div class="row2" style="margin:0 0 12px">
      <button class="btn ok" id="xXls">⬇ ${t('r.xls')}</button><button class="btn ghost" id="xCsv">⬇ ${t('r.csv')}</button>
      ${navigator.canShare ? `<button class="btn ghost" id="xShare">↗ ${t('r.share')}</button>` : ''}</div>
    <div class="tscroll"><table class="rt">
      <thead><tr><th>${t('r.emp')}</th><th>${t('r.days')}</th><th>${t('r.absent')}</th><th>${t('r.hours')}</th><th>${t('r.late')}</th><th>${t('r.early')}</th><th>${t('r.ot')}</th><th>${t('r.leaves')}</th></tr></thead>
      <tbody>${R.rows.map((s, i) => `<tr data-i="${i}"><td class="nm">${esc(s.e.name)}<small>${esc(s.e.empId)}</small></td>
        <td>${s.present}</td><td>${s.absent}</td><td class="ltr">${fmtH(s.work)}</td><td>${s.late}</td><td>${s.early}</td><td class="ltr">${fmtH(s.ot)}</td><td>${s.leaves}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td>${t('r.total')}</td><td>${T.present}</td><td>${T.absent}</td><td class="ltr">${fmtH(T.work)}</td><td>${T.late}</td><td>${T.early}</td><td class="ltr">${fmtH(T.ot)}</td><td>${T.leaves}</td></tr></tfoot>
    </table></div>`;
  $('#rOut').querySelectorAll('tbody tr').forEach(tr => tr.onclick = () => empReport(R, R.rows[tr.dataset.i]));
  $('#xCsv').onclick = () => exportFile(R, 'csv');
  $('#xXls').onclick = () => exportFile(R, 'xls');
  if ($('#xShare')) $('#xShare').onclick = () => exportFile(R, 'xls', true);
}

function empReport(R, s) {
  const m = modal(`<h3>${esc(s.e.name)} — ${t('r.detail')}</h3><div class="muted">${R.label}</div>
    <div class="kv" style="margin:10px 0">
      <b>${t('r.days')}</b><span>${s.present}</span><b>${t('r.hours')}</b><span class="ltr">${fmtH(s.work)}</span>
      <b>${t('r.avg')}</b><span class="ltr">${fmtH(s.present ? Math.round(s.work / s.present) : 0)}</span>
      <b>${t('r.late')}</b><span>${s.late} (${s.lateMin} min)</span><b>${t('r.ot')}</b><span class="ltr">${fmtH(s.ot)}</span>
      <b>${t('r.leaves')}</b><span>${s.leaves} ${Object.entries(s.leaveTypes).map(([k, v]) => `· ${t('lv.' + k)} ${v}`).join(' ')}</span></div>
    <div class="tscroll" style="max-height:45vh"><table class="rt small"><thead><tr><th>${t('r.date')}</th><th>${t('col.in')}</th><th>${t('col.out')}</th><th>${t('col.work')}</th><th>${t('r.status')}</th></tr></thead>
    <tbody>${s.daily.slice().reverse().map(d => `<tr><td class="ltr">${d.day.slice(5)}</td><td class="ltr">${d.c.firstIn ? hhmm(d.c.firstIn) : ''}</td>
      <td class="ltr">${d.c.lastOut ? hhmm(d.c.lastOut) : ''}</td><td class="ltr">${d.c.workMin ? fmtH(d.c.workMin) : ''}</td>
      <td>${d.status}${d.c.late ? ` <span class="tag warn">+${d.c.late}m</span>` : ''}</td></tr>`).join('')}</tbody></table></div>
    <div class="row2"><button class="btn" data-a="ok">${t('ok')}</button></div>`);
  m.el.querySelector('[data-a=ok]').onclick = m.close;
}

/* ---------- Export ---------- */
function reportTables(R) {
  const head = ['Employee', 'Employee ID', 'Department', 'Present days', 'Absent days', 'Total hours', 'Avg hours/day',
    'Late count', 'Late minutes', 'Early leave count', 'Overtime hours', 'Leaves', 'Sick', 'Casual', 'Annual', 'Unpaid'];
  const h2 = m => +(m / 60).toFixed(2);
  const summary = R.rows.map(s => [s.e.name, s.e.empId, s.e.dept || '', s.present, s.absent, h2(s.work),
    s.present ? h2(s.work / s.present) : 0, s.late, s.lateMin, s.early, h2(s.ot), s.leaves,
    s.leaveTypes.sick || 0, s.leaveTypes.casual || 0, s.leaveTypes.annual || 0, s.leaveTypes.unpaid || 0]);
  const dHead = ['Date', 'Employee', 'Employee ID', 'Status', 'First in', 'Last out', 'Worked hours', 'Break min', 'Late min', 'Early min', 'Overtime min'];
  const daily = [];
  for (const s of R.rows) for (const d of s.daily) daily.push([d.day, s.e.name, s.e.empId, d.status,
    d.c.firstIn ? hhmmss(d.c.firstIn) : '', d.c.lastOut ? hhmmss(d.c.lastOut) : '', h2(d.c.workMin), d.c.breakMin, d.c.late, d.c.early, d.c.ot]);
  daily.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
  return { head, summary, dHead, daily };
}

async function exportFile(R, kind, share) {
  const { head, summary, dHead, daily } = reportTables(R);
  const base = `attendance_${R.fromK}_to_${R.toK}`;
  let blob, name;
  if (kind === 'csv') {
    const q = v => typeof v === 'number' ? v : '"' + String(v).replace(/"/g, '""') + '"';
    const lines = [[settings.office + ' - ' + R.label], [], head, ...summary, [], ['Daily detail'], dHead, ...daily];
    blob = new Blob(['﻿' + lines.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    name = base + '.csv';
  } else {
    const x = v => String(v).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const cell = (v, st) => `<Cell${st ? ` ss:StyleID="${st}"` : ''}><Data ss:Type="${typeof v === 'number' ? 'Number' : 'String'}">${x(v)}</Data></Cell>`;
    const sheet = (nm, title, hd, rows) => `<Worksheet ss:Name="${nm}"><Table>
      <Row>${cell(title, 't')}</Row><Row/>
      <Row>${hd.map(h => cell(h, 'h')).join('')}</Row>
      ${rows.map(r => `<Row>${r.map(v => cell(v)).join('')}</Row>`).join('')}</Table>
      <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel"><FreezePanes/><SplitHorizontal>3</SplitHorizontal><TopRowBottomPane>3</TopRowBottomPane><ActivePane>2</ActivePane></WorksheetOptions></Worksheet>`;
    const xml = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Styles><Style ss:ID="h"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#0B5CAD" ss:Pattern="Solid"/></Style>
<Style ss:ID="t"><Font ss:Bold="1" ss:Size="14"/></Style></Styles>
${sheet('Summary', settings.office + ' - ' + R.label, head, summary)}
${sheet('Daily', 'Daily detail - ' + R.label, dHead, daily)}
</Workbook>`;
    blob = new Blob([xml], { type: 'application/vnd.ms-excel' });
    name = base + '.xls';
  }
  if (share) {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast(t('r.saved', { f: name }), 'ok');
}
