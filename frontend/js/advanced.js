/* ============================================================================
   SISTec Hostel Portal
   advanced.js — Digital ID Card (QR), Visitors, Event Calendar,
                 Reports & Export Center (PDF/Excel/CSV), Admin Audit Logs
   ============================================================================ */

(function (window) {
  'use strict';

  /* --------------------------------------------------------------------------
     1. DIGITAL STUDENT ID CARD WITH QR CODE
     -------------------------------------------------------------------------- */
  function initIdCardPage() {
    const user = HMS.initAppShell({
      pageKey: 'idcard',
      title: 'Digital Student ID Card',
      breadcrumb: 'Campus / Digital ID Card',
      allowedRoles: ['admin', 'warden', 'student']
    });
    if (!user) return;

    const isStudent = user.role === 'student';
    const db = HMSStore.getDB();
    const content = document.getElementById('hmsPageContent');
    const urlStuId = new URLSearchParams(window.location.search).get('id');

    let selectedId = isStudent
      ? (user.linkedId || user.id)
      : (urlStuId && db.students.some(s => s.id === urlStuId) ? urlStuId : (db.students[0] && db.students[0].id));

    content.innerHTML = `
      <div class="hms-page-header no-print">
        <div>
          <h2 class="hms-page-title">${isStudent ? 'My Digital Hostel ID Card' : 'Student Digital ID Cards'}</h2>
          <p class="hms-page-desc">Official QR-verified digital identity pass for campus entry, mess dining, and gate verification.</p>
        </div>
        <div class="d-flex gap-2 flex-wrap">
          ${!isStudent ? `<select class="form-select form-select-sm" style="width:auto;" id="idCardSelect"></select>` : ''}
          <button class="btn btn-primary btn-sm" onclick="window.print()"><i class="bi bi-printer"></i> Print / Save PDF</button>
        </div>
      </div>

      <div class="row g-4 align-items-start justify-content-center">
        <div class="col-lg-6">
          <div id="idCardMount" class="print-only-area"></div>
        </div>
        <div class="col-lg-5 no-print">
          <div class="hms-card">
            <div class="hms-card-header"><h3 class="hms-card-title"><i class="bi bi-shield-check text-success"></i> Verification Details</h3></div>
            <div class="hms-card-body small" id="idCardMeta"></div>
          </div>
        </div>
      </div>
    `;

    function renderCard(stuId) {
      const data = HMSStore.getDB();
      const s = data.students.find(x => x.id === stuId) || data.students[0];
      if (!s) {
        document.getElementById('idCardMount').innerHTML = `<div class="hms-card"><div class="hms-empty"><p class="mb-0">No student profile found.</p></div></div>`;
        return;
      }
      const qrPayload = `SISTEC-HMS|${s.id}|${s.name}|ROOM:${s.roomNumber || 'NA'}|${s.bloodGroup}`;

      document.getElementById('idCardMount').innerHTML = `
        <div class="id-card-frame">
          <div class="id-card-banner">
            <div class="d-flex align-items-center gap-2 position-relative" style="z-index:1;">
              <div class="hms-logo-icon" style="width:40px;height:40px;"><i class="bi bi-buildings-fill"></i></div>
              <div>
                <div class="fw-bold fs-6 lh-1">${HMS.escapeHtml(data.meta.institution)}</div>
                <div class="text-white-50" style="font-size:10.5px; letter-spacing:0.1em; text-transform:uppercase;">Residential Hostel ID Pass • ${HMS.escapeHtml(data.meta.academicYear)}</div>
              </div>
            </div>
          </div>
          <div class="id-card-body">
            <div class="d-flex align-items-center gap-3 mb-4">
              ${s.photo
                ? `<img src="${s.photo}" class="hms-avatar hms-avatar-xl border border-2 border-primary" alt="${HMS.escapeHtml(s.name)}">`
                : `<div class="hms-avatar hms-avatar-xl">${HMS.escapeHtml(HMS.getInitials(s.name))}</div>`}
              <div class="min-w-0">
                <h4 class="fw-bold mb-1 text-truncate">${HMS.escapeHtml(s.name)}</h4>
                <div class="small fw-semibold text-primary tabular-nums">${HMS.escapeHtml(s.id)}</div>
                <div class="small text-muted">${HMS.escapeHtml(s.course)} — ${HMS.escapeHtml(s.branch)}</div>
              </div>
            </div>

            <div class="row g-2 small mb-4">
              <div class="col-6"><div class="text-muted">Room / Block</div><div class="fw-bold text-body">${HMS.escapeHtml(s.roomNumber || 'Unassigned')} ${s.block ? `(${HMS.escapeHtml(s.block)})` : ''}</div></div>
              <div class="col-6"><div class="text-muted">Year / Semester</div><div class="fw-bold text-body">${HMS.escapeHtml(s.year)} • ${HMS.escapeHtml(s.semester)}</div></div>
              <div class="col-6"><div class="text-muted">Blood Group</div><div class="fw-bold text-danger">${HMS.escapeHtml(s.bloodGroup)}</div></div>
              <div class="col-6"><div class="text-muted">Emergency</div><div class="fw-bold text-body tabular-nums">${HMS.escapeHtml(s.emergencyContact)}</div></div>
              <div class="col-12"><div class="text-muted">ID Proof Ref.</div><div class="fw-semibold text-body">${HMS.escapeHtml(s.idProof)}</div></div>
            </div>

            <div class="d-flex align-items-center justify-content-between gap-3 pt-3 border-top" style="border-color:var(--border-color)!important;">
              <div>
                <div class="small fw-bold mb-1">Scan to Verify Pass</div>
                <div class="text-muted" style="font-size:11.5px;">Valid for gate security & mess attendance across SISTec Campus.</div>
                <div class="mt-2">${HMS.statusBadge(s.status)}</div>
              </div>
              <div class="id-qr-box" id="studentQrMount"></div>
            </div>
          </div>
          <div class="id-card-strip">
            <span>SISTec Hostel</span>
            <span>Valid Thru: June 2027</span>
          </div>
        </div>
      `;

      HMS.renderQRCode(document.getElementById('studentQrMount'), qrPayload, 108);

      document.getElementById('idCardMeta').innerHTML = `
        <div class="mb-2 d-flex justify-content-between"><span class="text-muted">Encoded Token</span><code class="small">${HMS.escapeHtml(s.id)}</code></div>
        <div class="mb-2 d-flex justify-content-between"><span class="text-muted">Issued On</span><span class="fw-semibold">${HMS.formatDate(s.admissionDate)}</span></div>
        <div class="mb-2 d-flex justify-content-between"><span class="text-muted">Email</span><span class="fw-semibold">${HMS.escapeHtml(s.email)}</span></div>
        <div class="mb-2 d-flex justify-content-between"><span class="text-muted">Mobile</span><span class="fw-semibold">${HMS.escapeHtml(s.phone)}</span></div>
        <div class="mb-3 d-flex justify-content-between"><span class="text-muted">Parent / Guardian</span><span class="fw-semibold">${HMS.escapeHtml(s.fatherName)}</span></div>
        <div class="alert alert-info py-2 px-3 small mb-0 border-0" style="background:var(--hms-info-soft); color:var(--hms-info);">
          <i class="bi bi-qr-code-scan me-1"></i> This QR code is generated offline and uniquely tied to <strong>${HMS.escapeHtml(s.name)}</strong>’s hostel record.
        </div>
      `;
    }

    if (!isStudent) {
      const sel = document.getElementById('idCardSelect');
      sel.innerHTML = db.students.map(s => `<option value="${s.id}" ${s.id === selectedId ? 'selected' : ''}>${HMS.escapeHtml(s.name)} (${s.id})</option>`).join('');
      sel.addEventListener('change', () => { selectedId = sel.value; renderCard(selectedId); });
    }

    renderCard(selectedId);
  }

  /* --------------------------------------------------------------------------
     2. VISITOR MANAGEMENT SYSTEM (Check-In / Check-Out)
     -------------------------------------------------------------------------- */
  function initVisitorsPage() {
    const user = HMS.initAppShell({
      pageKey: 'visitors',
      title: 'Visitor Management',
      breadcrumb: 'Security / Visitors Log',
      allowedRoles: ['admin', 'warden', 'staff']
    });
    if (!user) return;

    const canManage = HMSAuth.hasPermission('manage_visitors');
    const content = document.getElementById('hmsPageContent');

    content.innerHTML = `
      <div class="hms-page-header">
        <div>
          <h2 class="hms-page-title">Visitor Check-In & Check-Out</h2>
          <p class="hms-page-desc">Track parents, guests, and delivery visitors entering the hostel premises.</p>
        </div>
        <div class="d-flex gap-2 flex-wrap">
          <button class="btn btn-outline-secondary btn-sm" id="expVisitorsExcel"><i class="bi bi-file-earmark-excel"></i> Excel</button>
          <button class="btn btn-outline-secondary btn-sm" id="expVisitorsCsv"><i class="bi bi-download"></i> CSV</button>
          ${canManage ? `<button class="btn btn-primary btn-sm" id="addVisitorBtn"><i class="bi bi-person-plus-fill"></i> Check-In Visitor</button>` : ''}
        </div>
      </div>

      <div class="row g-3 mb-4" id="visSummaryRow"></div>

      <div class="hms-card">
        <div class="hms-card-header">
          <div class="hms-toolbar w-100">
            <div class="hms-search-box"><i class="bi bi-search"></i><input type="text" class="form-control" id="visSearch" placeholder="Search visitor, phone, student, or ID proof..."></div>
            <select class="form-select form-select-sm" style="width:auto;" id="visStatusFilter">
              <option value="">All Status</option>
              <option value="Checked In">Checked In</option>
              <option value="Checked Out">Checked Out</option>
            </select>
          </div>
        </div>
        <div class="hms-table-wrap">
          <table class="hms-table">
            <thead><tr><th>Visitor</th><th>Visiting Student</th><th>Purpose</th><th>Check-In</th><th>Check-Out</th><th>Status</th><th class="text-end">Action</th></tr></thead>
            <tbody id="visTableBody"></tbody>
          </table>
        </div>
      </div>

      <!-- Check-In Modal -->
      <div class="modal fade" id="visitorModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header"><h5 class="modal-title fw-bold">Visitor Check-In</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="visitorForm">
              <div class="modal-body">
                <div class="row g-3">
                  <div class="col-md-6"><label class="form-label">Visitor Name *</label><input type="text" class="form-control" id="visName" required></div>
                  <div class="col-md-6"><label class="form-label">Relation *</label><select class="form-select" id="visRel"><option>Father</option><option>Mother</option><option>Guardian</option><option>Sibling</option><option>Friend</option><option>Courier / Vendor</option></select></div>
                  <div class="col-md-6"><label class="form-label">Phone Number *</label><input type="tel" class="form-control" id="visPhone" required></div>
                  <div class="col-md-6"><label class="form-label">ID Proof *</label><input type="text" class="form-control" id="visIdProof" required placeholder="Aadhaar / DL / Company ID"></div>
                  <div class="col-12"><label class="form-label">Student Visited *</label><select class="form-select" id="visStudent" required></select></div>
                  <div class="col-12"><label class="form-label">Purpose of Visit *</label><input type="text" class="form-control" id="visPurpose" required></div>
                </div>
              </div>
              <div class="modal-footer"><button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary">Record Check-In</button></div>
            </form>
          </div>
        </div>
      </div>
    `;

    const visModal = new bootstrap.Modal(document.getElementById('visitorModal'));

    function render() {
      const db = HMSStore.getDB();
      const q = document.getElementById('visSearch').value.trim().toLowerCase();
      const stF = document.getElementById('visStatusFilter').value;
      const checkedIn = db.visitors.filter(v => v.status === 'Checked In').length;
      const checkedOut = db.visitors.filter(v => v.status === 'Checked Out').length;

      document.getElementById('visSummaryRow').innerHTML = `
        <div class="col-6 col-md-4"><div class="hms-kpi-card"><div class="hms-kpi-label">Total Visitor Entries</div><div class="hms-kpi-value">${db.visitors.length}</div></div></div>
        <div class="col-6 col-md-4"><div class="hms-kpi-card"><div class="hms-kpi-label">Currently Inside</div><div class="hms-kpi-value text-warning">${checkedIn}</div></div></div>
        <div class="col-12 col-md-4"><div class="hms-kpi-card"><div class="hms-kpi-label">Checked Out</div><div class="hms-kpi-value text-success">${checkedOut}</div></div></div>
      `;

      const filtered = db.visitors.filter(v => {
        const stu = db.students.find(s => s.id === v.studentId) || { name: v.studentId };
        const mq = !q || [v.name, v.phone, v.purpose, v.idProof, stu.name].some(x => (x || '').toLowerCase().includes(q));
        return mq && (!stF || v.status === stF);
      });

      const tbody = document.getElementById('visTableBody');
      tbody.innerHTML = filtered.map(v => {
        const stu = db.students.find(s => s.id === v.studentId) || { name: v.studentId, roomNumber: '—' };
        return `
          <tr>
            <td><div class="fw-semibold">${HMS.escapeHtml(v.name)}</div><div class="small text-muted">${HMS.escapeHtml(v.relation)} • ${HMS.escapeHtml(v.phone)}</div><div class="small text-muted">ID: ${HMS.escapeHtml(v.idProof)}</div></td>
            <td><div class="fw-medium">${HMS.escapeHtml(stu.name)}</div><div class="small text-muted">Room ${HMS.escapeHtml(stu.roomNumber)}</div></td>
            <td class="small">${HMS.escapeHtml(v.purpose)}</td>
            <td class="small">${HMS.formatDateTime(v.checkIn)}</td>
            <td class="small">${v.checkOut ? HMS.formatDateTime(v.checkOut) : '<span class="text-muted">Still inside</span>'}</td>
            <td>${HMS.statusBadge(v.status === 'Checked In' ? 'Pending' : 'Resolved').replace('Pending', 'Checked In').replace('Resolved', 'Checked Out')}</td>
            <td class="text-end text-nowrap">
              ${v.status === 'Checked In' && canManage
                ? `<button class="btn btn-soft-success btn-sm" data-checkout="${v.id}"><i class="bi bi-box-arrow-right"></i> Check Out</button>`
                : `<span class="small text-muted">Completed</span>`}
            </td>
          </tr>
        `;
      }).join('') || '<tr><td colspan="7" class="text-center text-muted py-4">No visitor records found.</td></tr>';

      tbody.querySelectorAll('[data-checkout]').forEach(b => b.addEventListener('click', () => {
        const data = HMSStore.getDB();
        const v = data.visitors.find(x => x.id === b.dataset.checkout);
        if (!v) return;
        v.checkOut = new Date().toISOString().slice(0, 16);
        v.status = 'Checked Out';
        HMSStore.saveDB(data);
        HMSStore.logActivity('bi-person-check', 'green', `Visitor ${v.name} checked out`, 'Visitors', 'Success');
        HMS.showToast(`${v.name} checked out.`, 'success');
        render();
      }));
    }

    if (canManage) {
      document.getElementById('addVisitorBtn').addEventListener('click', () => {
        const db = HMSStore.getDB();
        document.getElementById('visitorForm').reset();
        document.getElementById('visStudent').innerHTML = db.students.map(s => `<option value="${s.id}">${HMS.escapeHtml(s.name)} (Room ${HMS.escapeHtml(s.roomNumber || '—')})</option>`).join('');
        visModal.show();
      });

      document.getElementById('visitorForm').addEventListener('submit', e => {
        e.preventDefault();
        const db = HMSStore.getDB();
        const rec = {
          id: 'VIS-2026-' + Math.floor(10 + Math.random() * 89),
          name: document.getElementById('visName').value.trim(),
          relation: document.getElementById('visRel').value,
          phone: document.getElementById('visPhone').value.trim(),
          idProof: document.getElementById('visIdProof').value.trim(),
          studentId: document.getElementById('visStudent').value,
          purpose: document.getElementById('visPurpose').value.trim(),
          checkIn: new Date().toISOString().slice(0, 16),
          checkOut: '',
          status: 'Checked In'
        };
        db.visitors.unshift(rec);
        HMSStore.saveDB(db);
        HMSStore.logActivity('bi-person-vcard', 'amber', `Visitor ${rec.name} checked in`, 'Visitors', 'Info');
        visModal.hide();
        HMS.showToast(`${rec.name} checked in successfully.`, 'success');
        render();
      });
    }

    const exportData = () => {
      const db = HMSStore.getDB();
      return [
        ['ID', 'Name', 'Relation', 'Phone', 'ID Proof', 'Student ID', 'Purpose', 'Check-In', 'Check-Out', 'Status'],
        db.visitors.map(v => [v.id, v.name, v.relation, v.phone, v.idProof, v.studentId, v.purpose, v.checkIn, v.checkOut || '-', v.status])
      ];
    };
    document.getElementById('expVisitorsCsv').addEventListener('click', () => {
      const [h, r] = exportData(); HMS.exportCSV('sistec-visitors.csv', h, r);
    });
    document.getElementById('expVisitorsExcel').addEventListener('click', () => {
      const [h, r] = exportData(); HMS.exportExcel('sistec-visitors.xls', 'Visitor Check-In/Out Log', h, r);
    });

    document.getElementById('visSearch').addEventListener('input', render);
    document.getElementById('visStatusFilter').addEventListener('change', render);
    render();
  }

  /* --------------------------------------------------------------------------
     3. HOSTEL EVENT CALENDAR & HOLIDAY MANAGEMENT
     -------------------------------------------------------------------------- */
  function initCalendarPage() {
    const user = HMS.initAppShell({
      pageKey: 'calendar',
      title: 'Event & Holiday Calendar',
      breadcrumb: 'Campus / Calendar',
      allowedRoles: ['admin', 'warden', 'student', 'staff']
    });
    if (!user) return;

    const canManage = HMSAuth.hasPermission('manage_calendar');
    const now = new Date();
    let viewYear = now.getFullYear();
    let viewMonth = now.getMonth();
    const content = document.getElementById('hmsPageContent');

    content.innerHTML = `
      <div class="hms-page-header">
        <div>
          <h2 class="hms-page-title">Hostel Event Calendar & Holidays</h2>
          <p class="hms-page-desc">View cultural events, inspections, mess committee meetings, and official holidays.</p>
        </div>
        ${canManage ? `<button class="btn btn-primary btn-sm" id="addEventBtn"><i class="bi bi-calendar-plus"></i> Add Event / Holiday</button>` : ''}
      </div>

      <div class="row g-3">
        <div class="col-lg-8">
          <div class="hms-card">
            <div class="hms-card-header">
              <div class="d-flex align-items-center gap-2">
                <button class="btn-icon btn-icon-sm" id="prevMonthBtn"><i class="bi bi-chevron-left"></i></button>
                <h3 class="hms-card-title mb-0" id="calMonthTitle" style="min-width:160px; justify-content:center;"></h3>
                <button class="btn-icon btn-icon-sm" id="nextMonthBtn"><i class="bi bi-chevron-right"></i></button>
              </div>
              <button class="btn btn-soft-primary btn-sm" id="todayCalBtn">Today</button>
            </div>
            <div class="hms-card-body">
              <div class="hms-calendar-grid mb-2">
                ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<div class="hms-cal-head">${d}</div>`).join('')}
              </div>
              <div class="hms-calendar-grid" id="calDaysGrid"></div>
            </div>
          </div>
        </div>

        <div class="col-lg-4">
          <div class="hms-card h-100">
            <div class="hms-card-header"><h3 class="hms-card-title"><i class="bi bi-calendar-heart text-primary"></i> Upcoming Events & Holidays</h3></div>
            <div class="hms-card-body" id="upcomingEventsList" style="max-height:520px; overflow-y:auto;"></div>
          </div>
        </div>
      </div>

      <!-- Add Event Modal -->
      <div class="modal fade" id="eventModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header"><h5 class="modal-title fw-bold">Add Calendar Event</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="eventForm">
              <div class="modal-body">
                <div class="mb-3"><label class="form-label">Title *</label><input type="text" class="form-control" id="evtTitle" required></div>
                <div class="row g-3 mb-3">
                  <div class="col-md-6"><label class="form-label">Date *</label><input type="date" class="form-control" id="evtDate" required></div>
                  <div class="col-md-6"><label class="form-label">Category</label><select class="form-select" id="evtCat"><option>Event</option><option>Holiday</option><option>Mess</option><option>Inspection</option><option>Exam</option></select></div>
                </div>
                <div class="mb-3"><label class="form-label">Audience</label><input type="text" class="form-control" id="evtAud" value="All Residents"></div>
                <div class="mb-3"><label class="form-label">Description *</label><textarea class="form-control" rows="3" id="evtDesc" required></textarea></div>
              </div>
              <div class="modal-footer"><button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary">Save Event</button></div>
            </form>
          </div>
        </div>
      </div>
    `;

    const evtModal = new bootstrap.Modal(document.getElementById('eventModal'));
    const catTone = {
      Holiday: 'background:var(--hms-warning-soft);color:var(--hms-warning);',
      Event: 'background:var(--hms-blue-soft);color:var(--hms-blue);',
      Mess: 'background:var(--hms-success-soft);color:var(--hms-success);',
      Inspection: 'background:var(--hms-danger-soft);color:var(--hms-danger);',
      Exam: 'background:var(--hms-purple-soft);color:var(--hms-purple);'
    };

    function render() {
      const db = HMSStore.getDB();
      const firstDay = new Date(viewYear, viewMonth, 1).getDay();
      const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
      const todayIso = new Date().toISOString().split('T')[0];

      document.getElementById('calMonthTitle').textContent = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

      let cells = '';
      for (let i = 0; i < firstDay; i++) cells += `<div class="hms-cal-day empty"></div>`;
      for (let d = 1; d <= daysInMonth; d++) {
        const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const dayEvts = db.events.filter(e => e.date === iso);
        const isHoliday = dayEvts.some(e => e.category === 'Holiday');
        cells += `
          <div class="hms-cal-day ${iso === todayIso ? 'today' : ''} ${isHoliday ? 'holiday' : ''} ${dayEvts.length ? 'has-event' : ''}" data-date="${iso}">
            <div class="hms-cal-num">${d}</div>
            ${dayEvts.slice(0, 2).map(ev => `<div class="hms-cal-chip" style="${catTone[ev.category] || catTone.Event}" title="${HMS.escapeHtml(ev.title)}">${HMS.escapeHtml(ev.title)}</div>`).join('')}
          </div>
        `;
      }
      document.getElementById('calDaysGrid').innerHTML = cells;

      const sorted = [...db.events].sort((a, b) => a.date.localeCompare(b.date));
      const listEl = document.getElementById('upcomingEventsList');
      listEl.innerHTML = sorted.map(ev => `
        <div class="pb-3 mb-3 border-bottom" style="border-color:var(--border-color)!important;">
          <div class="d-flex justify-content-between align-items-start gap-2">
            <div>
              <span class="hms-badge hms-badge-plain" style="${catTone[ev.category] || catTone.Event}">${HMS.escapeHtml(ev.category)}</span>
              <div class="fw-bold small mt-1">${HMS.escapeHtml(ev.title)}</div>
              <div class="text-muted" style="font-size:11.5px;">${HMS.formatDate(ev.date)} • ${HMS.escapeHtml(ev.audience)}</div>
            </div>
            ${canManage ? `<button class="btn-icon btn-icon-sm text-danger" data-del-evt="${ev.id}" title="Delete"><i class="bi bi-trash"></i></button>` : ''}
          </div>
          <p class="small text-secondary mb-0 mt-1">${HMS.escapeHtml(ev.description)}</p>
        </div>
      `).join('') || '<p class="text-muted small mb-0">No events scheduled.</p>';

      listEl.querySelectorAll('[data-del-evt]').forEach(b => b.addEventListener('click', async () => {
        const ok = await HMS.confirmAction('Delete Event', 'Remove this event from the calendar?', 'Delete', 'danger');
        if (!ok) return;
        const data = HMSStore.getDB();
        data.events = data.events.filter(x => x.id !== b.dataset.delEvt);
        HMSStore.saveDB(data);
        render();
        HMS.showToast('Event removed.', 'success');
      }));

      if (canManage) {
        document.querySelectorAll('.hms-cal-day[data-date]').forEach(c => c.addEventListener('click', () => {
          document.getElementById('eventForm').reset();
          document.getElementById('evtDate').value = c.dataset.date;
          evtModal.show();
        }));
      }
    }

    document.getElementById('prevMonthBtn').addEventListener('click', () => { viewMonth--; if (viewMonth < 0) { viewMonth = 11; viewYear--; } render(); });
    document.getElementById('nextMonthBtn').addEventListener('click', () => { viewMonth++; if (viewMonth > 11) { viewMonth = 0; viewYear++; } render(); });
    document.getElementById('todayCalBtn').addEventListener('click', () => { viewYear = now.getFullYear(); viewMonth = now.getMonth(); render(); });

    if (canManage) {
      document.getElementById('addEventBtn').addEventListener('click', () => {
        document.getElementById('eventForm').reset();
        document.getElementById('evtDate').value = new Date().toISOString().split('T')[0];
        evtModal.show();
      });
      document.getElementById('eventForm').addEventListener('submit', e => {
        e.preventDefault();
        const db = HMSStore.getDB();
        const title = document.getElementById('evtTitle').value.trim();
        db.events.push({
          id: 'EVT-' + Date.now(),
          title,
          date: document.getElementById('evtDate').value,
          category: document.getElementById('evtCat').value,
          audience: document.getElementById('evtAud').value.trim() || 'All Residents',
          description: document.getElementById('evtDesc').value.trim()
        });
        HMSStore.saveDB(db);
        HMSStore.logActivity('bi-calendar-event', 'purple', `Added calendar event: ${title}`, 'Calendar', 'Info');
        evtModal.hide();
        HMS.showToast('Event added to calendar!', 'success');
        render();
      });
    }

    render();
  }

  /* --------------------------------------------------------------------------
     4. REPORTS, MONTHLY ANALYTICS & PDF / EXCEL / CSV EXPORT CENTER
     -------------------------------------------------------------------------- */
  function initReportsPage() {
    const user = HMS.initAppShell({
      pageKey: 'reports',
      title: 'Reports & Analytics',
      breadcrumb: 'Analytics / Reports & Export',
      allowedRoles: ['admin', 'warden']
    });
    if (!user) return;

    const db = HMSStore.getDB();
    const content = document.getElementById('hmsPageContent');
    const totalBilled = db.fees.reduce((s, f) => s + Number(f.amount), 0);
    const totalPaid = db.fees.reduce((s, f) => s + Number(f.paidAmount), 0);

    content.innerHTML = `
      <div class="hms-page-header no-print">
        <div>
          <h2 class="hms-page-title">Reports, Analytics & Export Center</h2>
          <p class="hms-page-desc">Generate printable PDF reports, Excel spreadsheets (.xls), and CSV exports with live attendance & fee analytics.</p>
        </div>
        <button class="btn btn-primary btn-sm" onclick="window.print()"><i class="bi bi-file-earmark-pdf-fill"></i> Print / Save PDF Report</button>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Total Students</div><div class="hms-kpi-value">${db.students.length}</div></div></div>
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Fees Collected</div><div class="hms-kpi-value text-success">${HMS.formatCurrency(totalPaid)}</div></div></div>
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Pending Fees</div><div class="hms-kpi-value text-danger">${HMS.formatCurrency(Math.max(0, totalBilled - totalPaid))}</div></div></div>
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Visitors Logged</div><div class="hms-kpi-value text-primary">${db.visitors.length}</div></div></div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-lg-7">
          <div class="hms-card h-100">
            <div class="hms-card-header"><h3 class="hms-card-title"><i class="bi bi-bar-chart-fill text-primary"></i> Monthly Attendance Analytics (Daily Breakdown)</h3></div>
            <div class="hms-card-body"><div class="hms-chart-box" id="repAttChart"></div></div>
          </div>
        </div>
        <div class="col-lg-5">
          <div class="hms-card h-100">
            <div class="hms-card-header"><h3 class="hms-card-title"><i class="bi bi-pie-chart-fill text-success"></i> Fee Collection Overview</h3></div>
            <div class="hms-card-body"><div class="hms-chart-box" id="repFeeChart"></div></div>
          </div>
        </div>
      </div>

      <div class="hms-card no-print">
        <div class="hms-card-header"><h3 class="hms-card-title"><i class="bi bi-cloud-download-fill text-primary"></i> One-Click Data Exports (Excel & CSV)</h3></div>
        <div class="hms-card-body">
          <div class="row g-3">
            ${[
              { key: 'students', icon: 'bi-people-fill', tone: 'tone-blue', title: 'Student Directory', desc: 'Complete profiles, courses, rooms & contact details' },
              { key: 'rooms', icon: 'bi-door-closed-fill', tone: 'tone-info', title: 'Room Occupancy Report', desc: 'Block-wise capacity, rent & live bed availability' },
              { key: 'attendance', icon: 'bi-calendar2-check-fill', tone: 'tone-green', title: 'Attendance Report', desc: 'All daily roll-call entries with remarks' },
              { key: 'fees', icon: 'bi-wallet2', tone: 'tone-amber', title: 'Fee & Payment Ledger', desc: 'Invoices, paid sums, balances & transaction IDs' },
              { key: 'visitors', icon: 'bi-person-vcard-fill', tone: 'tone-purple', title: 'Visitor Security Log', desc: 'All check-in and check-out timestamps' },
              { key: 'staff', icon: 'bi-person-badge-fill', tone: 'tone-red', title: 'Staff & Payroll', desc: 'Departments, shifts, salaries & daily duty status' }
            ].map(c => `
              <div class="col-md-6 col-xl-4">
                <div class="p-3 rounded-3 h-100 border d-flex flex-column gap-2" style="border-color:var(--border-color)!important;">
                  <div class="d-flex align-items-center gap-2">
                    <div class="hms-kpi-icon ${c.tone}" style="width:38px;height:38px;font-size:17px;"><i class="bi ${c.icon}"></i></div>
                    <div><div class="fw-bold small">${c.title}</div><div class="text-muted" style="font-size:11.5px;">${c.desc}</div></div>
                  </div>
                  <div class="d-flex gap-2 mt-auto pt-2">
                    <button class="btn btn-soft-success btn-sm flex-grow-1" data-exp-xls="${c.key}"><i class="bi bi-file-earmark-excel"></i> Excel</button>
                    <button class="btn btn-outline-secondary btn-sm flex-grow-1" data-exp-csv="${c.key}"><i class="bi bi-filetype-csv"></i> CSV</button>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    function getDataset(key) {
      const d = HMSStore.getDB();
      if (key === 'students') return ['Students Directory', ['ID', 'Name', 'Course', 'Branch', 'Year', 'Room', 'Phone', 'Email', 'Status'], d.students.map(s => [s.id, s.name, s.course, s.branch, s.year, s.roomNumber, s.phone, s.email, s.status])];
      if (key === 'rooms') return ['Room Occupancy Report', ['Room', 'Block', 'Floor', 'Type', 'Capacity', 'Rent', 'Status'], d.rooms.map(r => [r.number, r.block, r.floor, r.type, r.capacity, r.monthlyRent, r.status])];
      if (key === 'attendance') return ['Attendance Report', ['Date', 'Student ID', 'Status', 'Remarks'], d.attendance.map(a => [a.date, a.studentId, a.status, a.remarks])];
      if (key === 'fees') return ['Fees & Payment Ledger', ['Invoice', 'Student ID', 'Month', 'Amount', 'Paid', 'Status', 'Txn ID'], d.fees.map(f => [f.id, f.studentId, f.month, f.amount, f.paidAmount, f.status, f.txnId])];
      if (key === 'visitors') return ['Visitor Security Log', ['ID', 'Name', 'Relation', 'Phone', 'Student', 'Check-In', 'Check-Out', 'Status'], d.visitors.map(v => [v.id, v.name, v.relation, v.phone, v.studentId, v.checkIn, v.checkOut, v.status])];
      return ['Staff & Payroll', ['ID', 'Name', 'Designation', 'Department', 'Salary', 'Shift', 'Attendance'], d.staff.map(s => [s.id, s.name, s.designation, s.department, s.salary, s.shift, s.attendanceToday])];
    }

    content.querySelectorAll('[data-exp-xls]').forEach(b => b.addEventListener('click', () => {
      const [title, h, r] = getDataset(b.dataset.expXls);
      HMS.exportExcel(`sistec-${b.dataset.expXls}.xls`, title, h, r);
    }));
    content.querySelectorAll('[data-exp-csv]').forEach(b => b.addEventListener('click', () => {
      const [, h, r] = getDataset(b.dataset.expCsv);
      HMS.exportCSV(`sistec-${b.dataset.expCsv}.csv`, h, r);
    }));

    const drawCharts = () => {
      if (!window.HMSDashboard) return;
      const dates = [...new Set(db.attendance.map(a => a.date))].sort().slice(-7);
      const labels = dates.map(d => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }));
      HMSDashboard.drawBarChart('repAttChart', labels, [
        { label: 'Present', data: dates.map(d => db.attendance.filter(a => a.date === d && a.status === 'Present').length), color: '#059669' },
        { label: 'Absent', data: dates.map(d => db.attendance.filter(a => a.date === d && a.status === 'Absent').length), color: '#dc2626' },
        { label: 'Leave', data: dates.map(d => db.attendance.filter(a => a.date === d && a.status === 'Leave').length), color: '#d97706' }
      ]);
      HMSDashboard.drawDonutChart('repFeeChart', [
        { label: 'Collected', value: Math.round(totalPaid / 1000), color: '#059669' },
        { label: 'Pending', value: Math.round(Math.max(0, totalBilled - totalPaid) / 1000), color: '#dc2626' }
      ], 'INR (k)', Math.round(totalBilled / 1000) + 'k');
    };
    drawCharts();
    window.addEventListener('resize', drawCharts);
    window.addEventListener('hms:themechange', drawCharts);
  }

  /* --------------------------------------------------------------------------
     5. ADMIN ACTIVITY LOGS & AUDIT HISTORY
     -------------------------------------------------------------------------- */
  function initAuditPage() {
    const user = HMS.initAppShell({
      pageKey: 'audit',
      title: 'Audit Logs & Activity History',
      breadcrumb: 'System / Audit Logs',
      allowedRoles: ['admin']
    });
    if (!user) return;

    let currentPage = 1;
    const content = document.getElementById('hmsPageContent');

    content.innerHTML = `
      <div class="hms-page-header">
        <div>
          <h2 class="hms-page-title">Admin Activity Logs & Audit Trail</h2>
          <p class="hms-page-desc">Chronological record of actions performed across all hostel modules by every role.</p>
        </div>
        <div class="d-flex gap-2">
          <button class="btn btn-outline-secondary btn-sm" id="audExcelBtn"><i class="bi bi-file-earmark-excel"></i> Export Excel</button>
          <button class="btn btn-outline-secondary btn-sm" id="audCsvBtn"><i class="bi bi-download"></i> Export CSV</button>
        </div>
      </div>

      <div class="hms-card">
        <div class="hms-card-header">
          <div class="hms-toolbar w-100">
            <div class="hms-search-box"><i class="bi bi-search"></i><input type="text" class="form-control" id="audSearch" placeholder="Search user, action, or module..."></div>
            <div class="d-flex gap-2 flex-wrap">
              <select class="form-select form-select-sm" style="width:auto;" id="audRoleFilter">
                <option value="">All Roles</option><option value="admin">Admin</option><option value="warden">Warden</option><option value="staff">Staff</option><option value="student">Student</option>
              </select>
              <select class="form-select form-select-sm" style="width:auto;" id="audSevFilter">
                <option value="">All Severity</option><option>Info</option><option>Success</option><option>Warning</option><option>Danger</option>
              </select>
            </div>
          </div>
        </div>
        <div class="hms-table-wrap">
          <table class="hms-table">
            <thead><tr><th>Log ID</th><th>Timestamp</th><th>User & Role</th><th>Module</th><th>Action Performed</th><th>Severity</th></tr></thead>
            <tbody id="audTableBody"></tbody>
          </table>
        </div>
        <div class="hms-pagination-bar" id="audPagination"></div>
      </div>
    `;

    function render() {
      const db = HMSStore.getDB();
      const q = document.getElementById('audSearch').value.trim().toLowerCase();
      const rF = document.getElementById('audRoleFilter').value;
      const sF = document.getElementById('audSevFilter').value;

      const filtered = db.auditLogs.filter(a => {
        const mq = !q || [a.id, a.user, a.module, a.action].some(v => (v || '').toLowerCase().includes(q));
        return mq && (!rF || a.role === rF) && (!sF || a.severity === sF);
      });

      const pg = HMS.paginate(filtered, currentPage, 8);
      currentPage = pg.page;

      const sevMap = { Info: 'badge-info', Success: 'badge-success', Warning: 'badge-warning', Danger: 'badge-danger' };
      document.getElementById('audTableBody').innerHTML = pg.slice.map(a => `
        <tr>
          <td class="small fw-semibold tabular-nums">${HMS.escapeHtml(a.id)}</td>
          <td class="small text-muted text-nowrap">${HMS.formatDateTime(a.time)}</td>
          <td><div class="fw-semibold small">${HMS.escapeHtml(a.user)}</div><span class="text-muted text-capitalize" style="font-size:11px;">${HMS.escapeHtml(a.role)}</span></td>
          <td><span class="hms-badge hms-badge-plain badge-neutral">${HMS.escapeHtml(a.module)}</span></td>
          <td class="small">${HMS.escapeHtml(a.action)}</td>
          <td><span class="hms-badge ${sevMap[a.severity] || 'badge-neutral'}">${HMS.escapeHtml(a.severity)}</span></td>
        </tr>
      `).join('') || '<tr><td colspan="6" class="text-center text-muted py-4">No audit entries match your filters.</td></tr>';

      document.getElementById('audPagination').innerHTML = `
        <span class="small text-muted">Showing ${pg.start}–${pg.end} of ${pg.total} logs</span>
        <div class="d-flex gap-1">
          <button class="btn btn-outline-secondary btn-sm" id="audPrev" ${pg.page <= 1 ? 'disabled' : ''}>Prev</button>
          <span class="btn btn-sm disabled text-body">Page ${pg.page} / ${pg.totalPages}</span>
          <button class="btn btn-outline-secondary btn-sm" id="audNext" ${pg.page >= pg.totalPages ? 'disabled' : ''}>Next</button>
        </div>
      `;
      const prev = document.getElementById('audPrev');
      const next = document.getElementById('audNext');
      if (prev) prev.addEventListener('click', () => { currentPage--; render(); });
      if (next) next.addEventListener('click', () => { currentPage++; render(); });
    }

    ['audSearch', 'audRoleFilter', 'audSevFilter'].forEach(id => {
      document.getElementById(id).addEventListener('input', () => { currentPage = 1; render(); });
      document.getElementById(id).addEventListener('change', () => { currentPage = 1; render(); });
    });

    document.getElementById('audCsvBtn').addEventListener('click', () => {
      const db = HMSStore.getDB();
      HMS.exportCSV('sistec-audit-logs.csv', ['ID', 'Timestamp', 'User', 'Role', 'Module', 'Action', 'Severity'],
        db.auditLogs.map(a => [a.id, a.time, a.user, a.role, a.module, a.action, a.severity]));
    });
    document.getElementById('audExcelBtn').addEventListener('click', () => {
      const db = HMSStore.getDB();
      HMS.exportExcel('sistec-audit-logs.xls', 'Admin Audit History', ['ID', 'Timestamp', 'User', 'Role', 'Module', 'Action', 'Severity'],
        db.auditLogs.map(a => [a.id, a.time, a.user, a.role, a.module, a.action, a.severity]));
    });

    render();
  }

  window.HMSAdvanced = {
    initIdCardPage,
    initVisitorsPage,
    initCalendarPage,
    initReportsPage,
    initAuditPage
  };
})(window);
