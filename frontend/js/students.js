/* ============================================================================
   SISTec Hostel Portal
   students.js — Complete Student Management CRUD, Profile Modal & Filters
   ============================================================================ */

(function (window) {
  'use strict';

  let uploadedPhotoData = '';
  let sortKey = 'name';
  let sortDir = 1;
  let currentPage = 1;

  function initStudentsPage() {
    const user = HMS.initAppShell({
      pageKey: 'students',
      title: 'Student Management',
      breadcrumb: 'Hostel Management / Students',
      allowedRoles: ['admin', 'warden']
    });
    if (!user) return;

    const canManage = HMSAuth.hasPermission('manage_students');
    const content = document.getElementById('hmsPageContent');

    content.innerHTML = `
      <div class="hms-page-header">
        <div>
          <h2 class="hms-page-title">Resident Students</h2>
          <p class="hms-page-desc">Manage hostel admissions, student profiles, contact details, ID proofs, and room assignments.</p>
        </div>
        <div class="d-flex gap-2 flex-wrap">
          <button class="btn btn-outline-secondary btn-sm" id="exportStudentsExcelBtn"><i class="bi bi-file-earmark-excel"></i> Excel</button>
          <button class="btn btn-outline-secondary btn-sm" id="exportStudentsBtn"><i class="bi bi-download"></i> CSV</button>
          ${canManage ? `<button class="btn btn-primary btn-sm" id="addStudentBtn"><i class="bi bi-person-plus-fill"></i> Add Student</button>` : ''}
        </div>
      </div>

      <!-- Mini Summary -->
      <div class="row g-3 mb-4" id="studentSummaryRow"></div>

      <!-- Table Card -->
      <div class="hms-card">
        <div class="hms-card-header">
          <div class="hms-toolbar w-100">
            <div class="hms-search-box">
              <i class="bi bi-search"></i>
              <input type="text" class="form-control" id="stuSearch" placeholder="Search by ID, name, course, email, or room...">
            </div>
            <div class="d-flex gap-2 flex-wrap">
              <select class="form-select form-select-sm" style="width:auto;" id="stuCourseFilter">
                <option value="">All Courses</option>
                <option value="B.Tech">B.Tech</option>
                <option value="M.Tech">M.Tech</option>
                <option value="MCA">MCA</option>
                <option value="BBA">BBA</option>
              </select>
              <select class="form-select form-select-sm" style="width:auto;" id="stuBlockFilter">
                <option value="">All Blocks</option>
                <option value="Block A">Block A</option>
                <option value="Block B">Block B</option>
                <option value="Block C">Block C</option>
              </select>
              <select class="form-select form-select-sm" style="width:auto;" id="stuStatusFilter">
                <option value="">All Status</option>
                <option value="Active">Active</option>
                <option value="On Leave">On Leave</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>
        </div>
        <div class="hms-table-wrap">
          <table class="hms-table">
            <thead>
              <tr>
                <th class="sortable" data-sort="name">Student <i class="bi bi-arrow-down-up ms-1 small"></i></th>
                <th>Course & Year</th>
                <th class="sortable" data-sort="roomNumber">Room <i class="bi bi-arrow-down-up ms-1 small"></i></th>
                <th>Contact</th>
                <th>Blood</th>
                <th class="sortable" data-sort="status">Status <i class="bi bi-arrow-down-up ms-1 small"></i></th>
                <th class="text-end">Actions</th>
              </tr>
            </thead>
            <tbody id="studentsTableBody"></tbody>
          </table>
        </div>
        <div class="hms-pagination-bar" id="stuPaginationBar"></div>
      </div>

      <!-- Add / Edit Student Modal -->
      <div class="modal fade" id="studentFormModal" tabindex="-1">
        <div class="modal-dialog modal-lg modal-dialog-scrollable">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title fw-bold" id="studentModalTitle">Add New Student</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <form id="studentForm" novalidate>
              <div class="modal-body">
                <input type="hidden" id="stuEditOriginalId">
                <!-- Photo Upload Row -->
                <div class="d-flex align-items-center gap-3 p-3 rounded-3 mb-3" style="background:var(--bg-subtle);">
                  <div class="photo-preview-box" id="stuPhotoPreview"><i class="bi bi-person fs-1"></i></div>
                  <div>
                    <label for="stuPhotoInput" class="form-label mb-1">Student Photo</label>
                    <input type="file" class="form-control form-control-sm" id="stuPhotoInput" accept="image/*">
                    <div class="small text-muted mt-1">JPG/PNG recommended. Stored locally in browser for demo.</div>
                  </div>
                </div>

                <div class="row g-3">
                  <div class="col-md-6">
                    <label class="form-label">Student ID *</label>
                    <input type="text" class="form-control" id="stuId" required placeholder="STU-2026-011">
                  </div>
                  <div class="col-md-6">
                    <label class="form-label" for="stuEnroll">Enrollment Number *</label>
                    <input type="text" class="form-control" id="stuEnroll" pattern="[A-Za-z0-9\\/\\-]{5,30}" maxlength="30" placeholder="0187CS231001">
                  </div>
                  <div class="col-md-9">
                    <label class="form-label">Full Name *</label>
                    <input type="text" class="form-control" id="stuName" required placeholder="Enter full name">
                  </div>
                  <div class="col-md-3">
                    <label class="form-label">Blood Group *</label>
                    <select class="form-select" id="stuBlood" required>
                      <option value="">Select</option>
                      <option>A+</option><option>A-</option><option>B+</option><option>B-</option>
                      <option>O+</option><option>O-</option><option>AB+</option><option>AB-</option>
                    </select>
                  </div>

                  <div class="col-md-6">
                    <label class="form-label">Father’s Name *</label>
                    <input type="text" class="form-control" id="stuFather" required>
                  </div>
                  <div class="col-md-6">
                    <label class="form-label">Mother’s Name *</label>
                    <input type="text" class="form-control" id="stuMother" required>
                  </div>

                  <div class="col-md-3">
                    <label class="form-label">Course *</label>
                    <select class="form-select" id="stuCourse" required>
                      <option value="B.Tech">B.Tech</option>
                      <option value="M.Tech">M.Tech</option>
                      <option value="MCA">MCA</option>
                      <option value="BBA">BBA</option>
                    </select>
                  </div>
                  <div class="col-md-4">
                    <label class="form-label">Branch *</label>
                    <input type="text" class="form-control" id="stuBranch" required placeholder="Computer Science">
                  </div>
                  <div class="col-md-3">
                    <label class="form-label">Year *</label>
                    <select class="form-select" id="stuYear" required>
                      <option>1st Year</option><option>2nd Year</option><option>3rd Year</option><option>4th Year</option>
                    </select>
                  </div>
                  <div class="col-md-2">
                    <label class="form-label">Semester *</label>
                    <select class="form-select" id="stuSem" required>
                      <option>Sem 1</option><option>Sem 2</option><option>Sem 3</option><option>Sem 4</option>
                      <option>Sem 5</option><option>Sem 6</option><option>Sem 7</option><option>Sem 8</option>
                    </select>
                  </div>

                  <div class="col-md-4">
                    <label class="form-label">Mobile Number *</label>
                    <input type="tel" class="form-control" id="stuPhone" required placeholder="+91 98765 00000">
                  </div>
                  <div class="col-md-4">
                    <label class="form-label">Email Address *</label>
                    <input type="email" class="form-control" id="stuEmail" required placeholder="name@example.com">
                  </div>
                  <div class="col-md-4">
                    <label class="form-label">Emergency Contact *</label>
                    <input type="tel" class="form-control" id="stuEmergency" required placeholder="+91 98000 00000">
                  </div>

                  <div class="col-md-4">
                    <label class="form-label">Assigned Room</label>
                    <select class="form-select" id="stuRoom"></select>
                  </div>
                  <div class="col-md-4">
                    <label class="form-label">ID Proof Number *</label>
                    <input type="text" class="form-control" id="stuIdProof" required placeholder="Aadhaar-XXXX-1234">
                  </div>
                  <div class="col-md-4">
                    <label class="form-label">Status</label>
                    <select class="form-select" id="stuStatus">
                      <option value="Active">Active</option>
                      <option value="On Leave">On Leave</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>

                  <div class="col-12">
                    <label class="form-label">Permanent Address *</label>
                    <textarea class="form-control" id="stuAddress" rows="2" required placeholder="Full residential address"></textarea>
                  </div>
                </div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button>
                <button type="submit" class="btn btn-primary" id="saveStudentBtn"><i class="bi bi-check-lg"></i> Save Student</button>
              </div>
            </form>
          </div>
        </div>
      </div>

      <!-- View Student Profile Modal -->
      <div class="modal fade" id="studentProfileModal" tabindex="-1">
        <div class="modal-dialog modal-lg modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title fw-bold">Student Profile</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body" id="studentProfileBody"></div>
            <div class="modal-footer">
              <button type="button" class="btn btn-outline-secondary btn-sm" onclick="window.print()"><i class="bi bi-printer"></i> Print</button>
              <button type="button" class="btn btn-primary btn-sm" data-bs-dismiss="modal">Close</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const formModal = new bootstrap.Modal(document.getElementById('studentFormModal'));
    const profileModal = new bootstrap.Modal(document.getElementById('studentProfileModal'));

    function populateRoomOptions(selectedRoom) {
      const db = HMSStore.getDB();
      const sel = document.getElementById('stuRoom');
      sel.innerHTML = `<option value="">Unassigned</option>` + db.rooms.map(r => {
        const occ = db.students.filter(st => st.roomNumber === r.number).length;
        return `<option value="${r.number}" data-block="${r.block}" ${r.number === selectedRoom ? 'selected' : ''}>${r.number} (${r.block} • ${occ}/${r.capacity} occupied)</option>`;
      }).join('');
    }

    function render() {
      const db = HMSStore.getDB();
      const q = document.getElementById('stuSearch').value.trim().toLowerCase();
      const courseF = document.getElementById('stuCourseFilter').value;
      const blockF = document.getElementById('stuBlockFilter').value;
      const statusF = document.getElementById('stuStatusFilter').value;

      // Summary Row
      const activeCount = db.students.filter(s => s.status === 'Active').length;
      const leaveCount = db.students.filter(s => s.status === 'On Leave').length;
      const assignedCount = db.students.filter(s => !!s.roomNumber).length;
      document.getElementById('studentSummaryRow').innerHTML = `
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Total Students</div><div class="hms-kpi-value">${db.students.length}</div></div></div>
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Active Residents</div><div class="hms-kpi-value text-success">${activeCount}</div></div></div>
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">On Leave</div><div class="hms-kpi-value text-warning">${leaveCount}</div></div></div>
        <div class="col-6 col-md-3"><div class="hms-kpi-card"><div class="hms-kpi-label">Room Assigned</div><div class="hms-kpi-value text-primary">${assignedCount}</div></div></div>
      `;

      const filtered = db.students.filter(s => {
        const matchQ = !q || [s.id, s.name, s.enrollmentNo, s.course, s.branch, s.email, s.roomNumber, s.phone].some(v => (v || '').toLowerCase().includes(q));
        const matchC = !courseF || s.course === courseF;
        const matchB = !blockF || s.block === blockF;
        const matchS = !statusF || s.status === statusF;
        return matchQ && matchC && matchB && matchS;
      }).sort((a, b) => {
        const av = (a[sortKey] || '').toString().toLowerCase();
        const bv = (b[sortKey] || '').toString().toLowerCase();
        return av.localeCompare(bv) * sortDir;
      });

      const pg = HMS.paginate(filtered, currentPage, 6);
      currentPage = pg.page;

      const tbody = document.getElementById('studentsTableBody');
      if (!filtered.length) {
        tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted py-5">No students match your current search/filter criteria.</td></tr>`;
        document.getElementById('stuPaginationBar').innerHTML = '';
        return;
      }

      tbody.innerHTML = pg.slice.map(s => `
        <tr>
          <td>
            <div class="d-flex align-items-center gap-2">
              ${s.photo
                ? `<img src="${s.photo}" alt="${HMS.escapeHtml(s.name)}" class="hms-avatar">`
                : `<div class="hms-avatar">${HMS.escapeHtml(HMS.getInitials(s.name))}</div>`}
              <div>
                <div class="fw-semibold">${HMS.escapeHtml(s.name)}</div>
                <div class="small text-muted tabular-nums">${HMS.escapeHtml(s.id)}</div>
              </div>
            </div>
          </td>
          <td><div class="fw-medium">${HMS.escapeHtml(s.course)} — ${HMS.escapeHtml(s.branch)}</div><div class="small text-muted">${HMS.escapeHtml(s.year)} • ${HMS.escapeHtml(s.semester)}</div></td>
          <td>${s.roomNumber ? `<span class="fw-semibold text-primary">${HMS.escapeHtml(s.roomNumber)}</span><div class="small text-muted">${HMS.escapeHtml(s.block)}</div>` : `<span class="text-muted small">Unassigned</span>`}</td>
          <td><div class="small">${HMS.escapeHtml(s.phone)}</div><div class="small text-muted">${HMS.escapeHtml(s.email)}</div></td>
          <td><span class="hms-badge hms-badge-plain badge-info">${HMS.escapeHtml(s.bloodGroup)}</span></td>
          <td>${HMS.statusBadge(s.status)}${s.verification ? `<div class="mt-1">${HMS.statusBadge(s.verification)}</div>` : ''}</td>
          <td class="text-end text-nowrap">
            <a href="idcard.html?id=${encodeURIComponent(s.id)}" class="btn-icon btn-icon-sm me-1" title="Digital ID Card (QR)"><i class="bi bi-qr-code"></i></a>
            <button class="btn-icon btn-icon-sm me-1" title="View Profile" data-view="${s.id}"><i class="bi bi-eye"></i></button>
            ${canManage ? `
              <button class="btn-icon btn-icon-sm me-1" title="Edit Student" data-edit="${s.id}"><i class="bi bi-pencil"></i></button>
              <button class="btn-icon btn-icon-sm text-danger" title="Delete Student" data-del="${s.id}"><i class="bi bi-trash"></i></button>
            ` : ''}
          </td>
        </tr>
      `).join('');

      document.getElementById('stuPaginationBar').innerHTML = `
        <span class="small text-muted">Showing ${pg.start}–${pg.end} of ${pg.total} students</span>
        <div class="d-flex gap-1">
          <button class="btn btn-outline-secondary btn-sm" id="stuPrevPage" ${pg.page <= 1 ? 'disabled' : ''}>Prev</button>
          <span class="btn btn-sm disabled text-body">Page ${pg.page} / ${pg.totalPages}</span>
          <button class="btn btn-outline-secondary btn-sm" id="stuNextPage" ${pg.page >= pg.totalPages ? 'disabled' : ''}>Next</button>
        </div>
      `;
      document.getElementById('stuPrevPage').addEventListener('click', () => { currentPage--; render(); });
      document.getElementById('stuNextPage').addEventListener('click', () => { currentPage++; render(); });

      // Attach Row Actions
      tbody.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => openProfile(b.dataset.view)));
      tbody.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => openEdit(b.dataset.edit)));
      tbody.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => deleteStudent(b.dataset.del)));
    }

    // Details that students from the hostel list may not have yet
    const LATER = { stuEnroll: 'enrollmentNo', stuBlood: 'bloodGroup', stuFather: 'fatherName', stuMother: 'motherName', stuPhone: 'phone', stuEmail: 'email', stuEmergency: 'emergencyContact', stuIdProof: 'idProof', stuAddress: 'address' };
    function setRequired(student) {
      Object.entries(LATER).forEach(([id, key]) => { document.getElementById(id).required = !student || !!student[key]; });
    }

    function openAdd() {
      const db = HMSStore.getDB();
      document.getElementById('studentForm').reset();
      document.getElementById('stuEditOriginalId').value = '';
      document.getElementById('studentModalTitle').textContent = 'Add New Student';
      setRequired(null);
      document.getElementById('stuId').value = HMS.nextId(`STU-${new Date().getFullYear()}-`, db.students);
      document.getElementById('stuId').readOnly = false;
      document.getElementById('stuId').readOnly = false;
      uploadedPhotoData = '';
      document.getElementById('stuPhotoPreview').innerHTML = `<i class="bi bi-person fs-1"></i>`;
      populateRoomOptions('');
      formModal.show();
    }

    function openEdit(id) {
      const db = HMSStore.getDB();
      const s = db.students.find(x => x.id === id);
      if (!s) return;
      document.getElementById('studentModalTitle').textContent = `Edit Student — ${s.name}`;
      document.getElementById('stuEditOriginalId').value = s.id;
      document.getElementById('stuId').value = s.id;
      document.getElementById('stuId').readOnly = true;
      document.getElementById('stuName').value = s.name;
      setRequired(s);
      document.getElementById('stuEnroll').value = s.enrollmentNo || '';
      document.getElementById('stuFather').value = s.fatherName;
      document.getElementById('stuMother').value = s.motherName;
      document.getElementById('stuCourse').value = s.course;
      document.getElementById('stuBranch').value = s.branch;
      document.getElementById('stuYear').value = s.year;
      document.getElementById('stuSem').value = s.semester;
      document.getElementById('stuPhone').value = s.phone;
      document.getElementById('stuEmail').value = s.email;
      document.getElementById('stuEmergency').value = s.emergencyContact;
      document.getElementById('stuBlood').value = s.bloodGroup;
      document.getElementById('stuIdProof').value = s.idProof;
      document.getElementById('stuStatus').value = s.status;
      document.getElementById('stuAddress').value = s.address;
      uploadedPhotoData = s.photo || '';
      document.getElementById('stuPhotoPreview').innerHTML = uploadedPhotoData
        ? `<img src="${uploadedPhotoData}" alt="Student">`
        : `<i class="bi bi-person fs-1"></i>`;
      populateRoomOptions(s.roomNumber);
      formModal.show();
    }

    function openProfile(id) {
      const db = HMSStore.getDB();
      const s = db.students.find(x => x.id === id);
      if (!s) return;
      const room = db.rooms.find(r => r.number === s.roomNumber);
      const att = db.attendance.filter(a => a.studentId === s.id);
      const attPct = att.length ? Math.round((att.filter(a => a.status === 'Present').length / att.length) * 100) : 0;
      const fees = db.fees.filter(f => f.studentId === s.id);
      const due = fees.reduce((sum, f) => sum + Math.max(0, f.amount - f.paidAmount), 0);

      document.getElementById('studentProfileBody').innerHTML = `
        <div class="d-flex align-items-center gap-3 flex-wrap pb-3 mb-3 border-bottom" style="border-color:var(--border-color)!important;">
          ${s.photo ? `<img src="${s.photo}" class="hms-avatar hms-avatar-xl" alt="">` : `<div class="hms-avatar hms-avatar-xl">${HMS.escapeHtml(HMS.getInitials(s.name))}</div>`}
          <div class="flex-grow-1">
            <h4 class="fw-bold mb-1">${HMS.escapeHtml(s.name)} ${HMS.statusBadge(s.status)} ${s.verification ? HMS.statusBadge(s.verification) : ''}</h4>
            <div class="text-muted small">${HMS.escapeHtml(s.id)} • ${HMS.escapeHtml(s.course)} (${HMS.escapeHtml(s.branch)}) • ${HMS.escapeHtml(s.year)}, ${HMS.escapeHtml(s.semester)}</div>
          </div>
          <div class="text-md-end">
            <div class="small text-muted">Assigned Room</div>
            <div class="fw-bold fs-5 text-primary">${HMS.escapeHtml(s.roomNumber || 'Unassigned')}</div>
            <div class="small text-muted">${room ? HMS.escapeHtml(room.type) : ''}</div>
          </div>
        </div>
        <div class="row g-3 small mb-3">
          <div class="col-md-4"><div class="text-muted">Father’s Name</div><div class="fw-semibold">${HMS.escapeHtml(s.fatherName)}</div></div>
          <div class="col-md-4"><div class="text-muted">Mother’s Name</div><div class="fw-semibold">${HMS.escapeHtml(s.motherName)}</div></div>
          <div class="col-md-4"><div class="text-muted">Blood Group</div><div class="fw-semibold">${HMS.escapeHtml(s.bloodGroup)}</div></div>
          <div class="col-md-4"><div class="text-muted">Mobile Number</div><div class="fw-semibold">${HMS.escapeHtml(s.phone)}</div></div>
          <div class="col-md-4"><div class="text-muted">Email</div><div class="fw-semibold">${HMS.escapeHtml(s.email)}</div></div>
          <div class="col-md-4"><div class="text-muted">Emergency Contact</div><div class="fw-semibold text-danger">${HMS.escapeHtml(s.emergencyContact)}</div></div>
          <div class="col-md-4"><div class="text-muted">ID Proof</div><div class="fw-semibold">${HMS.escapeHtml(s.idProof)}</div></div>
          <div class="col-md-4"><div class="text-muted">Admission Date</div><div class="fw-semibold">${HMS.formatDate(s.admissionDate)}</div></div>
          <div class="col-md-4"><div class="text-muted">Hostel Block</div><div class="fw-semibold">${HMS.escapeHtml(s.block || '—')}</div></div>
          <div class="col-12"><div class="text-muted">Permanent Address</div><div class="fw-semibold">${HMS.escapeHtml(s.address)}</div></div>
        </div>
        <div class="row g-2 text-center pt-3 border-top" style="border-color:var(--border-color)!important;">
          <div class="col-4"><div class="p-2 rounded" style="background:var(--bg-subtle);"><div class="fw-bold fs-5 text-success">${attPct}%</div><div class="small text-muted">Attendance</div></div></div>
          <div class="col-4"><div class="p-2 rounded" style="background:var(--bg-subtle);"><div class="fw-bold fs-5 text-primary">${HMS.formatCurrency(due)}</div><div class="small text-muted">Pending Dues</div></div></div>
          <div class="col-4"><div class="p-2 rounded" style="background:var(--bg-subtle);"><div class="fw-bold fs-5">${db.gatepasses.filter(g => g.studentId === s.id).length}</div><div class="small text-muted">Gate Passes</div></div></div>
        </div>
      `;
      profileModal.show();
    }

    async function deleteStudent(id) {
      const db = HMSStore.getDB();
      const s = db.students.find(x => x.id === id);
      if (!s) return;
      const ok = await HMS.confirmAction('Delete Student', `Remove ${s.name} (${s.id}) from hostel records?`, 'Delete', 'danger');
      if (!ok) return;
      db.students = db.students.filter(x => x.id !== id);
      HMSStore.saveDB(db);
      HMSStore.logActivity('bi-person-dash', 'red', `Removed student ${s.name} (${s.id})`);
      HMS.showToast(`${s.name} removed.`, 'success');
      render();
    }

    // Photo File Reader
    document.getElementById('stuPhotoInput').addEventListener('change', function () {
      const file = this.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = ev => {
        uploadedPhotoData = ev.target.result;
        document.getElementById('stuPhotoPreview').innerHTML = `<img src="${uploadedPhotoData}" alt="Preview">`;
      };
      reader.readAsDataURL(file);
    });

    // Save Student Submit
    document.getElementById('studentForm').addEventListener('submit', e => {
      e.preventDefault();
      if (!canManage) { HMS.showToast('Permission denied.', 'danger'); return; }
      const form = e.target;
      if (!form.checkValidity()) { form.classList.add('was-validated'); return; }

      const db = HMSStore.getDB();
      const originalId = document.getElementById('stuEditOriginalId').value;
      const roomSel = document.getElementById('stuRoom');
      const roomNumber = roomSel.value;
      const selectedOpt = roomSel.options[roomSel.selectedIndex];
      const block = roomNumber ? (selectedOpt.getAttribute('data-block') || 'Block A') : '';

      const record = {
        id: document.getElementById('stuId').value.trim(),
        enrollmentNo: document.getElementById('stuEnroll').value.trim().toUpperCase(),
        name: document.getElementById('stuName').value.trim(),
        fatherName: document.getElementById('stuFather').value.trim(),
        motherName: document.getElementById('stuMother').value.trim(),
        course: document.getElementById('stuCourse').value,
        branch: document.getElementById('stuBranch').value.trim(),
        year: document.getElementById('stuYear').value,
        semester: document.getElementById('stuSem').value,
        phone: document.getElementById('stuPhone').value.trim(),
        email: document.getElementById('stuEmail').value.trim(),
        emergencyContact: document.getElementById('stuEmergency').value.trim(),
        bloodGroup: document.getElementById('stuBlood').value,
        idProof: document.getElementById('stuIdProof').value.trim(),
        status: document.getElementById('stuStatus').value,
        address: document.getElementById('stuAddress').value.trim(),
        roomNumber,
        block,
        photo: uploadedPhotoData,
        admissionDate: new Date().toISOString().split('T')[0]
      };

      if (originalId) {
        const idx = db.students.findIndex(x => x.id === originalId);
        if (idx >= 0) {
          record.admissionDate = db.students[idx].admissionDate;
          db.students[idx] = { ...db.students[idx], ...record };
        }
        HMSStore.logActivity('bi-pencil-square', 'blue', `Updated student profile: ${record.name}`);
        HMS.showToast('Student profile updated.', 'success');
      } else {
        if (db.students.some(x => x.id === record.id)) {
          HMS.showToast('A student with this ID already exists.', 'danger');
          return;
        }
        db.students.unshift({ ...record, verification: 'Pending Verification' });
        HMSStore.logActivity('bi-person-plus', 'green', `Added new student: ${record.name} (${record.roomNumber || 'Unassigned'})`);
      }

      HMSStore.saveDB(db);
      if (!originalId) {
        HMSStore.whenSaved().then(saved => {
          if (saved) HMS.showToast('Student added. The admin gets an email to verify the registration.', 'success');
        });
      }
      form.classList.remove('was-validated');
      formModal.hide();
      render();
    });

    // Listeners
    const addBtn = document.getElementById('addStudentBtn');
    if (addBtn) addBtn.addEventListener('click', openAdd);
    ['stuSearch', 'stuCourseFilter', 'stuBlockFilter', 'stuStatusFilter'].forEach(id => {
      document.getElementById(id).addEventListener('input', () => { currentPage = 1; render(); });
      document.getElementById(id).addEventListener('change', () => { currentPage = 1; render(); });
    });
    content.querySelectorAll('th.sortable').forEach(th => {
      th.addEventListener('click', () => {
        const key = th.getAttribute('data-sort');
        if (sortKey === key) sortDir *= -1; else { sortKey = key; sortDir = 1; }
        render();
      });
    });
    document.getElementById('exportStudentsExcelBtn').addEventListener('click', () => {
      const db = HMSStore.getDB();
      HMS.exportExcel('sistec-students.xls', 'Hostel Student Directory',
        ['ID', 'Name', 'Course', 'Branch', 'Year', 'Semester', 'Room', 'Block', 'Phone', 'Email', 'Blood Group', 'Status'],
        db.students.map(s => [s.id, s.name, s.course, s.branch, s.year, s.semester, s.roomNumber, s.block, s.phone, s.email, s.bloodGroup, s.status])
      );
    });
    document.getElementById('exportStudentsBtn').addEventListener('click', () => {
      const db = HMSStore.getDB();
      HMS.exportCSV('sistec-students.csv',
        ['ID', 'Name', 'Course', 'Branch', 'Year', 'Semester', 'Room', 'Block', 'Phone', 'Email', 'Blood Group', 'Status'],
        db.students.map(s => [s.id, s.name, s.course, s.branch, s.year, s.semester, s.roomNumber, s.block, s.phone, s.email, s.bloodGroup, s.status])
      );
    });

    render();

    if (new URLSearchParams(window.location.search).get('action') === 'new' && canManage) {
      openAdd();
    }
  }

  window.HMSStudents = { initStudentsPage };
})(window);
