/* ============================================================================
   SISTec Hostel Portal
   modules.js — Rooms, Attendance, Mess, Fees, Gate Pass, Staff, Complaints,
                Notices & Profile Settings (with strict RBAC guards)
   ============================================================================ */

(function (window) {
  'use strict';

  /* --------------------------------------------------------------------------
     1. ROOM MANAGEMENT
     -------------------------------------------------------------------------- */
  function initRoomsPage() {
    const user = HMS.initAppShell({
      pageKey: 'rooms',
      title: 'Room Management',
      breadcrumb: 'Hostel Management / Rooms',
      allowedRoles: ['admin', 'warden', 'staff']
    });
    if (!user) return;

    const canManage = HMSAuth.hasPermission('manage_rooms');
    let viewMode = 'cards';
    const content = document.getElementById('hmsPageContent');

    content.innerHTML = `
      <div class="hms-page-header">
        <div>
          <h2 class="hms-page-title">Hostel Rooms & Allocation</h2>
          <p class="hms-page-desc">${canManage ? 'Add rooms, monitor bed availability, allocate residents, and transfer rooms.' : 'Read-only view of hostel room occupancy and maintenance status.'}</p>
        </div>
        <div class="d-flex gap-2 flex-wrap">
          <div class="btn-group btn-group-sm">
            <button class="btn btn-primary" id="viewCardsBtn"><i class="bi bi-grid-3x3-gap"></i> Cards</button>
            <button class="btn btn-outline-secondary" id="viewTableBtn"><i class="bi bi-table"></i> Table</button>
          </div>
          ${canManage ? `
            <button class="btn btn-soft-primary btn-sm" id="allocateRoomBtn"><i class="bi bi-arrow-left-right"></i> Allocate / Transfer</button>
            <button class="btn btn-primary btn-sm" id="addRoomBtn"><i class="bi bi-plus-lg"></i> Add Room</button>
          ` : ''}
        </div>
      </div>

      <div class="row g-3 mb-4" id="roomSummaryRow"></div>

      <div class="hms-card mb-4">
        <div class="hms-card-body py-3">
          <div class="hms-toolbar">
            <div class="hms-search-box">
              <i class="bi bi-search"></i>
              <input type="text" class="form-control" id="roomSearch" placeholder="Search room number, type, or amenities...">
            </div>
            <div class="d-flex gap-2 flex-wrap">
              <select class="form-select form-select-sm" style="width:auto;" id="roomBlockFilter">
                <option value="">All Blocks</option>
                <option>Block A</option><option>Block B</option><option>Block C</option>
              </select>
              <select class="form-select form-select-sm" style="width:auto;" id="roomTypeFilter">
                <option value="">All Types</option>
                <option>Single AC</option><option>Single Non-AC</option>
                <option>Double AC</option><option>Double Non-AC</option>
                <option>Triple Non-AC</option>
              </select>
              <select class="form-select form-select-sm" style="width:auto;" id="roomStatusFilter">
                <option value="">All Status</option>
                <option>Available</option><option>Occupied</option><option>Maintenance</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <div id="roomsDisplayArea"></div>

      <!-- Add / Edit Room Modal -->
      <div class="modal fade" id="roomModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title fw-bold" id="roomModalTitle">Add Room</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <form id="roomForm">
              <div class="modal-body">
                <input type="hidden" id="roomEditId">
                <div class="row g-3">
                  <div class="col-md-6"><label class="form-label">Room Number *</label><input type="text" class="form-control" id="roomNum" required placeholder="C-303"></div>
                  <div class="col-md-6"><label class="form-label">Block *</label><select class="form-select" id="roomBlock"><option>Block A</option><option>Block B</option><option>Block C</option></select></div>
                  <div class="col-md-6"><label class="form-label">Floor *</label><input type="text" class="form-control" id="roomFloor" required placeholder="3rd Floor"></div>
                  <div class="col-md-6"><label class="form-label">Room Type *</label><select class="form-select" id="roomType"><option>Single AC</option><option>Single Non-AC</option><option>Double AC</option><option>Double Non-AC</option><option>Triple Non-AC</option></select></div>
                  <div class="col-md-4"><label class="form-label">Capacity *</label><input type="number" min="1" max="6" class="form-control" id="roomCap" required value="2"></div>
                  <div class="col-md-4"><label class="form-label">Monthly Rent *</label><input type="number" min="1000" class="form-control" id="roomRent" required value="8500"></div>
                  <div class="col-md-4"><label class="form-label">Status</label><select class="form-select" id="roomStatus"><option>Available</option><option>Occupied</option><option>Maintenance</option></select></div>
                  <div class="col-12"><label class="form-label">Amenities</label><input type="text" class="form-control" id="roomAmenities" placeholder="AC, Attached Bath, Study Desk, Wi-Fi"></div>
                </div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button>
                <button type="submit" class="btn btn-primary">Save Room</button>
              </div>
            </form>
          </div>
        </div>
      </div>

      <!-- Allocate / Transfer Modal -->
      <div class="modal fade" id="allocModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title fw-bold">Allocate / Transfer Student Room</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <form id="allocForm">
              <div class="modal-body">
                <div class="mb-3">
                  <label class="form-label">Select Student *</label>
                  <select class="form-select" id="allocStudent" required></select>
                </div>
                <div class="mb-3">
                  <label class="form-label">Target Room *</label>
                  <select class="form-select" id="allocRoom" required></select>
                </div>
                <div class="small text-muted"><i class="bi bi-info-circle me-1"></i>Transfers automatically free the student’s previous bed and update room occupancy status.</div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button>
                <button type="submit" class="btn btn-primary">Confirm Assignment</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    `;

    const roomModal = new bootstrap.Modal(document.getElementById('roomModal'));
    const allocModal = new bootstrap.Modal(document.getElementById('allocModal'));

    function computeRoomStatus(room, occ) {
      if (room.status === 'Maintenance') return 'Maintenance';
      return occ >= room.capacity ? 'Occupied' : 'Available';
    }

    function render() {
      const db = HMSStore.getDB();
      const q = document.getElementById('roomSearch').value.trim().toLowerCase();
      const blockF = document.getElementById('roomBlockFilter').value;
      const typeF = document.getElementById('roomTypeFilter').value;
      const statusF = document.getElementById('roomStatusFilter').value;

      const totalBeds = db.rooms.reduce((s, r) => s + Number(r.capacity), 0);
      const occupiedBeds = db.students.filter(st => !!st.roomNumber).length;
      const freeBeds = Math.max(0, totalBeds - occupiedBeds);
      const maintRooms = db.rooms.filter(r => r.status === 'Maintenance').length;

      document.getElementById('roomSummaryRow').innerHTML = `
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Total Rooms</div><div class="hms-kpi-value">${db.rooms.length}</div></div></div>
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Total Beds</div><div class="hms-kpi-value text-primary">${totalBeds}</div></div></div>
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Available Beds</div><div class="hms-kpi-value text-success">${freeBeds}</div></div></div>
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Under Maintenance</div><div class="hms-kpi-value text-danger">${maintRooms}</div></div></div>
      `;

      const enriched = db.rooms.map(r => {
        const occupants = db.students.filter(s => s.roomNumber === r.number);
        const occ = occupants.length;
        const avail = Math.max(0, r.capacity - occ);
        return { ...r, occupants, occ, avail, liveStatus: computeRoomStatus(r, occ) };
      }).filter(r => {
        const mq = !q || [r.number, r.type, r.amenities, r.block].some(v => (v || '').toLowerCase().includes(q));
        return mq && (!blockF || r.block === blockF) && (!typeF || r.type === typeF) && (!statusF || r.liveStatus === statusF);
      });

      const area = document.getElementById('roomsDisplayArea');
      if (!enriched.length) {
        area.innerHTML = `<div class="hms-card"><div class="hms-empty"><div class="hms-empty-icon"><i class="bi bi-door-closed"></i></div><p class="mb-0">No rooms match your filters.</p></div></div>`;
        return;
      }

      if (viewMode === 'cards') {
        area.innerHTML = `<div class="row g-3">${enriched.map(r => `
          <div class="col-md-6 col-xl-4">
            <div class="room-card">
              <div class="d-flex justify-content-between align-items-start gap-2">
                <div>
                  <h5 class="fw-bold mb-0">${HMS.escapeHtml(r.number)}</h5>
                  <div class="small text-muted">${HMS.escapeHtml(r.block)} • ${HMS.escapeHtml(r.floor)} • ${HMS.escapeHtml(r.type)}</div>
                </div>
                ${HMS.statusBadge(r.liveStatus)}
              </div>
              <div class="bed-slots">
                ${Array.from({ length: r.capacity }).map((_, i) => {
                  const occ = r.occupants[i];
                  return occ
                    ? `<span class="bed-slot occupied" title="${HMS.escapeHtml(occ.name)}"><i class="bi bi-person-fill"></i> ${HMS.escapeHtml(occ.name.split(' ')[0])}</span>`
                    : `<span class="bed-slot free"><i class="bi bi-check-circle"></i> Vacant</span>`;
                }).join('')}
              </div>
              <div class="small text-muted"><i class="bi bi-stars me-1 text-primary"></i>${HMS.escapeHtml(r.amenities || 'Standard amenities')}</div>
              <div class="d-flex justify-content-between align-items-center pt-2 mt-auto border-top" style="border-color:var(--border-color)!important;">
                <div><span class="fw-bold text-primary">${HMS.formatCurrency(r.monthlyRent)}</span><span class="small text-muted"> / mo</span></div>
                <div class="small text-muted tabular-nums">${r.occ}/${r.capacity} beds</div>
              </div>
              ${canManage ? `
                <div class="d-flex gap-2">
                  <button class="btn btn-soft-primary btn-sm flex-grow-1" data-room-edit="${r.id}"><i class="bi bi-pencil"></i> Edit</button>
                  <button class="btn btn-soft-danger btn-sm" data-room-del="${r.id}"><i class="bi bi-trash"></i></button>
                </div>
              ` : ''}
            </div>
          </div>
        `).join('')}</div>`;
      } else {
        area.innerHTML = `
          <div class="hms-card"><div class="hms-table-wrap"><table class="hms-table">
            <thead><tr><th>Room No.</th><th>Block / Floor</th><th>Type</th><th>Capacity</th><th>Occupied</th><th>Available</th><th>Rent/Mo</th><th>Status</th>${canManage ? '<th class="text-end">Actions</th>' : ''}</tr></thead>
            <tbody>${enriched.map(r => `
              <tr>
                <td class="fw-bold text-primary">${HMS.escapeHtml(r.number)}</td>
                <td>${HMS.escapeHtml(r.block)} <span class="text-muted small">(${HMS.escapeHtml(r.floor)})</span></td>
                <td>${HMS.escapeHtml(r.type)}</td>
                <td class="tabular-nums">${r.capacity}</td>
                <td class="tabular-nums">${r.occ}</td>
                <td class="tabular-nums text-success fw-semibold">${r.avail}</td>
                <td class="tabular-nums">${HMS.formatCurrency(r.monthlyRent)}</td>
                <td>${HMS.statusBadge(r.liveStatus)}</td>
                ${canManage ? `<td class="text-end text-nowrap"><button class="btn-icon btn-icon-sm me-1" data-room-edit="${r.id}"><i class="bi bi-pencil"></i></button><button class="btn-icon btn-icon-sm text-danger" data-room-del="${r.id}"><i class="bi bi-trash"></i></button></td>` : ''}
              </tr>
            `).join('')}</tbody>
          </table></div></div>
        `;
      }

      area.querySelectorAll('[data-room-edit]').forEach(b => b.addEventListener('click', () => {
        const db = HMSStore.getDB();
        const rm = db.rooms.find(x => x.id === b.dataset.roomEdit);
        if (!rm) return;
        document.getElementById('roomModalTitle').textContent = `Edit Room ${rm.number}`;
        document.getElementById('roomEditId').value = rm.id;
        document.getElementById('roomNum').value = rm.number;
        document.getElementById('roomBlock').value = rm.block;
        document.getElementById('roomFloor').value = rm.floor;
        document.getElementById('roomType').value = rm.type;
        document.getElementById('roomCap').value = rm.capacity;
        document.getElementById('roomRent').value = rm.monthlyRent;
        document.getElementById('roomStatus').value = rm.status;
        document.getElementById('roomAmenities').value = rm.amenities || '';
        roomModal.show();
      }));

      area.querySelectorAll('[data-room-del]').forEach(b => b.addEventListener('click', async () => {
        const db = HMSStore.getDB();
        const rm = db.rooms.find(x => x.id === b.dataset.roomDel);
        if (!rm) return;
        const ok = await HMS.confirmAction('Delete Room', `Delete room ${rm.number}? Assigned students will be unassigned.`, 'Delete', 'danger');
        if (!ok) return;
        db.rooms = db.rooms.filter(x => x.id !== rm.id);
        db.students.forEach(s => { if (s.roomNumber === rm.number) { s.roomNumber = ''; s.block = ''; } });
        HMSStore.saveDB(db);
        HMS.showToast(`Room ${rm.number} deleted.`, 'success');
        render();
      }));
    }

    document.getElementById('viewCardsBtn').addEventListener('click', () => {
      viewMode = 'cards';
      document.getElementById('viewCardsBtn').className = 'btn btn-primary';
      document.getElementById('viewTableBtn').className = 'btn btn-outline-secondary';
      render();
    });
    document.getElementById('viewTableBtn').addEventListener('click', () => {
      viewMode = 'table';
      document.getElementById('viewTableBtn').className = 'btn btn-primary';
      document.getElementById('viewCardsBtn').className = 'btn btn-outline-secondary';
      render();
    });

    if (canManage) {
      document.getElementById('addRoomBtn').addEventListener('click', () => {
        document.getElementById('roomForm').reset();
        document.getElementById('roomEditId').value = '';
        document.getElementById('roomModalTitle').textContent = 'Add New Room';
        roomModal.show();
      });

      document.getElementById('roomForm').addEventListener('submit', e => {
        e.preventDefault();
        const db = HMSStore.getDB();
        const editId = document.getElementById('roomEditId').value;
        const rec = {
          id: editId || 'RM-' + Date.now(),
          number: document.getElementById('roomNum').value.trim().toUpperCase(),
          block: document.getElementById('roomBlock').value,
          floor: document.getElementById('roomFloor').value.trim(),
          type: document.getElementById('roomType').value,
          capacity: Number(document.getElementById('roomCap').value),
          monthlyRent: Number(document.getElementById('roomRent').value),
          status: document.getElementById('roomStatus').value,
          amenities: document.getElementById('roomAmenities').value.trim()
        };
        if (editId) {
          const i = db.rooms.findIndex(x => x.id === editId);
          if (i >= 0) db.rooms[i] = rec;
          HMS.showToast(`Room ${rec.number} updated.`, 'success');
        } else {
          if (db.rooms.some(x => x.number === rec.number)) { HMS.showToast('Room number already exists.', 'danger'); return; }
          db.rooms.push(rec);
          HMSStore.logActivity('bi-door-open', 'green', `Added room ${rec.number} (${rec.type})`);
          HMS.showToast(`Room ${rec.number} added.`, 'success');
        }
        HMSStore.saveDB(db);
        roomModal.hide();
        render();
      });

      document.getElementById('allocateRoomBtn').addEventListener('click', () => {
        const db = HMSStore.getDB();
        document.getElementById('allocStudent').innerHTML = db.students.map(s => `<option value="${s.id}">${HMS.escapeHtml(s.name)} (${s.id}) — Current: ${HMS.escapeHtml(s.roomNumber || 'None')}</option>`).join('');
        document.getElementById('allocRoom').innerHTML = db.rooms.filter(r => r.status !== 'Maintenance').map(r => {
          const occ = db.students.filter(s => s.roomNumber === r.number).length;
          return `<option value="${r.number}" ${occ >= r.capacity ? 'disabled' : ''}>${r.number} (${r.block}, ${r.type}) — ${occ}/${r.capacity} occupied ${occ >= r.capacity ? '[FULL]' : ''}</option>`;
        }).join('');
        allocModal.show();
      });

      document.getElementById('allocForm').addEventListener('submit', e => {
        e.preventDefault();
        const db = HMSStore.getDB();
        const sid = document.getElementById('allocStudent').value;
        const rno = document.getElementById('allocRoom').value;
        const stu = db.students.find(s => s.id === sid);
        const rm = db.rooms.find(r => r.number === rno);
        if (!stu || !rm) return;
        const oldRoom = stu.roomNumber;
        stu.roomNumber = rm.number;
        stu.block = rm.block;
        HMSStore.saveDB(db);
        HMSStore.logActivity('bi-arrow-left-right', 'blue', `${stu.name} moved ${oldRoom ? 'from ' + oldRoom + ' ' : ''}to ${rm.number}`);
        HMS.showToast(`${stu.name} assigned to ${rm.number}.`, 'success');
        allocModal.hide();
        render();
      });
    }

    ['roomSearch', 'roomBlockFilter', 'roomTypeFilter', 'roomStatusFilter'].forEach(id => {
      document.getElementById(id).addEventListener('input', render);
      document.getElementById(id).addEventListener('change', render);
    });
    render();
  }

  /* --------------------------------------------------------------------------
     2. ATTENDANCE MANAGEMENT
     -------------------------------------------------------------------------- */
  function initAttendancePage() {
    const user = HMS.initAppShell({
      pageKey: 'attendance',
      title: 'Attendance Management',
      breadcrumb: 'Hostel Management / Attendance',
      allowedRoles: ['admin', 'warden', 'student']
    });
    if (!user) return;

    const isManager = HMSAuth.hasPermission('manage_attendance');
    const content = document.getElementById('hmsPageContent');

    // STUDENT VIEW — STRICTLY READ-ONLY OWN ATTENDANCE
    if (!isManager) {
      const db = HMSStore.getDB();
      const stu = db.students.find(s => s.id === (user.linkedId || user.id)) || db.students[0];
      const records = db.attendance.filter(a => a.studentId === stu.id).sort((a, b) => b.date.localeCompare(a.date));
      const pCount = records.filter(r => r.status === 'Present').length;
      const aCount = records.filter(r => r.status === 'Absent').length;
      const lCount = records.filter(r => r.status === 'Leave').length;
      const pct = records.length ? Math.round((pCount / records.length) * 100) : 100;

      content.innerHTML = `
        <div class="hms-page-header">
          <div>
            <h2 class="hms-page-title">My Attendance Record</h2>
            <p class="hms-page-desc">Read-only view of your daily hostel roll-call attendance. Contact your warden for corrections.</p>
          </div>
          <span class="hms-badge hms-badge-plain badge-info"><i class="bi bi-lock-fill me-1"></i>View Only</span>
        </div>

        <div class="row g-3 mb-4">
          <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Attendance %</div><div class="hms-kpi-value text-primary">${pct}%</div></div></div>
          <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Days Present</div><div class="hms-kpi-value text-success">${pCount}</div></div></div>
          <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Days Absent</div><div class="hms-kpi-value text-danger">${aCount}</div></div></div>
          <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">On Leave</div><div class="hms-kpi-value text-warning">${lCount}</div></div></div>
        </div>

        <div class="hms-card">
          <div class="hms-card-header"><h3 class="hms-card-title"><i class="bi bi-calendar3 text-primary"></i> Personal Attendance History</h3></div>
          <div class="hms-table-wrap">
            <table class="hms-table">
              <thead><tr><th>Date</th><th>Day</th><th>Status</th><th>Remarks</th></tr></thead>
              <tbody>
                ${records.map(r => `
                  <tr>
                    <td class="fw-semibold tabular-nums">${HMS.formatDate(r.date)}</td>
                    <td class="text-muted">${new Date(r.date).toLocaleDateString('en-IN', { weekday: 'long' })}</td>
                    <td>${HMS.statusBadge(r.status)}</td>
                    <td class="text-muted small">${HMS.escapeHtml(r.remarks || '—')}</td>
                  </tr>
                `).join('') || '<tr><td colspan="4" class="text-center text-muted py-4">No attendance entries found.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      `;
      return;
    }

    // ADMIN / WARDEN VIEW — MARK, UPDATE & REPORT
    const today = new Date().toISOString().split('T')[0];
    let selectedTab = 'daily';

    content.innerHTML = `
      <div class="hms-page-header">
        <div>
          <h2 class="hms-page-title">Hostel Attendance</h2>
          <p class="hms-page-desc">Mark daily student roll call, update entries, and inspect monthly attendance reports.</p>
        </div>
        <div class="d-flex gap-2 flex-wrap">
          <button class="btn btn-outline-secondary btn-sm" id="exportAttBtn"><i class="bi bi-download"></i> Export CSV</button>
          <button class="btn btn-soft-success btn-sm" id="markAllPresentBtn"><i class="bi bi-check2-all"></i> Mark All Present</button>
          <button class="btn btn-primary btn-sm" id="saveAttendanceBtn"><i class="bi bi-save"></i> Save Attendance</button>
        </div>
      </div>

      <div class="hms-tabs">
        <button class="hms-tab-btn active" data-tab="daily"><i class="bi bi-calendar-check"></i> Daily Roll Call</button>
        <button class="hms-tab-btn" data-tab="monthly"><i class="bi bi-bar-chart-line"></i> Monthly Report</button>
      </div>

      <div id="attDailyPane">
        <div class="row g-3 mb-4" id="attStatsRow"></div>
        <div class="hms-card">
          <div class="hms-card-header">
            <div class="d-flex align-items-center gap-2 flex-wrap">
              <label class="form-label mb-0">Date:</label>
              <input type="date" class="form-control form-control-sm" style="width:auto;" id="attDatePicker" value="${today}">
              <select class="form-select form-select-sm" style="width:auto;" id="attBlockFilter">
                <option value="">All Blocks</option><option>Block A</option><option>Block B</option><option>Block C</option>
              </select>
            </div>
            <div class="small text-muted">Click P (Present), A (Absent), or L (Leave) then Save.</div>
          </div>
          <div class="hms-table-wrap">
            <table class="hms-table">
              <thead><tr><th>Student</th><th>Room</th><th>Status</th><th>Remarks</th></tr></thead>
              <tbody id="attTableBody"></tbody>
            </table>
          </div>
        </div>
      </div>

      <div id="attMonthlyPane" class="d-none">
        <div class="hms-card">
          <div class="hms-card-header"><h3 class="hms-card-title">Cumulative Student Attendance Summary</h3></div>
          <div class="hms-table-wrap">
            <table class="hms-table">
              <thead><tr><th>Student</th><th>Room</th><th>Present</th><th>Absent</th><th>Leave</th><th>Attendance %</th></tr></thead>
              <tbody id="attMonthlyBody"></tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    let draftStatuses = {};
    let draftRemarks = {};

    function loadDaily() {
      const db = HMSStore.getDB();
      const dt = document.getElementById('attDatePicker').value;
      const blk = document.getElementById('attBlockFilter').value;
      draftStatuses = {};
      draftRemarks = {};

      const students = db.students.filter(s => !blk || s.block === blk);
      let p = 0, a = 0, l = 0;

      const rows = students.map(s => {
        const rec = db.attendance.find(x => x.date === dt && x.studentId === s.id);
        const st = rec ? rec.status : 'Present';
        const rem = rec ? (rec.remarks || '') : '';
        draftStatuses[s.id] = st;
        draftRemarks[s.id] = rem;
        if (st === 'Present') p++; else if (st === 'Absent') a++; else l++;

        return `
          <tr>
            <td><div class="fw-semibold">${HMS.escapeHtml(s.name)}</div><div class="small text-muted">${s.id}</div></td>
            <td>${HMS.escapeHtml(s.roomNumber || '—')}</td>
            <td>
              <div class="att-toggle-group" data-sid="${s.id}">
                <button type="button" class="att-btn ${st === 'Present' ? 'active-p' : ''}" data-val="Present">P</button>
                <button type="button" class="att-btn ${st === 'Absent' ? 'active-a' : ''}" data-val="Absent">A</button>
                <button type="button" class="att-btn ${st === 'Leave' ? 'active-l' : ''}" data-val="Leave">L</button>
              </div>
            </td>
            <td><input type="text" class="form-control form-control-sm" data-rem-sid="${s.id}" value="${HMS.escapeHtml(rem)}" placeholder="Optional note"></td>
          </tr>
        `;
      }).join('');

      document.getElementById('attStatsRow').innerHTML = `
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Total Students</div><div class="hms-kpi-value">${students.length}</div></div></div>
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Present</div><div class="hms-kpi-value text-success">${p}</div></div></div>
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Absent</div><div class="hms-kpi-value text-danger">${a}</div></div></div>
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">On Leave</div><div class="hms-kpi-value text-warning">${l}</div></div></div>
      `;

      const tbody = document.getElementById('attTableBody');
      tbody.innerHTML = rows || '<tr><td colspan="4" class="text-center text-muted py-4">No students found.</td></tr>';

      tbody.querySelectorAll('.att-toggle-group .att-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const grp = btn.parentElement;
          const sid = grp.dataset.sid;
          const val = btn.dataset.val;
          draftStatuses[sid] = val;
          grp.querySelectorAll('.att-btn').forEach(b => b.className = 'att-btn');
          btn.classList.add(val === 'Present' ? 'active-p' : val === 'Absent' ? 'active-a' : 'active-l');
        });
      });
      tbody.querySelectorAll('[data-rem-sid]').forEach(inp => {
        inp.addEventListener('input', () => { draftRemarks[inp.dataset.remSid] = inp.value; });
      });
    }

    function loadMonthly() {
      const db = HMSStore.getDB();
      document.getElementById('attMonthlyBody').innerHTML = db.students.map(s => {
        const recs = db.attendance.filter(a => a.studentId === s.id);
        const p = recs.filter(r => r.status === 'Present').length;
        const a = recs.filter(r => r.status === 'Absent').length;
        const l = recs.filter(r => r.status === 'Leave').length;
        const pct = recs.length ? Math.round((p / recs.length) * 100) : 0;
        const barCls = pct >= 85 ? 'success' : pct >= 70 ? 'warning' : 'danger';
        return `
          <tr>
            <td><div class="fw-semibold">${HMS.escapeHtml(s.name)}</div><div class="small text-muted">${s.id}</div></td>
            <td>${HMS.escapeHtml(s.roomNumber || '—')}</td>
            <td class="text-success fw-semibold tabular-nums">${p}</td>
            <td class="text-danger fw-semibold tabular-nums">${a}</td>
            <td class="text-warning fw-semibold tabular-nums">${l}</td>
            <td style="min-width:150px;">
              <div class="d-flex align-items-center gap-2">
                <div class="hms-progress flex-grow-1"><div class="hms-progress-bar ${barCls}" style="width:${pct}%"></div></div>
                <span class="small fw-bold tabular-nums">${pct}%</span>
              </div>
            </td>
          </tr>
        `;
      }).join('');
    }

    content.querySelectorAll('.hms-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        content.querySelectorAll('.hms-tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        selectedTab = btn.dataset.tab;
        document.getElementById('attDailyPane').classList.toggle('d-none', selectedTab !== 'daily');
        document.getElementById('attMonthlyPane').classList.toggle('d-none', selectedTab !== 'monthly');
        if (selectedTab === 'monthly') loadMonthly(); else loadDaily();
      });
    });

    document.getElementById('attDatePicker').addEventListener('change', loadDaily);
    document.getElementById('attBlockFilter').addEventListener('change', loadDaily);

    document.getElementById('markAllPresentBtn').addEventListener('click', () => {
      Object.keys(draftStatuses).forEach(sid => { draftStatuses[sid] = 'Present'; });
      document.querySelectorAll('.att-toggle-group').forEach(grp => {
        grp.querySelectorAll('.att-btn').forEach(b => {
          b.className = b.dataset.val === 'Present' ? 'att-btn active-p' : 'att-btn';
        });
      });
      HMS.showToast('All visible students marked Present (click Save to persist).', 'info');
    });

    document.getElementById('saveAttendanceBtn').addEventListener('click', () => {
      const db = HMSStore.getDB();
      const dt = document.getElementById('attDatePicker').value;
      Object.entries(draftStatuses).forEach(([sid, status]) => {
        const idx = db.attendance.findIndex(x => x.date === dt && x.studentId === sid);
        const rec = { date: dt, studentId: sid, status, remarks: draftRemarks[sid] || '' };
        if (idx >= 0) db.attendance[idx] = rec; else db.attendance.push(rec);
      });
      HMSStore.saveDB(db);
      HMSStore.logActivity('bi-calendar-check', 'info', `Attendance saved for ${HMS.formatDate(dt)} by ${user.name}`);
      HMS.showToast(`Attendance saved for ${HMS.formatDate(dt)}.`, 'success');
      loadDaily();
    });

    document.getElementById('exportAttBtn').addEventListener('click', () => {
      const db = HMSStore.getDB();
      HMS.exportCSV('sistec-attendance.csv', ['Date', 'Student ID', 'Status', 'Remarks'],
        db.attendance.map(a => [a.date, a.studentId, a.status, a.remarks]));
    });

    loadDaily();
  }

  /* --------------------------------------------------------------------------
     3. MESS MANAGEMENT
     -------------------------------------------------------------------------- */
  function initMessPage() {
    const user = HMS.initAppShell({
      pageKey: 'mess',
      title: 'Mess Management',
      breadcrumb: 'Hostel Management / Mess Menu',
      allowedRoles: ['admin', 'warden', 'student', 'staff']
    });
    if (!user) return;

    const canManage = HMSAuth.hasPermission('manage_mess');
    const todayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });
    let activeDay = todayName;
    const content = document.getElementById('hmsPageContent');

    content.innerHTML = `
      <div class="hms-page-header">
        <div>
          <h2 class="hms-page-title">Hostel Mess & Dining Menu</h2>
          <p class="hms-page-desc">Daily breakfast, lunch, and dinner menu, weekly timetable, and student dining feedback.</p>
        </div>
        <button class="btn btn-soft-primary btn-sm" id="openFeedbackBtn"><i class="bi bi-chat-square-heart"></i> Submit Feedback</button>
      </div>

      <!-- Day Selector Pills -->
      <div class="d-flex gap-2 flex-wrap mb-3" id="daySelectorBar"></div>
      <div class="row g-3 mb-4" id="dailyMealCards"></div>

      <!-- Weekly Timetable -->
      <div class="hms-card mb-4">
        <div class="hms-card-header">
          <h3 class="hms-card-title"><i class="bi bi-table text-primary"></i> Weekly Mess Timetable</h3>
          ${!canManage ? '<span class="hms-badge hms-badge-plain badge-info"><i class="bi bi-lock-fill me-1"></i>Read Only</span>' : ''}
        </div>
        <div class="hms-table-wrap">
          <table class="hms-table">
            <thead><tr><th>Day</th><th>Category</th><th>Breakfast (7:30–9:00 AM)</th><th>Lunch (12:30–2:00 PM)</th><th>Dinner (7:30–9:00 PM)</th>${canManage ? '<th class="text-end">Edit</th>' : ''}</tr></thead>
            <tbody id="weeklyMessBody"></tbody>
          </table>
        </div>
      </div>

      <!-- Feedback Section -->
      <div class="hms-card">
        <div class="hms-card-header"><h3 class="hms-card-title"><i class="bi bi-star-fill text-warning"></i> Recent Mess Feedback</h3></div>
        <div class="hms-card-body" id="messFeedbackList"></div>
      </div>

      <!-- Edit Menu Modal -->
      <div class="modal fade" id="messModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header"><h5 class="modal-title fw-bold" id="messModalTitle">Edit Menu</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="messForm">
              <div class="modal-body">
                <input type="hidden" id="messDayHidden">
                <div class="mb-3"><label class="form-label">Food Category</label><select class="form-select" id="messCategory"><option>Vegetarian</option><option>Mixed</option><option>Special</option></select></div>
                <div class="mb-3"><label class="form-label">Breakfast Menu *</label><textarea class="form-control" rows="2" id="messBreakfast" required></textarea></div>
                <div class="mb-3"><label class="form-label">Lunch Menu *</label><textarea class="form-control" rows="2" id="messLunch" required></textarea></div>
                <div class="mb-3"><label class="form-label">Dinner Menu *</label><textarea class="form-control" rows="2" id="messDinner" required></textarea></div>
              </div>
              <div class="modal-footer"><button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary">Save Menu</button></div>
            </form>
          </div>
        </div>
      </div>

      <!-- Feedback Modal -->
      <div class="modal fade" id="feedbackModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header"><h5 class="modal-title fw-bold">Submit Mess Feedback</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="feedbackForm">
              <div class="modal-body">
                <div class="row g-3">
                  <div class="col-md-6"><label class="form-label">Meal</label><select class="form-select" id="fbMeal"><option>Breakfast</option><option>Lunch</option><option>Dinner</option></select></div>
                  <div class="col-md-6"><label class="form-label">Rating</label><select class="form-select" id="fbRating"><option value="5">5 — Excellent</option><option value="4" selected>4 — Good</option><option value="3">3 — Average</option><option value="2">2 — Needs Improvement</option><option value="1">1 — Poor</option></select></div>
                  <div class="col-12"><label class="form-label">Your Comments *</label><textarea class="form-control" rows="3" id="fbComment" required placeholder="Share feedback on food quality, hygiene, or taste..."></textarea></div>
                </div>
              </div>
              <div class="modal-footer"><button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary">Submit Feedback</button></div>
            </form>
          </div>
        </div>
      </div>
    `;

    const messModal = new bootstrap.Modal(document.getElementById('messModal'));
    const fbModal = new bootstrap.Modal(document.getElementById('feedbackModal'));

    function pillsHtml(str) {
      return str.split(',').map(i => `<span class="meal-item-pill">${HMS.escapeHtml(i.trim())}</span>`).join('');
    }

    function render() {
      const db = HMSStore.getDB();
      if (!db.messMenu.some(m => m.day === activeDay)) activeDay = db.messMenu[0].day;
      const dayItem = db.messMenu.find(m => m.day === activeDay);

      document.getElementById('daySelectorBar').innerHTML = db.messMenu.map(m => `
        <button class="btn btn-sm ${m.day === activeDay ? 'btn-primary' : 'btn-outline-secondary'}" data-day="${m.day}">
          ${m.day}${m.day === todayName ? ' (Today)' : ''}
        </button>
      `).join('');

      document.getElementById('dailyMealCards').innerHTML = `
        <div class="col-md-4"><div class="meal-card breakfast"><div class="d-flex justify-content-between mb-2"><span class="fw-bold"><i class="bi bi-sunrise-fill text-warning me-1"></i> Breakfast</span><span class="small text-muted">7:30–9:00 AM</span></div><div>${pillsHtml(dayItem.breakfast)}</div></div></div>
        <div class="col-md-4"><div class="meal-card lunch"><div class="d-flex justify-content-between mb-2"><span class="fw-bold"><i class="bi bi-sun-fill text-success me-1"></i> Lunch</span><span class="small text-muted">12:30–2:00 PM</span></div><div>${pillsHtml(dayItem.lunch)}</div></div></div>
        <div class="col-md-4"><div class="meal-card dinner"><div class="d-flex justify-content-between mb-2"><span class="fw-bold"><i class="bi bi-moon-stars-fill text-primary me-1"></i> Dinner</span><span class="small text-muted">7:30–9:00 PM</span></div><div>${pillsHtml(dayItem.dinner)}</div></div></div>
      `;

      document.getElementById('weeklyMessBody').innerHTML = db.messMenu.map(m => `
        <tr class="${m.day === todayName ? 'table-primary bg-opacity-10' : ''}">
          <td class="fw-semibold">${m.day}${m.day === todayName ? ' <span class="badge bg-primary ms-1">Today</span>' : ''}</td>
          <td><span class="hms-badge hms-badge-plain ${m.category === 'Special' ? 'badge-purple' : m.category === 'Mixed' ? 'badge-warning' : 'badge-success'}">${HMS.escapeHtml(m.category)}</span></td>
          <td class="small">${HMS.escapeHtml(m.breakfast)}</td>
          <td class="small">${HMS.escapeHtml(m.lunch)}</td>
          <td class="small">${HMS.escapeHtml(m.dinner)}</td>
          ${canManage ? `<td class="text-end"><button class="btn-icon btn-icon-sm" data-edit-day="${m.day}"><i class="bi bi-pencil"></i></button></td>` : ''}
        </tr>
      `).join('');

      document.getElementById('messFeedbackList').innerHTML = db.messFeedback.map(f => `
        <div class="d-flex justify-content-between align-items-start gap-3 pb-3 mb-3 border-bottom" style="border-color:var(--border-color)!important;">
          <div>
            <div class="fw-semibold small">${HMS.escapeHtml(f.studentName)} <span class="text-muted">• ${HMS.escapeHtml(f.meal)}</span></div>
            <div class="small text-secondary mt-1">${HMS.escapeHtml(f.comment)}</div>
          </div>
          <div class="text-end text-nowrap">
            <div class="text-warning small">${'★'.repeat(f.rating)}${'☆'.repeat(5 - f.rating)}</div>
            <div class="text-muted" style="font-size:11px;">${HMS.formatDate(f.date)}</div>
          </div>
        </div>
      `).join('') || '<p class="text-muted small mb-0">No feedback submitted yet.</p>';

      document.querySelectorAll('[data-day]').forEach(b => b.addEventListener('click', () => { activeDay = b.dataset.day; render(); }));
      document.querySelectorAll('[data-edit-day]').forEach(b => b.addEventListener('click', () => {
        const m = HMSStore.getDB().messMenu.find(x => x.day === b.dataset.editDay);
        document.getElementById('messModalTitle').textContent = `Edit ${m.day} Menu`;
        document.getElementById('messDayHidden').value = m.day;
        document.getElementById('messCategory').value = m.category;
        document.getElementById('messBreakfast').value = m.breakfast;
        document.getElementById('messLunch').value = m.lunch;
        document.getElementById('messDinner').value = m.dinner;
        messModal.show();
      }));
    }

    document.getElementById('messForm').addEventListener('submit', e => {
      e.preventDefault();
      if (!canManage) { HMS.showToast('Permission denied.', 'danger'); return; }
      const db = HMSStore.getDB();
      const day = document.getElementById('messDayHidden').value;
      const item = db.messMenu.find(m => m.day === day);
      if (item) {
        item.category = document.getElementById('messCategory').value;
        item.breakfast = document.getElementById('messBreakfast').value.trim();
        item.lunch = document.getElementById('messLunch').value.trim();
        item.dinner = document.getElementById('messDinner').value.trim();
        HMSStore.saveDB(db);
        HMSStore.logActivity('bi-cup-hot', 'info', `Updated ${day} mess menu`);
        HMS.showToast(`${day} menu updated.`, 'success');
      }
      messModal.hide();
      render();
    });

    document.getElementById('openFeedbackBtn').addEventListener('click', () => fbModal.show());
    document.getElementById('feedbackForm').addEventListener('submit', e => {
      e.preventDefault();
      const db = HMSStore.getDB();
      db.messFeedback.unshift({
        id: 'FB-' + Date.now(),
        studentId: user.id,
        studentName: user.name,
        meal: document.getElementById('fbMeal').value,
        rating: Number(document.getElementById('fbRating').value),
        comment: document.getElementById('fbComment').value.trim(),
        date: new Date().toISOString().split('T')[0]
      });
      HMSStore.saveDB(db);
      document.getElementById('feedbackForm').reset();
      fbModal.hide();
      HMS.showToast('Thank you for your mess feedback!', 'success');
      render();
    });

    render();
  }

  /* --------------------------------------------------------------------------
     4. FEES & PAYMENT MANAGEMENT
     -------------------------------------------------------------------------- */
  function initFeesPage() {
    const user = HMS.initAppShell({
      pageKey: 'fees',
      title: 'Fees & Payments',
      breadcrumb: 'Hostel Management / Fees',
      allowedRoles: ['admin', 'warden', 'student']
    });
    if (!user) return;

    const canManage = HMSAuth.hasPermission('manage_fees');
    const content = document.getElementById('hmsPageContent');

    content.innerHTML = `
      <div class="hms-page-header">
        <div>
          <h2 class="hms-page-title">${canManage ? 'Fees & Payment Management' : 'My Hostel Fees & Receipts'}</h2>
          <p class="hms-page-desc">${canManage ? 'Track monthly hostel fees, record payments, generate receipts, and export fee reports.' : 'Read-only view of your personal fee details, payment history, and printable receipts.'}</p>
        </div>
        <div class="d-flex gap-2 flex-wrap">
          ${canManage ? `
            <button class="btn btn-outline-secondary btn-sm" id="exportFeesBtn"><i class="bi bi-download"></i> Fee Report CSV</button>
            <button class="btn btn-primary btn-sm" id="addFeeBtn"><i class="bi bi-plus-lg"></i> Add Fee Invoice</button>
          ` : `<span class="hms-badge hms-badge-plain badge-info"><i class="bi bi-lock-fill me-1"></i>View Only</span>`}
        </div>
      </div>

      <div class="row g-3 mb-4" id="feeSummaryRow"></div>

      <div class="hms-card">
        <div class="hms-card-header">
          <div class="hms-toolbar w-100">
            <div class="hms-search-box"><i class="bi bi-search"></i><input type="text" class="form-control" id="feeSearch" placeholder="Search invoice ID, student, or month..."></div>
            <select class="form-select form-select-sm" style="width:auto;" id="feeStatusFilter">
              <option value="">All Status</option><option>Paid</option><option>Partial</option><option>Pending</option><option>Overdue</option>
            </select>
          </div>
        </div>
        <div class="hms-table-wrap">
          <table class="hms-table">
            <thead><tr><th>Invoice</th><th>Student</th><th>Month</th><th>Total Fee</th><th>Paid</th><th>Due Date</th><th>Status</th><th class="text-end">Actions</th></tr></thead>
            <tbody id="feesTableBody"></tbody>
          </table>
        </div>
      </div>

      <!-- Add Invoice Modal -->
      <div class="modal fade" id="addFeeModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header"><h5 class="modal-title fw-bold">Create Fee Invoice</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="addFeeForm">
              <div class="modal-body">
                <div class="mb-3"><label class="form-label">Student *</label><select class="form-select" id="newFeeStu" required></select></div>
                <div class="row g-3">
                  <div class="col-md-6"><label class="form-label">Month *</label><input type="text" class="form-control" id="newFeeMonth" value="January 2027" required></div>
                  <div class="col-md-6"><label class="form-label">Amount (₹) *</label><input type="number" class="form-control" id="newFeeAmt" value="9500" required></div>
                  <div class="col-md-6"><label class="form-label">Due Date *</label><input type="date" class="form-control" id="newFeeDue" required></div>
                  <div class="col-md-6"><label class="form-label">Status</label><select class="form-select" id="newFeeStatus"><option>Pending</option><option>Paid</option></select></div>
                </div>
              </div>
              <div class="modal-footer"><button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary">Create Invoice</button></div>
            </form>
          </div>
        </div>
      </div>

      <!-- Record Payment Modal -->
      <div class="modal fade" id="payModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header"><h5 class="modal-title fw-bold">Record Payment</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="payForm">
              <div class="modal-body">
                <input type="hidden" id="payFeeId">
                <div class="mb-3"><label class="form-label">Amount Received (₹) *</label><input type="number" class="form-control" id="payAmt" required></div>
                <div class="mb-3"><label class="form-label">Payment Method *</label><select class="form-select" id="payMethod"><option>UPI</option><option>Card</option><option>Net Banking</option><option>Bank Transfer</option><option>Cash</option></select></div>
                <div class="mb-3"><label class="form-label">Transaction ID</label><input type="text" class="form-control" id="payTxn" placeholder="Auto-generated if blank"></div>
              </div>
              <div class="modal-footer"><button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-success"><i class="bi bi-check-lg"></i> Mark Paid</button></div>
            </form>
          </div>
        </div>
      </div>

      <!-- Printable Receipt Modal -->
      <div class="modal fade" id="receiptModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered modal-lg">
          <div class="modal-content">
            <div class="modal-header no-print"><h5 class="modal-title fw-bold">Payment Receipt</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <div class="modal-body" id="receiptBody"></div>
            <div class="modal-footer no-print">
              <button type="button" class="btn btn-outline-secondary btn-sm" onclick="window.print()"><i class="bi bi-printer"></i> Print Receipt</button>
              <button type="button" class="btn btn-primary btn-sm" data-bs-dismiss="modal">Close</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const addFeeModal = new bootstrap.Modal(document.getElementById('addFeeModal'));
    const payModal = new bootstrap.Modal(document.getElementById('payModal'));
    const receiptModal = new bootstrap.Modal(document.getElementById('receiptModal'));

    function render() {
      const db = HMSStore.getDB();
      const q = document.getElementById('feeSearch').value.trim().toLowerCase();
      const stF = document.getElementById('feeStatusFilter').value;

      let list = db.fees;
      if (!canManage) {
        const myId = user.linkedId || user.id;
        list = list.filter(f => f.studentId === myId);
      }

      const totalBilled = list.reduce((s, f) => s + Number(f.amount), 0);
      const totalPaid = list.reduce((s, f) => s + Number(f.paidAmount), 0);
      const pendingAmt = Math.max(0, totalBilled - totalPaid);

      document.getElementById('feeSummaryRow').innerHTML = `
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Total Billed</div><div class="hms-kpi-value">${HMS.formatCurrency(totalBilled)}</div></div></div>
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Paid Fees</div><div class="hms-kpi-value text-success">${HMS.formatCurrency(totalPaid)}</div></div></div>
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Pending Balance</div><div class="hms-kpi-value text-danger">${HMS.formatCurrency(pendingAmt)}</div></div></div>
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Unpaid Invoices</div><div class="hms-kpi-value text-warning">${list.filter(x => x.status !== 'Paid').length}</div></div></div>
      `;

      const filtered = list.filter(f => {
        const stu = db.students.find(s => s.id === f.studentId) || { name: f.studentId };
        const mq = !q || [f.id, stu.name, f.studentId, f.month].some(v => (v || '').toLowerCase().includes(q));
        return mq && (!stF || f.status === stF);
      });

      const tbody = document.getElementById('feesTableBody');
      tbody.innerHTML = filtered.map(f => {
        const stu = db.students.find(s => s.id === f.studentId) || { name: f.studentId, roomNumber: '—' };
        return `
          <tr>
            <td class="fw-semibold tabular-nums">${f.id}</td>
            <td><div class="fw-semibold">${HMS.escapeHtml(stu.name)}</div><div class="small text-muted">${HMS.escapeHtml(stu.roomNumber)}</div></td>
            <td>${HMS.escapeHtml(f.month)}</td>
            <td class="tabular-nums fw-medium">${HMS.formatCurrency(f.amount)}</td>
            <td class="tabular-nums text-success fw-semibold">${HMS.formatCurrency(f.paidAmount)}</td>
            <td class="small">${HMS.formatDate(f.dueDate)}</td>
            <td>${HMS.statusBadge(f.status)}</td>
            <td class="text-end text-nowrap">
              <button class="btn btn-soft-primary btn-sm me-1" data-rcpt="${f.id}"><i class="bi bi-receipt"></i> Receipt</button>
              ${canManage && f.status !== 'Paid' ? `<button class="btn btn-soft-success btn-sm" data-pay="${f.id}"><i class="bi bi-cash"></i> Pay</button>` : ''}
            </td>
          </tr>
        `;
      }).join('') || '<tr><td colspan="8" class="text-center text-muted py-4">No fee records found.</td></tr>';

      tbody.querySelectorAll('[data-rcpt]').forEach(b => b.addEventListener('click', () => showReceipt(b.dataset.rcpt)));
      tbody.querySelectorAll('[data-pay]').forEach(b => b.addEventListener('click', () => {
        const fee = HMSStore.getDB().fees.find(x => x.id === b.dataset.pay);
        document.getElementById('payFeeId').value = fee.id;
        document.getElementById('payAmt').value = Math.max(0, fee.amount - fee.paidAmount);
        payModal.show();
      }));
    }

    function showReceipt(feeId) {
      const db = HMSStore.getDB();
      const f = db.fees.find(x => x.id === feeId);
      if (!f) return;
      const stu = db.students.find(s => s.id === f.studentId) || { name: f.studentId, roomNumber: '—', course: '' };
      document.getElementById('receiptBody').innerHTML = `
        <div class="receipt-sheet print-only-area">
          <div class="receipt-header">
            <div>
              <h4 class="fw-bold mb-0 text-primary">${HMS.escapeHtml(db.meta.institution)}</h4>
              <div class="small text-muted">${HMS.escapeHtml(db.meta.hostelName)} • Fee Receipt</div>
            </div>
            <div class="text-end">
              ${f.status === 'Paid' ? `<div class="receipt-stamp">PAID</div>` : HMS.statusBadge(f.status)}
              <div class="small text-muted mt-1">Invoice: <strong>${f.id}</strong></div>
            </div>
          </div>
          <div class="row g-3 small mb-4">
            <div class="col-6"><div class="text-muted">Student Name</div><div class="fw-bold">${HMS.escapeHtml(stu.name)}</div></div>
            <div class="col-6 text-end"><div class="text-muted">Student ID / Room</div><div class="fw-bold">${HMS.escapeHtml(stu.id || f.studentId)} • ${HMS.escapeHtml(stu.roomNumber)}</div></div>
            <div class="col-6"><div class="text-muted">Billing Month</div><div class="fw-semibold">${HMS.escapeHtml(f.month)}</div></div>
            <div class="col-6 text-end"><div class="text-muted">Payment Date</div><div class="fw-semibold">${f.paidDate ? HMS.formatDate(f.paidDate) : 'Pending'}</div></div>
            <div class="col-6"><div class="text-muted">Payment Method</div><div class="fw-semibold">${HMS.escapeHtml(f.method)}</div></div>
            <div class="col-6 text-end"><div class="text-muted">Transaction ID</div><div class="fw-semibold tabular-nums">${HMS.escapeHtml(f.txnId)}</div></div>
          </div>
          <table class="table table-bordered small mb-0">
            <thead><tr><th>Description</th><th class="text-end">Amount</th></tr></thead>
            <tbody>
              <tr><td>Monthly Hostel & Mess Fee (${HMS.escapeHtml(f.month)})</td><td class="text-end tabular-nums">${HMS.formatCurrency(f.amount)}</td></tr>
              <tr><td class="fw-bold">Amount Paid</td><td class="text-end fw-bold text-success tabular-nums">${HMS.formatCurrency(f.paidAmount)}</td></tr>
              <tr><td class="fw-bold">Balance Due</td><td class="text-end fw-bold text-danger tabular-nums">${HMS.formatCurrency(Math.max(0, f.amount - f.paidAmount))}</td></tr>
            </tbody>
          </table>
        </div>
      `;
      receiptModal.show();
    }

    if (canManage) {
      document.getElementById('addFeeBtn').addEventListener('click', () => {
        const db = HMSStore.getDB();
        document.getElementById('newFeeStu').innerHTML = db.students.map(s => `<option value="${s.id}">${HMS.escapeHtml(s.name)} (${HMS.escapeHtml(s.roomNumber || 'Unassigned')})</option>`).join('');
        document.getElementById('newFeeDue').value = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];
        addFeeModal.show();
      });

      document.getElementById('addFeeForm').addEventListener('submit', e => {
        e.preventDefault();
        const db = HMSStore.getDB();
        const amt = Number(document.getElementById('newFeeAmt').value);
        const st = document.getElementById('newFeeStatus').value;
        db.fees.unshift({
          id: 'FEE-2026-' + Date.now().toString().slice(-7),
          studentId: document.getElementById('newFeeStu').value,
          month: document.getElementById('newFeeMonth').value.trim(),
          amount: amt,
          paidAmount: st === 'Paid' ? amt : 0,
          dueDate: document.getElementById('newFeeDue').value,
          paidDate: st === 'Paid' ? new Date().toISOString().split('T')[0] : '',
          method: st === 'Paid' ? 'Cash' : '-',
          txnId: st === 'Paid' ? 'CSH' + Date.now().toString().slice(-6) : '-',
          status: st
        });
        HMSStore.saveDB(db);
        addFeeModal.hide();
        HMS.showToast('Fee invoice created.', 'success');
        render();
      });

      document.getElementById('payForm').addEventListener('submit', e => {
        e.preventDefault();
        const db = HMSStore.getDB();
        const id = document.getElementById('payFeeId').value;
        const f = db.fees.find(x => x.id === id);
        if (!f) return;
        const addAmt = Number(document.getElementById('payAmt').value);
        f.paidAmount = Math.min(f.amount, Number(f.paidAmount) + addAmt);
        f.status = f.paidAmount >= f.amount ? 'Paid' : 'Partial';
        f.paidDate = new Date().toISOString().split('T')[0];
        f.method = document.getElementById('payMethod').value;
        f.txnId = document.getElementById('payTxn').value.trim() || ('TXN' + Date.now().toString().slice(-7));
        HMSStore.saveDB(db);
        HMSStore.logActivity('bi-cash-coin', 'green', `Payment of ${HMS.formatCurrency(addAmt)} recorded for ${f.id}`);
        HMS.showToast('Payment recorded successfully!', 'success');
        payModal.hide();
        render();
      });

      document.getElementById('exportFeesBtn').addEventListener('click', () => {
        const db = HMSStore.getDB();
        HMS.exportCSV('sistec-fees-report.csv', ['Invoice', 'Student ID', 'Month', 'Amount', 'Paid', 'Due Date', 'Status'],
          db.fees.map(f => [f.id, f.studentId, f.month, f.amount, f.paidAmount, f.dueDate, f.status]));
      });
    }

    document.getElementById('feeSearch').addEventListener('input', render);
    document.getElementById('feeStatusFilter').addEventListener('change', render);
    render();
  }

  /* --------------------------------------------------------------------------
     5. GATE PASS MANAGEMENT
     -------------------------------------------------------------------------- */
  function initGatePassPage() {
    const user = HMS.initAppShell({
      pageKey: 'gatepass',
      title: 'Gate Pass Management',
      breadcrumb: 'Requests / Gate Passes',
      allowedRoles: ['admin', 'warden', 'student']
    });
    if (!user) return;

    const canApprove = HMSAuth.hasPermission('approve_gatepass');
    const isStudent = user.role === 'student';
    let filterStatus = 'All';
    const content = document.getElementById('hmsPageContent');

    content.innerHTML = `
      <div class="hms-page-header">
        <div>
          <h2 class="hms-page-title">${isStudent ? 'My Gate Pass Requests' : 'Gate Pass Approvals'}</h2>
          <p class="hms-page-desc">${isStudent ? 'Submit outstation/day leave requests and track approval status.' : 'Review, approve, or reject student gate pass requests.'}</p>
        </div>
        ${isStudent ? `<button class="btn btn-primary btn-sm" id="applyGpBtn"><i class="bi bi-plus-lg"></i> Apply for Gate Pass</button>` : ''}
      </div>

      <div class="hms-tabs" id="gpTabs">
        <button class="hms-tab-btn active" data-st="All">All Requests</button>
        <button class="hms-tab-btn" data-st="Pending">Pending</button>
        <button class="hms-tab-btn" data-st="Approved">Approved</button>
        <button class="hms-tab-btn" data-st="Rejected">Rejected</button>
      </div>

      <div class="hms-card">
        <div class="hms-table-wrap">
          <table class="hms-table">
            <thead><tr><th>Pass ID</th>${!isStudent ? '<th>Student</th>' : ''}<th>Reason & Destination</th><th>Departure</th><th>Expected Return</th><th>Status</th>${canApprove ? '<th class="text-end">Action</th>' : '<th>Reviewed By</th>'}</tr></thead>
            <tbody id="gpTableBody"></tbody>
          </table>
        </div>
      </div>

      <div class="modal fade" id="gpModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header"><h5 class="modal-title fw-bold">Apply for Gate Pass</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="gpForm">
              <div class="modal-body">
                <div class="mb-3"><label class="form-label">Destination *</label><input type="text" class="form-control" id="gpDest" required placeholder="e.g. City Hospital / Home Town"></div>
                <div class="mb-3"><label class="form-label">Reason for Leaving *</label><textarea class="form-control" rows="2" id="gpReason" required placeholder="Describe purpose of leave"></textarea></div>
                <div class="row g-3">
                  <div class="col-md-6"><label class="form-label">Departure Date & Time *</label><input type="datetime-local" class="form-control" id="gpDep" required></div>
                  <div class="col-md-6"><label class="form-label">Expected Return *</label><input type="datetime-local" class="form-control" id="gpRet" required></div>
                </div>
              </div>
              <div class="modal-footer"><button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary">Submit Request</button></div>
            </form>
          </div>
        </div>
      </div>
    `;

    const gpModal = new bootstrap.Modal(document.getElementById('gpModal'));

    function render() {
      const db = HMSStore.getDB();
      let list = isStudent ? db.gatepasses.filter(g => g.studentId === (user.linkedId || user.id)) : db.gatepasses;
      if (filterStatus !== 'All') list = list.filter(g => g.status === filterStatus);

      const tbody = document.getElementById('gpTableBody');
      tbody.innerHTML = list.map(g => {
        const stu = db.students.find(s => s.id === g.studentId) || { name: g.studentId, roomNumber: '—' };
        return `
          <tr>
            <td class="fw-semibold tabular-nums">${g.id}</td>
            ${!isStudent ? `<td><div class="fw-semibold">${HMS.escapeHtml(stu.name)}</div><div class="small text-muted">${HMS.escapeHtml(stu.roomNumber)}</div></td>` : ''}
            <td><div>${HMS.escapeHtml(g.reason)}</div><div class="small text-muted"><i class="bi bi-geo-alt"></i> ${HMS.escapeHtml(g.destination)}</div></td>
            <td class="small">${HMS.formatDateTime(g.departure)}</td>
            <td class="small">${HMS.formatDateTime(g.expectedReturn)}</td>
            <td>${HMS.statusBadge(g.status)}</td>
            ${canApprove ? `
              <td class="text-end text-nowrap">
                ${g.status === 'Pending' ? `
                  <button class="btn btn-soft-success btn-sm me-1" data-act="Approved" data-id="${g.id}"><i class="bi bi-check-lg"></i> Approve</button>
                  <button class="btn btn-soft-danger btn-sm" data-act="Rejected" data-id="${g.id}"><i class="bi bi-x-lg"></i> Reject</button>
                ` : `<span class="small text-muted">${HMS.escapeHtml(g.reviewedBy || 'Reviewed')}</span>`}
              </td>
            ` : `<td class="small text-muted">${HMS.escapeHtml(g.reviewedBy || 'Awaiting review')}</td>`}
          </tr>
        `;
      }).join('') || `<tr><td colspan="7" class="text-center text-muted py-4">No gate pass requests found.</td></tr>`;

      tbody.querySelectorAll('[data-act]').forEach(btn => btn.addEventListener('click', () => {
        const db = HMSStore.getDB();
        const gp = db.gatepasses.find(x => x.id === btn.dataset.id);
        if (!gp) return;
        gp.status = btn.dataset.act;
        gp.reviewedBy = user.name;
        HMSStore.saveDB(db);
        HMS.showToast(`Gate pass ${gp.id} ${gp.status.toLowerCase()}.`, gp.status === 'Approved' ? 'success' : 'warning');
        render();
      }));
    }

    content.querySelectorAll('#gpTabs .hms-tab-btn').forEach(btn => btn.addEventListener('click', () => {
      content.querySelectorAll('#gpTabs .hms-tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      filterStatus = btn.dataset.st;
      render();
    }));

    if (isStudent) {
      document.getElementById('applyGpBtn').addEventListener('click', () => gpModal.show());
      document.getElementById('gpForm').addEventListener('submit', e => {
        e.preventDefault();
        const db = HMSStore.getDB();
        const id = 'GP-2026-' + Date.now().toString().slice(-7);
        db.gatepasses.unshift({
          id,
          studentId: user.linkedId || user.id,
          destination: document.getElementById('gpDest').value.trim(),
          reason: document.getElementById('gpReason').value.trim(),
          departure: document.getElementById('gpDep').value,
          expectedReturn: document.getElementById('gpRet').value,
          status: 'Pending',
          reviewedBy: '',
          appliedOn: new Date().toISOString().split('T')[0]
        });
        HMSStore.saveDB(db);
        document.getElementById('gpForm').reset();
        gpModal.hide();
        HMS.showToast(`Gate pass ${id} submitted!`, 'success');
        render();
      });
      if (new URLSearchParams(window.location.search).get('action') === 'new') gpModal.show();
    }

    render();
  }

  /* --------------------------------------------------------------------------
     6. STAFF MANAGEMENT
     -------------------------------------------------------------------------- */
  function initStaffPage() {
    const user = HMS.initAppShell({
      pageKey: 'staff',
      title: 'Staff Management',
      breadcrumb: 'Administration / Staff Directory',
      allowedRoles: ['admin', 'warden']
    });
    if (!user) return;

    const canManage = HMSAuth.hasPermission('manage_staff');
    const content = document.getElementById('hmsPageContent');

    content.innerHTML = `
      <div class="hms-page-header">
        <div>
          <h2 class="hms-page-title">Hostel Staff & Attendance</h2>
          <p class="hms-page-desc">Manage staff profiles, departments, shifts, salaries, and daily attendance.</p>
        </div>
        ${canManage ? `<button class="btn btn-primary btn-sm" id="addStaffBtn"><i class="bi bi-person-plus-fill"></i> Add Staff</button>` : ''}
      </div>

      <div class="row g-3 mb-4" id="staffSummaryRow"></div>

      <div class="hms-card">
        <div class="hms-card-header">
          <div class="hms-search-box"><i class="bi bi-search"></i><input type="text" class="form-control" id="staffSearch" placeholder="Search staff name, ID, designation, department..."></div>
        </div>
        <div class="hms-table-wrap">
          <table class="hms-table">
            <thead><tr><th>Staff Member</th><th>Department</th><th>Contact</th><th>Shift</th><th>Salary / Mo</th><th>Attendance Today</th><th class="text-end">Actions</th></tr></thead>
            <tbody id="staffTableBody"></tbody>
          </table>
        </div>
      </div>

      <div class="modal fade" id="staffModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered modal-lg">
          <div class="modal-content">
            <div class="modal-header"><h5 class="modal-title fw-bold" id="staffModalTitle">Add Staff Member</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="staffForm">
              <div class="modal-body">
                <input type="hidden" id="stfEditId">
                <div class="row g-3">
                  <div class="col-md-4"><label class="form-label">Staff ID *</label><input type="text" class="form-control" id="stfId" required></div>
                  <div class="col-md-8"><label class="form-label">Full Name *</label><input type="text" class="form-control" id="stfName" required></div>
                  <div class="col-md-6"><label class="form-label">Designation *</label><input type="text" class="form-control" id="stfDesig" required></div>
                  <div class="col-md-6"><label class="form-label">Department *</label><select class="form-select" id="stfDept"><option>Facilities & Mess</option><option>Mess & Catering</option><option>Campus Security</option><option>Maintenance</option><option>Housekeeping</option></select></div>
                  <div class="col-md-6"><label class="form-label">Contact Number *</label><input type="tel" class="form-control" id="stfPhone" required></div>
                  <div class="col-md-6"><label class="form-label">Email *</label><input type="email" class="form-control" id="stfEmail" required></div>
                  <div class="col-md-6"><label class="form-label">Monthly Salary (₹) *</label><input type="number" class="form-control" id="stfSalary" required></div>
                  <div class="col-md-6"><label class="form-label">Shift *</label><input type="text" class="form-control" id="stfShift" value="Day (09:00 - 18:00)" required></div>
                </div>
              </div>
              <div class="modal-footer"><button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary">Save Staff</button></div>
            </form>
          </div>
        </div>
      </div>
    `;

    const staffModal = new bootstrap.Modal(document.getElementById('staffModal'));

    function render() {
      const db = HMSStore.getDB();
      const q = document.getElementById('staffSearch').value.trim().toLowerCase();
      const payroll = db.staff.reduce((s, x) => s + Number(x.salary || 0), 0);
      const present = db.staff.filter(x => x.attendanceToday === 'Present').length;

      document.getElementById('staffSummaryRow').innerHTML = `
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Total Staff</div><div class="hms-kpi-value">${db.staff.length}</div></div></div>
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Present Today</div><div class="hms-kpi-value text-success">${present}</div></div></div>
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Absent Today</div><div class="hms-kpi-value text-danger">${db.staff.length - present}</div></div></div>
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Monthly Payroll</div><div class="hms-kpi-value text-primary">${HMS.formatCurrency(payroll)}</div></div></div>
      `;

      const filtered = db.staff.filter(s => !q || [s.id, s.name, s.designation, s.department, s.email].some(v => (v || '').toLowerCase().includes(q)));
      const tbody = document.getElementById('staffTableBody');
      tbody.innerHTML = filtered.map(s => `
        <tr>
          <td><div class="d-flex align-items-center gap-2"><div class="hms-avatar">${HMS.escapeHtml(HMS.getInitials(s.name))}</div><div><div class="fw-semibold">${HMS.escapeHtml(s.name)}</div><div class="small text-muted">${s.id} • ${HMS.escapeHtml(s.designation)}</div></div></div></td>
          <td>${HMS.escapeHtml(s.department)}</td>
          <td><div class="small">${HMS.escapeHtml(s.phone)}</div><div class="small text-muted">${HMS.escapeHtml(s.email)}</div></td>
          <td class="small">${HMS.escapeHtml(s.shift)}</td>
          <td class="fw-semibold tabular-nums">${HMS.formatCurrency(s.salary)}</td>
          <td>
            <div class="att-toggle-group">
              <button class="att-btn ${s.attendanceToday === 'Present' ? 'active-p' : ''}" data-stf-att="Present" data-id="${s.id}">P</button>
              <button class="att-btn ${s.attendanceToday === 'Absent' ? 'active-a' : ''}" data-stf-att="Absent" data-id="${s.id}">A</button>
              <button class="att-btn ${s.attendanceToday === 'Leave' ? 'active-l' : ''}" data-stf-att="Leave" data-id="${s.id}">L</button>
            </div>
          </td>
          <td class="text-end text-nowrap">
            <button class="btn-icon btn-icon-sm me-1" data-stf-edit="${s.id}"><i class="bi bi-pencil"></i></button>
            <button class="btn-icon btn-icon-sm text-danger" data-stf-del="${s.id}"><i class="bi bi-trash"></i></button>
          </td>
        </tr>
      `).join('');

      tbody.querySelectorAll('[data-stf-att]').forEach(b => b.addEventListener('click', () => {
        const db = HMSStore.getDB();
        const item = db.staff.find(x => x.id === b.dataset.id);
        if (item) { item.attendanceToday = b.dataset.stfAtt; HMSStore.saveDB(db); render(); HMS.showToast(`${item.name} marked ${item.attendanceToday}.`, 'info'); }
      }));

      tbody.querySelectorAll('[data-stf-edit]').forEach(b => b.addEventListener('click', () => {
        const item = HMSStore.getDB().staff.find(x => x.id === b.dataset.stfEdit);
        document.getElementById('staffModalTitle').textContent = `Edit Staff — ${item.name}`;
        document.getElementById('stfEditId').value = item.id;
        document.getElementById('stfId').value = item.id;
        document.getElementById('stfId').readOnly = true;
        document.getElementById('stfName').value = item.name;
        document.getElementById('stfDesig').value = item.designation;
        document.getElementById('stfDept').value = item.department;
        document.getElementById('stfPhone').value = item.phone;
        document.getElementById('stfEmail').value = item.email;
        document.getElementById('stfSalary').value = item.salary;
        document.getElementById('stfShift').value = item.shift;
        staffModal.show();
      }));

      tbody.querySelectorAll('[data-stf-del]').forEach(b => b.addEventListener('click', async () => {
        const db = HMSStore.getDB();
        const item = db.staff.find(x => x.id === b.dataset.stfDel);
        if (!item) return;
        const ok = await HMS.confirmAction('Delete Staff', `Remove ${item.name} from staff directory?`, 'Delete', 'danger');
        if (!ok) return;
        db.staff = db.staff.filter(x => x.id !== item.id);
        HMSStore.saveDB(db);
        render();
        HMS.showToast(`${item.name} removed.`, 'success');
      }));
    }

    document.getElementById('addStaffBtn').addEventListener('click', () => {
      const db = HMSStore.getDB();
      document.getElementById('staffForm').reset();
      document.getElementById('stfEditId').value = '';
      document.getElementById('stfId').value = HMS.nextId('STF-', db.staff);
      document.getElementById('stfId').readOnly = false;
      document.getElementById('staffModalTitle').textContent = 'Add Staff Member';
      staffModal.show();
    });

    document.getElementById('staffForm').addEventListener('submit', e => {
      e.preventDefault();
      const db = HMSStore.getDB();
      const editId = document.getElementById('stfEditId').value;
      const rec = {
        id: document.getElementById('stfId').value.trim(),
        name: document.getElementById('stfName').value.trim(),
        designation: document.getElementById('stfDesig').value.trim(),
        department: document.getElementById('stfDept').value,
        phone: document.getElementById('stfPhone').value.trim(),
        email: document.getElementById('stfEmail').value.trim(),
        salary: Number(document.getElementById('stfSalary').value),
        shift: document.getElementById('stfShift').value.trim(),
        joined: new Date().toISOString().split('T')[0],
        status: 'Active',
        attendanceToday: 'Present'
      };
      if (editId) {
        const i = db.staff.findIndex(x => x.id === editId);
        if (i >= 0) { rec.joined = db.staff[i].joined; rec.attendanceToday = db.staff[i].attendanceToday; db.staff[i] = rec; }
        HMS.showToast('Staff profile updated.', 'success');
      } else {
        db.staff.push(rec);
        HMS.showToast('New staff member added.', 'success');
      }
      HMSStore.saveDB(db);
      staffModal.hide();
      render();
    });

    document.getElementById('staffSearch').addEventListener('input', render);
    render();
  }

  /* --------------------------------------------------------------------------
     7. COMPLAINT MANAGEMENT
     -------------------------------------------------------------------------- */
  function initComplaintsPage() {
    const user = HMS.initAppShell({
      pageKey: 'complaints',
      title: 'Complaint Management',
      breadcrumb: 'Requests / Complaints',
      allowedRoles: ['admin', 'warden', 'student', 'staff']
    });
    if (!user) return;

    const isStudent = user.role === 'student';
    const canManage = HMSAuth.hasPermission('manage_complaints') || HMSAuth.hasPermission('update_complaint_status');
    let statusFilter = 'All';
    const content = document.getElementById('hmsPageContent');

    content.innerHTML = `
      <div class="hms-page-header">
        <div>
          <h2 class="hms-page-title">${isStudent ? 'My Complaints & Tickets' : 'Complaint & Maintenance Queue'}</h2>
          <p class="hms-page-desc">${isStudent ? 'Submit room or mess issues and track resolution progress.' : 'Assign staff, update ticket status, and log resolution notes.'}</p>
        </div>
        ${isStudent ? `<button class="btn btn-primary btn-sm" id="addCmpBtn"><i class="bi bi-plus-lg"></i> Submit Complaint</button>` : ''}
      </div>

      <div class="hms-tabs" id="cmpTabs">
        <button class="hms-tab-btn active" data-st="All">All</button>
        <button class="hms-tab-btn" data-st="Pending">Pending</button>
        <button class="hms-tab-btn" data-st="In Progress">In Progress</button>
        <button class="hms-tab-btn" data-st="Resolved">Resolved</button>
      </div>

      <div class="row g-3" id="complaintsList"></div>

      <!-- Submit Complaint Modal (Student) -->
      <div class="modal fade" id="cmpModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header"><h5 class="modal-title fw-bold">Submit Complaint</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="cmpForm">
              <div class="modal-body">
                <div class="row g-3">
                  <div class="col-md-6"><label class="form-label">Category *</label><select class="form-select" id="cmpCat"><option>Electrical</option><option>Plumbing</option><option>Internet / Wi-Fi</option><option>Cleanliness</option><option>Mess / Food</option><option>Furniture</option></select></div>
                  <div class="col-md-6"><label class="form-label">Priority</label><select class="form-select" id="cmpPri"><option>Medium</option><option>High</option><option>Low</option></select></div>
                  <div class="col-12"><label class="form-label">Subject *</label><input type="text" class="form-control" id="cmpSub" required placeholder="Short summary of issue"></div>
                  <div class="col-12"><label class="form-label">Description *</label><textarea class="form-control" rows="3" id="cmpDesc" required placeholder="Provide details so staff can resolve faster..."></textarea></div>
                </div>
              </div>
              <div class="modal-footer"><button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary">Submit Ticket</button></div>
            </form>
          </div>
        </div>
      </div>

      <!-- Update Ticket Modal (Admin / Warden / Staff) -->
      <div class="modal fade" id="cmpUpdateModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header"><h5 class="modal-title fw-bold">Update Complaint Status</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="cmpUpdateForm">
              <div class="modal-body">
                <input type="hidden" id="updCmpId">
                <div class="mb-3"><label class="form-label">Status</label><select class="form-select" id="updCmpStatus"><option>Pending</option><option>In Progress</option><option>Resolved</option></select></div>
                <div class="mb-3"><label class="form-label">Assigned To</label><select class="form-select" id="updCmpAssign"></select></div>
                <div class="mb-3"><label class="form-label">Resolution / Progress Note</label><textarea class="form-control" rows="3" id="updCmpNote"></textarea></div>
              </div>
              <div class="modal-footer"><button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary">Update Ticket</button></div>
            </form>
          </div>
        </div>
      </div>
    `;

    const cmpModal = new bootstrap.Modal(document.getElementById('cmpModal'));
    const updModal = new bootstrap.Modal(document.getElementById('cmpUpdateModal'));

    function render() {
      const db = HMSStore.getDB();
      let list = isStudent ? db.complaints.filter(c => c.studentId === (user.linkedId || user.id)) : db.complaints;
      if (statusFilter !== 'All') list = list.filter(c => c.status === statusFilter);

      const container = document.getElementById('complaintsList');
      container.innerHTML = list.map(c => `
        <div class="col-md-6">
          <div class="hms-card h-100">
            <div class="hms-card-body d-flex flex-column gap-2">
              <div class="d-flex justify-content-between align-items-start gap-2">
                <div>
                  <span class="small text-muted fw-semibold">${c.id} • Room ${HMS.escapeHtml(c.room)} • ${HMS.escapeHtml(c.category)}</span>
                  <h5 class="fw-bold fs-6 mb-0 mt-1">${HMS.escapeHtml(c.subject)}</h5>
                </div>
                ${HMS.statusBadge(c.status)}
              </div>
              <p class="small text-secondary mb-1">${HMS.escapeHtml(c.description)}</p>
              ${c.resolutionNote ? `<div class="p-2 rounded small" style="background:var(--hms-blue-soft); color:var(--hms-blue);"><i class="bi bi-chat-left-text me-1"></i>${HMS.escapeHtml(c.resolutionNote)}</div>` : ''}
              <div class="d-flex justify-content-between align-items-center pt-2 mt-auto border-top small" style="border-color:var(--border-color)!important;">
                <div>${HMS.statusBadge(c.priority)} <span class="text-muted ms-2">Assigned: ${HMS.escapeHtml(c.assignedTo)}</span></div>
                ${canManage ? `<button class="btn btn-soft-primary btn-sm" data-upd="${c.id}"><i class="bi bi-pencil-square"></i> Update</button>` : `<span class="text-muted">${HMS.formatDate(c.date)}</span>`}
              </div>
            </div>
          </div>
        </div>
      `).join('') || `<div class="col-12"><div class="hms-card"><div class="hms-empty"><p class="mb-0">No complaints found in this view.</p></div></div></div>`;

      container.querySelectorAll('[data-upd]').forEach(b => b.addEventListener('click', () => {
        const db = HMSStore.getDB();
        const c = db.complaints.find(x => x.id === b.dataset.upd);
        document.getElementById('updCmpId').value = c.id;
        document.getElementById('updCmpStatus').value = c.status;
        document.getElementById('updCmpNote').value = c.resolutionNote || '';
        document.getElementById('updCmpAssign').innerHTML = `<option>Unassigned</option>` + db.staff.map(s => `<option ${s.name === c.assignedTo ? 'selected' : ''}>${HMS.escapeHtml(s.name)}</option>`).join('');
        updModal.show();
      }));
    }

    content.querySelectorAll('#cmpTabs .hms-tab-btn').forEach(b => b.addEventListener('click', () => {
      content.querySelectorAll('#cmpTabs .hms-tab-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      statusFilter = b.dataset.st;
      render();
    }));

    if (isStudent) {
      document.getElementById('addCmpBtn').addEventListener('click', () => cmpModal.show());
      document.getElementById('cmpForm').addEventListener('submit', e => {
        e.preventDefault();
        const db = HMSStore.getDB();
        const stu = db.students.find(s => s.id === (user.linkedId || user.id)) || { roomNumber: '—' };
        db.complaints.unshift({
          id: 'CMP-2026-' + Date.now().toString().slice(-7),
          studentId: user.linkedId || user.id,
          room: stu.roomNumber || '—',
          category: document.getElementById('cmpCat').value,
          priority: document.getElementById('cmpPri').value,
          subject: document.getElementById('cmpSub').value.trim(),
          description: document.getElementById('cmpDesc').value.trim(),
          status: 'Pending',
          assignedTo: 'Unassigned',
          date: new Date().toISOString().split('T')[0],
          resolutionNote: ''
        });
        HMSStore.saveDB(db);
        document.getElementById('cmpForm').reset();
        cmpModal.hide();
        HMS.showToast('Complaint ticket submitted!', 'success');
        render();
      });
      if (new URLSearchParams(window.location.search).get('action') === 'new') cmpModal.show();
    }

    document.getElementById('cmpUpdateForm').addEventListener('submit', e => {
      e.preventDefault();
      const db = HMSStore.getDB();
      const c = db.complaints.find(x => x.id === document.getElementById('updCmpId').value);
      if (c) {
        c.status = document.getElementById('updCmpStatus').value;
        c.assignedTo = document.getElementById('updCmpAssign').value;
        c.resolutionNote = document.getElementById('updCmpNote').value.trim();
        HMSStore.saveDB(db);
        HMSStore.logActivity('bi-tools', 'info', `Complaint ${c.id} marked ${c.status}`);
        HMS.showToast(`Complaint ${c.id} updated.`, 'success');
      }
      updModal.hide();
      render();
    });

    render();
  }

  /* --------------------------------------------------------------------------
     8. NOTICE BOARD
     -------------------------------------------------------------------------- */
  function initNoticesPage() {
    const user = HMS.initAppShell({
      pageKey: 'notices',
      title: 'Notice Board',
      breadcrumb: 'Campus / Notices',
      allowedRoles: ['admin', 'warden', 'student', 'staff']
    });
    if (!user) return;

    const canManage = HMSAuth.hasPermission('manage_notices');
    const content = document.getElementById('hmsPageContent');

    content.innerHTML = `
      <div class="hms-page-header">
        <div>
          <h2 class="hms-page-title">Hostel Notice Board</h2>
          <p class="hms-page-desc">Important announcements, fee deadlines, maintenance schedules, and campus rules.</p>
        </div>
        ${canManage ? `<button class="btn btn-primary btn-sm" id="addNoticeBtn"><i class="bi bi-plus-lg"></i> Post Notice</button>` : ''}
      </div>

      <div class="d-flex gap-2 flex-wrap mb-3">
        <select class="form-select form-select-sm" style="width:auto;" id="noticeCatFilter">
          <option value="">All Categories</option><option>Fees</option><option>Rules</option><option>Mess</option><option>Maintenance</option><option>General</option>
        </select>
      </div>

      <div class="d-flex flex-column gap-3" id="noticesContainer"></div>

      <div class="modal fade" id="noticeModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header"><h5 class="modal-title fw-bold">Post New Notice</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="noticeForm">
              <div class="modal-body">
                <div class="mb-3"><label class="form-label">Title *</label><input type="text" class="form-control" id="ntcTitle" required></div>
                <div class="row g-3 mb-3">
                  <div class="col-md-6"><label class="form-label">Category</label><select class="form-select" id="ntcCat"><option>General</option><option>Fees</option><option>Rules</option><option>Mess</option><option>Maintenance</option></select></div>
                  <div class="col-md-6"><label class="form-label">Priority</label><select class="form-select" id="ntcPri"><option>Normal</option><option>Urgent</option></select></div>
                </div>
                <div class="mb-3"><label class="form-label">Audience</label><input type="text" class="form-control" id="ntcAud" value="All Residents"></div>
                <div class="mb-3"><label class="form-label">Content *</label><textarea class="form-control" rows="4" id="ntcContent" required></textarea></div>
                <div class="form-check"><input class="form-check-input" type="checkbox" id="ntcPin"><label class="form-check-label small" for="ntcPin">Pin notice to top</label></div>
              </div>
              <div class="modal-footer"><button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary">Publish Notice</button></div>
            </form>
          </div>
        </div>
      </div>
    `;

    const ntcModal = new bootstrap.Modal(document.getElementById('noticeModal'));

    function render() {
      const db = HMSStore.getDB();
      const cat = document.getElementById('noticeCatFilter').value;
      const list = db.notices
        .filter(n => !cat || n.category === cat)
        .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));

      const box = document.getElementById('noticesContainer');
      box.innerHTML = list.map(n => `
        <div class="notice-card ${n.pinned ? 'pinned' : ''} ${n.priority === 'Urgent' ? 'urgent' : ''}">
          <div class="d-flex justify-content-between align-items-start gap-2 flex-wrap mb-2">
            <div>
              <div class="d-flex align-items-center gap-2 flex-wrap mb-1">
                ${n.pinned ? `<span class="badge bg-warning text-dark"><i class="bi bi-pin-angle-fill"></i> Pinned</span>` : ''}
                ${HMS.statusBadge(n.priority)}
                <span class="hms-badge hms-badge-plain badge-neutral">${HMS.escapeHtml(n.category)}</span>
              </div>
              <h5 class="fw-bold mb-0">${HMS.escapeHtml(n.title)}</h5>
            </div>
            ${canManage ? `<button class="btn-icon btn-icon-sm text-danger" data-del-ntc="${n.id}" title="Delete Notice"><i class="bi bi-trash"></i></button>` : ''}
          </div>
          <p class="small text-secondary mb-2">${HMS.escapeHtml(n.content)}</p>
          <div class="small text-muted d-flex gap-3 flex-wrap">
            <span><i class="bi bi-person me-1"></i>${HMS.escapeHtml(n.postedBy)}</span>
            <span><i class="bi bi-people me-1"></i>${HMS.escapeHtml(n.audience)}</span>
            <span><i class="bi bi-calendar me-1"></i>${HMS.formatDate(n.date)}</span>
          </div>
        </div>
      `).join('') || '<div class="hms-card"><div class="hms-empty"><p class="mb-0">No notices in this category.</p></div></div>';

      box.querySelectorAll('[data-del-ntc]').forEach(b => b.addEventListener('click', async () => {
        const ok = await HMS.confirmAction('Delete Notice', 'Remove this notice from the board?', 'Delete', 'danger');
        if (!ok) return;
        const db = HMSStore.getDB();
        db.notices = db.notices.filter(x => x.id !== b.dataset.delNtc);
        HMSStore.saveDB(db);
        render();
        HMS.showToast('Notice deleted.', 'success');
      }));
    }

    document.getElementById('noticeCatFilter').addEventListener('change', render);
    if (canManage) {
      document.getElementById('addNoticeBtn').addEventListener('click', () => ntcModal.show());
      document.getElementById('noticeForm').addEventListener('submit', e => {
        e.preventDefault();
        const db = HMSStore.getDB();
        const title = document.getElementById('ntcTitle').value.trim();
        db.notices.unshift({
          id: 'NTC-' + Date.now(),
          title,
          category: document.getElementById('ntcCat').value,
          priority: document.getElementById('ntcPri').value,
          audience: document.getElementById('ntcAud').value.trim() || 'All Residents',
          content: document.getElementById('ntcContent').value.trim(),
          pinned: document.getElementById('ntcPin').checked,
          postedBy: user.name,
          date: new Date().toISOString().split('T')[0]
        });
        HMSStore.saveDB(db);
        document.getElementById('noticeForm').reset();
        ntcModal.hide();
        HMS.showToast('Notice published!', 'success');
        render();
      });
      if (new URLSearchParams(window.location.search).get('action') === 'new') ntcModal.show();
    }

    render();
  }

  /* --------------------------------------------------------------------------
     9. PROFILE SETTINGS
     -------------------------------------------------------------------------- */
  function initProfilePage() {
    const user = HMS.initAppShell({
      pageKey: 'profile',
      title: 'Profile Settings',
      breadcrumb: 'Account / Profile Settings'
    });
    if (!user) return;

    const perms = HMSPermissions[user.role];
    const content = document.getElementById('hmsPageContent');
    content.innerHTML = `
      <div class="hms-page-header">
        <div><h2 class="hms-page-title">Account & Profile Settings</h2><p class="hms-page-desc">Manage your personal details, password, appearance, and view role permissions.</p></div>
      </div>

      <div class="row g-3">
        <div class="col-lg-4">
          <div class="hms-card h-100">
            <div class="hms-card-body text-center">
              <div class="hms-avatar hms-avatar-xl mx-auto mb-3">${HMS.escapeHtml(HMS.getInitials(user.name))}</div>
              <h4 class="fw-bold mb-0">${HMS.escapeHtml(user.name)}</h4>
              <div class="small text-muted mb-2">${HMS.escapeHtml(user.designation || perms.label)}</div>
              <span class="hms-badge hms-badge-plain badge-primary mb-3">${HMS.escapeHtml(perms.label)} Role • ${HMS.escapeHtml(user.id)}</span>
              <hr style="border-color:var(--border-color);">
              <div class="text-start small">
                <div class="fw-semibold mb-2">Allowed Modules</div>
                <div class="d-flex flex-wrap gap-1">
                  ${perms.pages.map(p => `<span class="badge bg-light text-dark border text-capitalize">${p}</span>`).join('')}
                </div>
              </div>
              <hr style="border-color:var(--border-color);">
              <button class="btn btn-outline-secondary btn-sm w-100 mb-2" id="profileThemeBtn"><i class="bi bi-circle-half"></i> Toggle Light / Dark Mode</button>
            </div>
          </div>
        </div>

        <div class="col-lg-8">
          <div class="hms-card mb-3">
            <div class="hms-card-header"><h3 class="hms-card-title"><i class="bi bi-person-lines-fill text-primary"></i> Personal Information</h3></div>
            <div class="hms-card-body">
              <form id="profileForm">
                <div class="row g-3">
                  <div class="col-md-6"><label class="form-label">Full Name</label><input type="text" class="form-control" id="profName" value="${HMS.escapeHtml(user.name)}" required ${user.role === 'student' ? 'readonly' : ''}></div>
                  <div class="col-md-6"><label class="form-label">Email Address</label><input type="email" class="form-control" value="${HMS.escapeHtml(user.email)}" readonly></div>
                  <div class="col-md-6"><label class="form-label">Phone Number</label><input type="tel" class="form-control" id="profPhone" value="${HMS.escapeHtml(user.phone || '')}"></div>
                  <div class="col-md-6"><label class="form-label">Department</label><input type="text" class="form-control" value="${HMS.escapeHtml(user.department || '')}" readonly></div>
                </div>
                <button type="submit" class="btn btn-primary btn-sm mt-3"><i class="bi bi-check-lg"></i> Save Changes</button>
              </form>
            </div>
          </div>

          <div class="hms-card">
            <div class="hms-card-header"><h3 class="hms-card-title"><i class="bi bi-shield-lock-fill text-warning"></i> Change Password</h3></div>
            <div class="hms-card-body">
              <form id="passwordForm">
                <div class="row g-3">
                  <div class="col-md-4"><label class="form-label">Current Password</label><input type="password" class="form-control" id="oldPwd" required></div>
                  <div class="col-md-4"><label class="form-label">New Password</label><input type="password" class="form-control" id="newPwd" required minlength="8" autocomplete="new-password"></div>
                  <div class="col-md-4"><label class="form-label">Confirm Password</label><input type="password" class="form-control" id="cfmPwd" required minlength="8" autocomplete="new-password"></div>
                </div>
                <button type="submit" class="btn btn-navy btn-sm mt-3"><i class="bi bi-key"></i> Update Password</button>
              </form>
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('profileThemeBtn').addEventListener('click', () => HMS.toggleTheme());
    async function save(url, body, button, done) {
      button.disabled = true;
      try {
        await HMSApi.post(url, body);
        HMS.showToast(done, 'success');
        return true;
      } catch (err) {
        HMS.showToast(err.message, 'danger');
        return false;
      } finally {
        button.disabled = false;
      }
    }

    document.getElementById('profileForm').addEventListener('submit', async e => {
      e.preventDefault();
      const ok = await save('/api/me/profile', {
        name: document.getElementById('profName').value.trim(),
        phone: document.getElementById('profPhone').value.trim()
      }, e.target.querySelector('[type=submit]'), 'Profile updated! Reloading...');
      if (ok) setTimeout(() => location.reload(), 650);
    });

    document.getElementById('passwordForm').addEventListener('submit', async e => {
      e.preventDefault();
      const password = document.getElementById('newPwd').value;
      if (password !== document.getElementById('cfmPwd').value) { HMS.showToast('New passwords do not match.', 'danger'); return; }
      const ok = await save('/api/me/password', {
        current: document.getElementById('oldPwd').value, password
      }, e.target.querySelector('[type=submit]'), 'Password updated. Other devices have been signed out.');
      if (ok) e.target.reset();
    });
  }

  window.HMSModules = {
    initRoomsPage,
    initAttendancePage,
    initMessPage,
    initFeesPage,
    initGatePassPage,
    initStaffPage,
    initComplaintsPage,
    initNoticesPage,
    initProfilePage
  };
})(window);
