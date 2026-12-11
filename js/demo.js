/* Demo data: sample staff + ~2 months of realistic records, so reports are full */
'use strict';

Object.assign(I18N.en, { 'demo.load': 'Load demo data', 'demo.clear': 'Remove demo data', 'demo.done': 'Demo data loaded: {n} staff, {r} records', 'demo.cleared': 'Demo data removed', 'demo.tag': 'Demo' });
Object.assign(I18N.ur, { 'demo.load': 'ڈیمو ڈیٹا بھریں', 'demo.clear': 'ڈیمو ڈیٹا ہٹائیں', 'demo.done': 'ڈیمو ڈیٹا بھر گیا: {n} ملازم، {r} ریکارڈ', 'demo.cleared': 'ڈیمو ڈیٹا ہٹ گیا', 'demo.tag': 'ڈیمو' });
Object.assign(I18N.hi, { 'demo.load': 'डेमो डेटा भरें', 'demo.clear': 'डेमो डेटा हटाएँ', 'demo.done': 'डेमो डेटा भरा: {n} कर्मचारी, {r} रिकॉर्ड', 'demo.cleared': 'डेमो डेटा हटाया', 'demo.tag': 'डेमो' });
Object.assign(I18N.gu, { 'demo.load': 'ડેમો ડેટા ભરો', 'demo.clear': 'ડેમો ડેટા હટાવો', 'demo.done': 'ડેમો ડેટા ભરાયો: {n} કર્મચારી, {r} રેકોર્ડ', 'demo.cleared': 'ડેમો ડેટા હટાવ્યો', 'demo.tag': 'ડેમો' });

const DEMO_STAFF = [
  ['Ahmed Raza', 'DG-101', 'Delivery', '#0b5cad'], ['Fatima Shaikh', 'DG-102', 'Operations', '#8a4fd1'],
  ['Rahul Patel', 'DG-103', 'Delivery', '#1e9e4a'], ['Priya Desai', 'DG-104', 'Accounts', '#d64545'],
  ['Imran Qureshi', 'DG-105', 'Customer Support', '#e08a00'], ['Neha Sharma', 'DG-106', 'HR', '#0f8b8d'],
  ['Bilal Ansari', 'DG-107', 'Delivery', '#5b6bd6'], ['Kavita Joshi', 'DG-108', 'Operations', '#c2417a']
];

/* Small seeded random so the demo looks the same every time */
function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }

function avatar(name, color) {
  const c = document.createElement('canvas'); c.width = c.height = 120;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 120, 120); grad.addColorStop(0, color); grad.addColorStop(1, '#1d2733');
  g.fillStyle = grad; g.fillRect(0, 0, 120, 120);
  g.fillStyle = '#fff'; g.font = 'bold 46px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(name.split(' ').map(w => w[0]).join('').slice(0, 2), 60, 64);
  return c.toDataURL('image/jpeg', 0.8);
}

function loadDemo() {
  const R = rng(42);
  const now = new Date(), todayK = dateKey(now);
  const from = new Date(now.getFullYear(), now.getMonth() - 2, 1);        // start of month, 2 months back
  const off = settings.weekOff || [0];
  const startM = toMin(settings.start), endM = toMin(settings.end);
  const at = (day, min) => { const d = new Date(day + 'T00:00:00'); d.setMinutes(Math.round(min)); d.setSeconds(Math.floor(R() * 60)); return d; };

  /* personality per person: punctuality, overtime habit */
  const emps = DEMO_STAFF.map(([name, empId, dept, color], i) => ({
    id: 'demo' + (i + 1), name, empId, dept, phone: '+91 98' + String(76543210 + i * 1111).slice(0, 8),
    faces: [], photo: avatar(name, color), demo: true,
    consentAt: from.toISOString(), createdAt: from.toISOString(),
    _late: [0.05, 0.12, 0.25, 0.04, 0.35, 0.08, 0.18, 0.1][i], _ot: [0.3, 0.15, 0.4, 0.1, 0.05, 0.2, 0.5, 0.1][i]
  }));
  const recs = [];
  for (let d = new Date(from); dateKey(d) <= todayK; d.setDate(d.getDate() + 1)) {
    const day = dateKey(d);
    if (off.includes(d.getDay())) continue;
    const isToday = day === todayK;
    for (const e of emps) {
      const r = R();
      if (isToday && e.id === 'demo8') { recs.push({ id: uid(), empId: e.id, type: 'leave', date: day, ts: at(day, startM - 60).toISOString(), method: 'manual', leaveType: 'sick', note: '' }); continue; }
      if (isToday && e.id === 'demo5') continue;                        // not arrived yet today
      if (r < 0.03 && !isToday) { recs.push({ id: uid(), empId: e.id, type: 'leave', date: day, ts: at(day, startM - 60).toISOString(), method: 'manual', leaveType: ['sick', 'casual', 'annual'][Math.floor(R() * 3)], note: '' }); continue; }
      if (r < 0.05 && !isToday) continue;                               // absent
      const late = R() < e._late;
      const inM = late ? startM + settings.grace + 3 + R() * 35 : startM - 15 + R() * (settings.grace + 12);
      const bOut = 13 * 60 + R() * 20, bIn = bOut + 25 + R() * 25;
      let outM = R() < e._ot ? endM + 20 + R() * 90 : endM + R() * 15;
      if (R() < 0.06) outM = endM - 30 - R() * 60;                     // early leave
      const ev = [['in', inM], ['bout', bOut], ['bin', bIn], ['out', outM]];
      for (const [type, m] of ev) {
        const ts = at(day, m);
        if (ts > now) break;                                            // nothing in the future
        recs.push({ id: uid(), empId: e.id, type, date: day, ts: ts.toISOString(), method: 'face', dist: +(0.25 + R() * 0.15).toFixed(3) });
      }
    }
  }
  emps.forEach(e => { delete e._late; delete e._ot; });
  clearDemo(true);
  DB.saveEmployees(DB.employees().concat(emps));
  DB.saveRecords(DB.records().concat(recs));
  toast(t('demo.done', { n: emps.length, r: recs.length }), 'ok');
}

function clearDemo(silent) {
  DB.saveEmployees(DB.employees().filter(e => !e.demo));
  DB.saveRecords(DB.records().filter(r => !String(r.empId).startsWith('demo')));
  if (!silent) toast(t('demo.cleared'));
}

function demoButtons(box) {
  const has = DB.employees().some(e => e.demo);
  box.innerHTML = `<button class="btn ok block" id="dLoad">✨ ${t('demo.load')}</button>
    ${has ? `<button class="btn ghost block" id="dClear" style="margin-top:10px">${t('demo.clear')}</button>` : ''}`;
  $('#dLoad').onclick = async () => { if (await pinPrompt()) { loadDemo(); views.settings(); } };
  if (has) $('#dClear').onclick = async () => { if (await pinPrompt()) { clearDemo(); views.settings(); } };
}
