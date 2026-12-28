/* ============================================================================
   SISTec Hostel Portal
   leave.js — Leave of one or more days: students apply, the office decides
   ============================================================================ */

(function (window) {
  'use strict';

  const TYPES = ['Home visit', 'Medical', 'Family function', 'Vacation', 'Other'];
  const esc = value => HMS.escapeHtml(value);
  const days = l => Math.round((new Date(l.toDate) - new Date(l.fromDate)) / 86400000) + 1;

  // Today in the visitor's own time zone, as YYYY-MM-DD
  function today() {
    const d = new Date();
    return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function init() {
    const user = HMS.initAppShell({
      pageKey: 'leave',
      title: 'Leave Management',
      breadcrumb: 'Requests / Leave',
      allowedRoles: ['admin', 'warden', 'student']
    });
    if (!user) return;

    const isStudent = user.role === 'student';
    const canApprove = HMSAuth.hasPermission('approve_leave');
    let filter = 'All';
    const content = document.getElementById('hmsPageContent');

    content.innerHTML = `
      <div class="hms-page-header">
        <div>
          <h2 class="hms-page-title">${isStudent ? 'My Leave' : 'Leave Requests'}</h2>
          <p class="hms-page-desc">${isStudent ? 'Apply for leave of one or more days. For a few hours, use a gate pass.' : 'Approve or reject leave requests from students.'}</p>
        </div>
        ${isStudent ? '<button class="btn btn-primary btn-sm" id="applyLeave"><i class="bi bi-plus-lg"></i> Apply for Leave</button>' : ''}
      </div>

      <div class="hms-tabs" id="leaveTabs">
        ${['All', 'Pending', 'Approved', 'Rejected'].map(s => `<button class="hms-tab-btn ${s === 'All' ? 'active' : ''}" data-st="${s}">${s === 'All' ? 'All Requests' : s}</button>`).join('')}
      </div>

      <div class="hms-card">
        <div class="hms-table-wrap">
          <table class="hms-table">
            <thead><tr><th>Leave ID</th>${isStudent ? '' : '<th>Student</th>'}<th>Reason</th><th>From</th><th>To</th><th>Days</th><th>Status</th><th${canApprove ? ' class="text-end"' : ''}>${canApprove ? 'Action' : 'Reviewed By'}</th></tr></thead>
            <tbody id="leaveRows"></tbody>
          </table>
        </div>
      </div>

      <div class="modal fade" id="leaveModal" tabindex="-1" aria-labelledby="leaveModalTitle">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header"><h5 class="modal-title fw-bold" id="leaveModalTitle">Apply for Leave</h5><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button></div>
            <form id="leaveForm">
              <div class="modal-body">
                <div class="row g-3">
                  <div class="col-md-6"><label class="form-label" for="lvFrom">First day *</label><input type="date" class="form-control" id="lvFrom" min="${today()}" required></div>
                  <div class="col-md-6"><label class="form-label" for="lvTo">Last day *</label><input type="date" class="form-control" id="lvTo" min="${today()}" required></div>
                  <div class="col-md-6"><label class="form-label" for="lvType">Type *</label><select class="form-select" id="lvType">${TYPES.map(t => `<option>${t}</option>`).join('')}</select></div>
                  <div class="col-md-6"><label class="form-label" for="lvContact">Phone during leave *</label><input type="tel" class="form-control" id="lvContact" maxlength="25" required></div>
                  <div class="col-12"><label class="form-label" for="lvReason">Reason *</label><textarea class="form-control" rows="2" id="lvReason" maxlength="500" required></textarea></div>
                </div>
              </div>
              <div class="modal-footer"><button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary">Submit Request</button></div>
            </form>
          </div>
        </div>
      </div>
    `;

    function render() {
      const db = HMSStore.getDB();
      const list = db.leaves.filter(l => filter === 'All' || l.status === filter);
      const rows = document.getElementById('leaveRows');
      rows.innerHTML = list.map(l => {
        const student = db.students.find(s => s.id === l.studentId) || { name: l.studentId, roomNumber: '' };
        return `
          <tr>
            <td class="fw-semibold tabular-nums">${esc(l.id)}</td>
            ${isStudent ? '' : `<td><div class="fw-semibold">${esc(student.name)}</div><div class="small text-muted">${esc(student.roomNumber || '—')}</div></td>`}
            <td><div>${esc(l.reason)}</div><div class="small text-muted">${esc(l.type)} • <i class="bi bi-telephone"></i> ${esc(l.contact)}</div></td>
            <td class="small text-nowrap">${HMS.formatDate(l.fromDate)}</td>
            <td class="small text-nowrap">${HMS.formatDate(l.toDate)}</td>
            <td class="tabular-nums">${days(l)}</td>
            <td>${HMS.statusBadge(l.status)}</td>
            ${canApprove && l.status === 'Pending' ? `
              <td class="text-end text-nowrap">
                <button class="btn btn-soft-success btn-sm me-1" data-act="Approved" data-id="${esc(l.id)}"><i class="bi bi-check-lg"></i> Approve</button>
                <button class="btn btn-soft-danger btn-sm" data-act="Rejected" data-id="${esc(l.id)}"><i class="bi bi-x-lg"></i> Reject</button>
              </td>` : `<td class="small text-muted ${canApprove ? 'text-end' : ''}">${esc(l.reviewedBy || 'Awaiting review')}</td>`}
          </tr>`;
      }).join('') || '<tr><td colspan="8" class="text-center text-muted py-4">No leave requests found.</td></tr>';

      rows.querySelectorAll('[data-act]').forEach(button => button.addEventListener('click', () => {
        const data = HMSStore.getDB();
        const leave = data.leaves.find(l => l.id === button.dataset.id);
        if (!leave) return;
        leave.status = button.dataset.act;
        leave.reviewedBy = user.name;
        HMSStore.saveDB(data);
        HMS.showToast(`Leave ${leave.id} ${leave.status.toLowerCase()}.`, leave.status === 'Approved' ? 'success' : 'warning');
        render();
      }));
    }

    content.querySelectorAll('#leaveTabs .hms-tab-btn').forEach(button => button.addEventListener('click', () => {
      content.querySelectorAll('#leaveTabs .hms-tab-btn').forEach(b => b.classList.toggle('active', b === button));
      filter = button.dataset.st;
      render();
    }));

    if (isStudent) {
      const modal = new bootstrap.Modal(document.getElementById('leaveModal'));
      const field = id => document.getElementById(id);
      field('applyLeave').addEventListener('click', () => modal.show());
      field('lvFrom').addEventListener('change', () => { field('lvTo').min = field('lvFrom').value || today(); });
      field('leaveForm').addEventListener('submit', e => {
        e.preventDefault();
        const db = HMSStore.getDB();
        const id = `LV-${new Date().getFullYear()}-${Date.now().toString().slice(-7)}`;
        db.leaves.unshift({
          id,
          studentId: user.linkedId || user.id,
          type: field('lvType').value,
          fromDate: field('lvFrom').value,
          toDate: field('lvTo').value,
          reason: field('lvReason').value.trim(),
          contact: field('lvContact').value.trim(),
          status: 'Pending',
          reviewedBy: '',
          appliedOn: today()
        });
        HMSStore.saveDB(db);
        e.target.reset();
        modal.hide();
        HMS.showToast(`Leave request ${id} submitted.`, 'success');
        render();
      });
    }

    render();
  }

  window.HMSLeave = { init };
})(window);
