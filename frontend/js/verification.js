/* ============================================================================
   SISTec Hostel Portal
   verification.js — Admin Dashboard card: verify, reject or resend new students
   ============================================================================ */

(function (window) {
  'use strict';

  const esc = v => HMS.escapeHtml(v == null || v === '' ? '—' : String(v));
  const EMAIL = { sent: ['Email sent', 'success'], failed: ['Email failed', 'danger'], waiting: ['Sending email', 'info'], sending: ['Sending email', 'info'] };

  function mount(box) {
    let items = [];
    let showAll = false;

    box.innerHTML = `
      <div class="hms-card mb-4" id="verifications">
        <div class="hms-card-header">
          <div>
            <h3 class="hms-card-title"><i class="bi bi-envelope-check-fill text-primary"></i> Student Registration Verification</h3>
            <p class="hms-card-subtitle" id="verSubtitle">Loading…</p>
          </div>
          <button class="btn btn-soft-primary btn-sm" id="verToggle" hidden></button>
        </div>
        <div class="hms-table-wrap"><table class="hms-table">
          <thead><tr><th>Student</th><th>Course</th><th>Registered</th><th>Status</th><th>Email to admin</th><th class="text-end">Action</th></tr></thead>
          <tbody id="verRows"></tbody>
        </table></div>
      </div>
      <div class="modal fade" id="verReject" tabindex="-1" aria-labelledby="verRejectTitle"><div class="modal-dialog modal-dialog-centered"><form class="modal-content" id="verRejectForm">
        <div class="modal-header"><h5 class="modal-title fw-bold" id="verRejectTitle"></h5><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button></div>
        <div class="modal-body"><label class="form-label" for="verNote">Reason *</label><input class="form-control" id="verNote" minlength="3" maxlength="300" required></div>
        <div class="modal-footer"><button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-danger">Reject</button></div>
      </form></div></div>`;
    const rows = box.querySelector('#verRows');
    const toggle = box.querySelector('#verToggle');
    const modal = new bootstrap.Modal(box.querySelector('#verReject'));
    let rejecting = null;

    const url = (item, action) => `/api/admin/verifications/${item.kind}/${encodeURIComponent(item.ref)}/${action}`;

    async function load() {
      try {
        const res = await HMSApi.get('/api/admin/verifications');
        items = res.items;
        const pending = items.filter(i => i.status === 'pending').length;
        box.querySelector('#verSubtitle').textContent = `${pending} pending. ${res.adminEmail ? `Verification emails go to ${res.adminEmail}.` : 'ADMIN_EMAIL is not set in backend/.env.'}`;
        render();
      } catch (err) {
        box.querySelector('#verSubtitle').textContent = err.message;
      }
    }

    function render() {
      const list = showAll ? items : items.slice(0, 5);
      toggle.hidden = items.length <= 5;
      toggle.textContent = showAll ? 'Show less' : `Show all (${items.length})`;
      rows.innerHTML = list.map((item, i) => {
        const pending = item.status === 'pending';
        const [text, tone] = EMAIL[item.email_status];
        const removed = !item.name;
        return `
          <tr>
            <td><div class="fw-semibold">${removed ? 'Removed student' : esc(item.name)}</div><div class="small text-muted">${esc(item.enrollment_no)}</div></td>
            <td>${esc(item.course)}<div class="small text-muted">${esc(item.branch)}</div></td>
            <td class="small">${HMS.formatDateTime(item.created_at)}<div class="text-muted">by ${esc(item.registered_by)}</div></td>
            <td>${HMS.statusBadge(item.label)}${pending ? '' : `<div class="small text-muted">by ${esc(item.decided_by)}</div>`}</td>
            <td><span class="hms-badge badge-${tone}">${text}</span>${item.email_error ? `<div class="small text-danger" style="max-width:260px;white-space:normal">${esc(item.email_error)}</div>` : ''}</td>
            <td class="text-end text-nowrap">${pending ? `
              <button class="btn btn-soft-success btn-sm" data-do="verify" data-i="${i}">Verify</button>
              <button class="btn btn-soft-danger btn-sm" data-do="reject" data-i="${i}">Reject</button>
              <button class="btn btn-outline-secondary btn-sm" data-do="send" data-i="${i}">Resend email</button>` : ''}</td>
          </tr>`;
      }).join('') || '<tr><td colspan="6" class="text-center text-muted py-4">No new student registrations yet.</td></tr>';
    }

    async function act(button, item, action, body, done) {
      button.disabled = true;
      try {
        await HMSApi.post(url(item, action), body);
        HMS.showToast(done, 'success');
        return true;
      } catch (err) {
        HMS.showToast(err.message, 'danger');
        return false;
      } finally {
        button.disabled = false;
        load();
      }
    }

    rows.addEventListener('click', e => {
      const button = e.target.closest('[data-do]');
      if (!button) return;
      const item = items[button.dataset.i];
      const action = button.dataset.do;
      if (action === 'verify') act(button, item, 'verify', {}, `${item.name} is verified.`);
      if (action === 'send') act(button, item, 'send', {}, 'Verification email sent.');
      if (action === 'reject') {
        rejecting = item;
        box.querySelector('#verRejectTitle').textContent = `Reject ${item.name}`;
        box.querySelector('#verNote').value = '';
        modal.show();
      }
    });
    box.querySelector('#verRejectForm').addEventListener('submit', async e => {
      e.preventDefault();
      const note = box.querySelector('#verNote').value.trim();
      if (await act(e.submitter, rejecting, 'reject', { note }, `${rejecting.name} is rejected.`)) modal.hide();
    });
    toggle.addEventListener('click', () => { showAll = !showAll; render(); });

    return load().then(() => {
      if (location.hash === '#verifications') box.scrollIntoView();
    });
  }

  window.HMSVerification = { mount };
})(window);
