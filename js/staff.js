/* Staff: list, registration form with consent, face samples */
'use strict';

Object.assign(I18N.en, {
  'staff.new': '+ Register', 'staff.count': '{n} staff registered', 'staff.none': 'No staff yet. Tap "+ Register".',
  'f.name': 'Full name', 'f.empId': 'Employee ID', 'f.phone': 'Phone', 'f.dept': 'Department',
  'f.consent': 'I agree that my face data is saved on this device only, and used only for attendance.',
  'f.need': 'Please fill name and ID', 'f.dup': 'This ID already exists', 'f.needConsent': 'Consent is required',
  'f.next': 'Next: face samples',
  'cap.title': 'Face samples', 'cap.tip': 'Look at the camera. Turn your head slightly between samples.',
  'cap.noface': 'No face – come closer', 'cap.hold': 'Hold still…', 'cap.got': 'Sample {n} of {t} saved',
  'cap.same': 'This face is already registered as {name}', 'cap.done': 'Registered successfully',
  'emp.samples': '{n} samples', 'emp.since': 'Registered', 'emp.redo': 'Retake face samples',
  'emp.delAsk': 'Delete this employee and all their records?', 'emp.deleted': 'Deleted'
});

const SAMPLES = 5;

views.staff = function renderStaffList(q = '') {
  const box = $('#staffBody'); box.className = '';
  const all = DB.employees();
  const ql = q.toLowerCase();
  const list = all.filter(e => !ql || [e.name, e.empId, e.dept, e.phone].join(' ').toLowerCase().includes(ql));
  box.innerHTML = `
    <div class="bar"><input type="search" id="staffQ" placeholder="${t('search')}" value="${esc(q)}">
      <button class="btn" id="staffNew">${t('staff.new')}</button></div>
    <div class="muted">${t('staff.count', { n: all.length })}</div>
    <div id="staffList">${list.length ? list.map(e => `
      <div class="emp" data-id="${e.id}">
        ${e.photo ? `<img class="avatar" src="${e.photo}" alt="">` : `<div class="avatar">${esc(e.name[0] || '?')}</div>`}
        <div class="info"><div class="name">${esc(e.name)}</div>
          <div class="meta"><span class="ltr">${esc(e.empId)}</span> · ${esc(e.dept || '-')}</div></div>
        <span class="badge">${e.demo ? t('demo.tag') : t('emp.samples', { n: (e.faces || []).length })}</span>
      </div>`).join('') : `<div class="empty">${t('staff.none')}</div>`}</div>`;
  const qi = $('#staffQ');
  qi.oninput = () => { const pos = qi.selectionStart; views.staff(qi.value); const n = $('#staffQ'); n.focus(); n.setSelectionRange(pos, pos); };
  $('#staffNew').onclick = async () => { if (await pinPrompt()) registerForm(); };
  box.querySelectorAll('.emp').forEach(el => el.onclick = () => empDetail(el.dataset.id));
};

function registerForm() {
  const box = $('#staffBody');
  box.innerHTML = `
    <label>${t('f.name')} *</label><input id="rName" autocomplete="off">
    <label>${t('f.empId')} *</label><input id="rId" autocomplete="off">
    <label>${t('f.phone')}</label><input id="rPhone" type="tel" inputmode="tel">
    <label>${t('f.dept')}</label><input id="rDept" list="deptList">
    <datalist id="deptList">${[...new Set(DB.employees().map(e => e.dept).filter(Boolean))].map(d => `<option value="${esc(d)}">`).join('')}</datalist>
    <label class="check"><input type="checkbox" id="rConsent"><span>${t('f.consent')}</span></label>
    <div class="row2"><button class="btn ghost" id="rBack">${t('back')}</button><button class="btn" id="rNext">${t('f.next')}</button></div>`;
  $('#rBack').onclick = () => views.staff();
  $('#rNext').onclick = () => {
    const emp = {
      id: uid(), name: $('#rName').value.trim(), empId: $('#rId').value.trim(),
      phone: $('#rPhone').value.trim(), dept: $('#rDept').value.trim(), faces: [], photo: ''
    };
    if (!emp.name || !emp.empId) return toast(t('f.need'), 'bad');
    if (DB.employees().some(e => e.empId.toLowerCase() === emp.empId.toLowerCase())) return toast(t('f.dup'), 'bad');
    if (!$('#rConsent').checked) return toast(t('f.needConsent'), 'bad');
    emp.consentAt = new Date().toISOString(); emp.createdAt = emp.consentAt;
    captureFaces(emp, true);
  };
}

/* Take SAMPLES face descriptors automatically; first good frame also becomes the photo */
async function captureFaces(emp, isNew) {
  const box = $('#staffBody');
  box.innerHTML = `<h3 style="margin:0">${esc(emp.name)} — ${t('cap.title')}</h3>
    <p class="muted">${t('cap.tip')}</p><div id="capCam"></div>
    <div class="dots">${'<i></i>'.repeat(SAMPLES)}</div>
    <button class="btn ghost block" id="capCancel">${t('cancel')}</button>`;
  const cam = cameraBlock(); $('#capCam').appendChild(cam.el);
  let cancelled = false;
  $('#capCancel').onclick = () => { cancelled = true; Face.stopCamera(); views.staff(); };

  cam.status.textContent = t('eng.loading');
  try { await Face.load(); } catch { cam.status.textContent = t('eng.fail'); return; }
  try { await Face.startCamera(cam.video); } catch { cam.status.textContent = t('cam.fail'); return; }

  const others = DB.employees().filter(e => e.id !== emp.id);
  const faces = []; let photo = emp.photo; let last = 0;
  while (!cancelled && Face.stream && faces.length < SAMPLES) {
    const r = await Face.detect(cam.video);
    Face.draw(cam.canvas, cam.video, r);
    if (!r) { cam.status.textContent = t('cap.noface'); await sleep(150); continue; }
    if (r.score < 0.6 || Date.now() - last < 900) { cam.status.textContent = t('cap.hold'); await sleep(120); continue; }
    if (others.length) {
      const m = Face.match(r.descriptor, others);
      if (m.emp && m.dist < 0.42) { cam.status.textContent = t('cap.same', { name: m.emp.name }); await sleep(800); continue; }
    }
    faces.push(Array.from(r.descriptor, v => +v.toFixed(4)));
    if (!photo || faces.length === 1) photo = cropFace(cam.video, r.box);
    last = Date.now();
    box.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i < faces.length));
    cam.status.textContent = t('cap.got', { n: faces.length, t: SAMPLES });
    if (navigator.vibrate) navigator.vibrate(60);
  }
  Face.stopCamera();
  if (cancelled || faces.length < SAMPLES) return;

  emp.faces = faces; emp.photo = photo;
  const list = DB.employees();
  const i = list.findIndex(e => e.id === emp.id);
  if (i >= 0) list[i] = emp; else list.push(emp);
  try { DB.saveEmployees(list); } catch { toast(t('storage.full'), 'bad'); return; }
  toast(t('cap.done'), 'ok');
  isNew ? views.staff() : empDetail(emp.id);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

/* Small square JPEG of the face (keeps storage small) */
function cropFace(video, b) {
  const pad = b.width * 0.35, size = 160;
  const sx = Math.max(0, b.x - pad), sy = Math.max(0, b.y - pad * 1.2);
  const sw = Math.min(video.videoWidth - sx, b.width + pad * 2), sh = Math.min(video.videoHeight - sy, b.height + pad * 2.2);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.translate(size, 0); ctx.scale(-1, 1);               // mirror like the preview
  const s = Math.min(sw, sh);
  ctx.drawImage(video, sx + (sw - s) / 2, sy + (sh - s) / 2, s, s, 0, 0, size, size);
  return c.toDataURL('image/jpeg', 0.75);
}

function empDetail(id) {
  const e = DB.employees().find(x => x.id === id); if (!e) return views.staff();
  const box = $('#staffBody');
  box.innerHTML = `
    ${e.photo ? `<img class="big-photo" src="${e.photo}" alt="">` : ''}
    <h3 style="text-align:center;margin:0 0 12px">${esc(e.name)}</h3>
    <div class="kv">
      <b>${t('f.empId')}</b><span class="ltr">${esc(e.empId)}</span>
      <b>${t('f.phone')}</b><span class="ltr">${esc(e.phone || '-')}</span>
      <b>${t('f.dept')}</b><span>${esc(e.dept || '-')}</span>
      <b>${t('emp.since')}</b><span class="ltr">${new Date(e.createdAt).toLocaleString('en-GB')}</span>
      <b>${t('cap.title')}</b><span>${t('emp.samples', { n: (e.faces || []).length })}</span>
    </div>
    <div class="row2"><button class="btn ghost" id="eBack">${t('back')}</button><button class="btn" id="eRedo">${t('emp.redo')}</button></div>
    <button class="btn bad block" id="eDel" style="margin-top:10px">${t('delete')}</button>`;
  $('#eBack').onclick = () => views.staff();
  $('#eRedo').onclick = async () => { if (await pinPrompt()) captureFaces(e, false); };
  $('#eDel').onclick = async () => {
    if (!(await pinPrompt()) || !confirm(t('emp.delAsk'))) return;
    DB.saveEmployees(DB.employees().filter(x => x.id !== id));
    DB.saveRecords(DB.records().filter(r => r.empId !== id));
    toast(t('emp.deleted')); views.staff();
  };
}
