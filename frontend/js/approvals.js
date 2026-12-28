/* ============================================================================
   SISTec Hostel Portal
   approvals.js — Registrations, password links and accounts
   ============================================================================ */

(function (window) {
  'use strict';

  const esc = v => HMS.escapeHtml(v == null ? '' : String(v));
  const badge = (text, tone) => `<span class="hms-badge badge-${tone}">${esc(text)}</span>`;
  const when = v => (v ? HMS.formatDateTime(v) : '—');
  const ROLES = { admin: 'Admin', warden: 'Warden', staff: 'Hostel Staff', student: 'Student' };

  function init() {
    const user = HMS.initAppShell({
      pageKey: 'approvals',
      title: 'Approvals & Requests',
      breadcrumb: 'Administration / Approvals & Requests',
      allowedRoles: ['admin', 'warden']
    });
    if (!user) return;

    const isAdmin = user.role === 'admin';
    const tabs = [
      ['registrations', 'Registrations', 'bi-person-plus'],
      ['resets', 'Password requests', 'bi-key'],
      ...(isAdmin ? [['accounts', 'Accounts', 'bi-people']] : [])
    ];
    const asked = new URLSearchParams(location.search).get('tab');
    let tab = tabs.some(t => t[0] === asked) ? asked : 'registrations';
    let filter = 'pending';
    let data = null;

    const content = document.getElementById('hmsPageContent');
    content.innerHTML = `
      <div class="hms-page-header">
        <div>
          <h2 class="hms-page-title">Approvals & Requests</h2>
          <p class="hms-page-desc">Check new students, help with passwords and manage accounts.</p>
        </div>
      </div>
      <div class="hms-tabs" role="tablist">${tabs.map(([key, label, icon]) => `
        <button class="hms-tab-btn" role="tab" id="tab-${key}" data-tab="${key}" aria-controls="tabPanel"><i class="bi ${icon} me-1"></i>${label} <span class="hms-badge hms-badge-plain badge-warning" data-count="${key}" hidden></span></button>`).join('')}
      </div>
      <div id="tabPanel" role="tabpanel"><div class="hms-card"><div class="hms-empty"><div class="spinner-border text-primary" role="status"><span class="visually-hidden">Loading</span></div></div></div></div>

      <div class="modal fade" id="regModal" tabindex="-1" aria-labelledby="regTitle"><div class="modal-dialog modal-dialog-centered modal-lg"><div class="modal-content">
        <div class="modal-header"><h5 class="modal-title fw-bold" id="regTitle"></h5><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button></div>
        <div class="modal-body" id="regBody"></div><div class="modal-footer" id="regFooter"></div>
      </div></div></div>

      <div class="modal fade" id="linkModal" tabindex="-1" aria-labelledby="linkTitle"><div class="modal-dialog modal-dialog-centered"><div class="modal-content">
        <div class="modal-header"><h5 class="modal-title fw-bold" id="linkTitle">Password link</h5><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button></div>
        <div class="modal-body"><p id="linkText"></p><div class="input-group"><input class="form-control" id="linkValue" readonly aria-label="Password link"><button class="btn btn-primary" id="copyLink" type="button"><i class="bi bi-clipboard"></i> Copy</button></div></div>
      </div></div></div>`;

    const panel = document.getElementById('tabPanel');
    const regModal = new bootstrap.Modal(document.getElementById('regModal'));
    const linkModal = new bootstrap.Modal(document.getElementById('linkModal'));

    /* ---------- Loading and actions ---------- */
    async function load() {
      try {
        data = await HMSApi.get('/api/admin/requests');
        render();
      } catch (err) {
        panel.innerHTML = `<div class="hms-card"><div class="hms-empty"><p>${esc(err.message)}</p><button class="btn btn-primary btn-sm" id="retryLoad">Try again</button></div></div>`;
        document.getElementById('retryLoad').addEventListener('click', load);
      }
    }

    // Runs one request with the button disabled, then refreshes the lists
    async function act(button, url, body, done) {
      if (button) button.disabled = true;
      try {
        const res = await HMSApi.post(url, body);
        if (done) HMS.showToast(done, 'success');
        await load();
        return res;
      } catch (err) {
        HMS.showToast(err.message, 'danger');
        return null;
      } finally {
        if (button) button.disabled = false;
      }
    }

    function showLink(res, name) {
      document.getElementById('linkText').textContent = `This link was also emailed to ${name}. If the email does not arrive, give them the link yourself after checking who they are. It works once, for ${res.minutes} minutes, and is not shown again.`;
      document.getElementById('linkValue').value = res.link;
      linkModal.show();
    }
    document.getElementById('copyLink').addEventListener('click', async () => {
      const input = document.getElementById('linkValue');
      input.select();
      try {
        await navigator.clipboard.writeText(input.value);
        HMS.showToast('Link copied.', 'success');
      } catch (e) {
        HMS.showToast('Press Ctrl+C to copy the selected link.', 'info');
      }
    });

    /* ---------- Views ---------- */
    const table = (heads, rows, empty) => `
      <div class="hms-card"><div class="hms-table-wrap"><table class="hms-table">
        <thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead>
        <tbody>${rows.join('') || `<tr><td colspan="${heads.length}"><div class="hms-empty"><p class="mb-0">${empty}</p></div></td></tr>`}</tbody>
      </table></div></div>`;

    const STATUS = { pending: ['Pending Verification', 'warning'], approved: ['Verified', 'success'], rejected: ['Rejected', 'danger'] };

    const views = {
      registrations() {
        const rows = data.registrations.filter(r => !filter || r.status === filter);
        return `
          <div class="mb-3"><select class="form-select form-select-sm" style="width:auto" id="regFilter" aria-label="Filter by status">
            ${[['pending', 'Pending Verification'], ['approved', 'Verified'], ['rejected', 'Rejected'], ['', 'All requests']].map(([v, l]) => `<option value="${v}" ${v === filter ? 'selected' : ''}>${l}</option>`).join('')}
          </select></div>
          ${table(['Student', 'Enrollment', 'Course', 'Hostel', 'Sent', 'Status', ''], rows.map(r => `
            <tr>
              <td><div class="fw-semibold">${esc(r.name)}</div><div class="small text-muted">${esc(r.email)}</div></td>
              <td>${esc(r.enrollment_no)}</td>
              <td>${esc(r.course)} ${esc(r.branch)}<div class="small text-muted">${esc(r.year)}, ${esc(r.semester)}</div></td>
              <td>${esc(r.hostel_type)}</td>
              <td>${when(r.created_at)}</td>
              <td>${badge(...STATUS[r.status])}</td>
              <td class="text-end"><button class="btn btn-soft-primary btn-sm" data-review="${r.id}">${r.status === 'pending' && isAdmin ? 'Review' : 'View'}</button></td>
            </tr>`), filter === 'pending' ? 'No registrations are waiting for verification.' : 'No registrations here.')}`;
      },

      resets: () => table(['Account', 'Role', 'Phone', 'Asked', ''], data.resets.map(r => `
        <tr>
          <td><div class="fw-semibold">${esc(r.name)}</div><div class="small text-muted">${esc(r.user_id)} · ${esc(r.email)}</div></td>
          <td>${esc(ROLES[r.role])}</td><td>${esc(r.phone || '—')}</td><td>${when(r.created_at)}</td>
          <td class="text-end text-nowrap"><button class="btn btn-primary btn-sm" data-link="${esc(r.user_id)}" data-name="${esc(r.name)}">Create link</button>
          <button class="btn btn-outline-secondary btn-sm" data-dismiss-reset="${r.id}">Dismiss</button></td>
        </tr>`), 'Nobody is waiting for a password link.'),

      accounts: () => `
        <div class="hms-card mb-3"><div class="hms-card-body">
          <form id="accountForm" class="row g-3 align-items-end">
            <div class="col-md-3"><label class="form-label" for="acName">Full name</label><input class="form-control" id="acName" name="name" required maxlength="120"></div>
            <div class="col-md-3"><label class="form-label" for="acEmail">Email</label><input type="email" class="form-control" id="acEmail" name="email" required maxlength="190"></div>
            <div class="col-md-2"><label class="form-label" for="acRole">Role</label><select class="form-select" id="acRole" name="role"><option value="warden">Warden</option><option value="staff">Hostel Staff</option><option value="admin">Admin</option></select></div>
            <div class="col-md-2"><label class="form-label" for="acDesig">Designation</label><input class="form-control" id="acDesig" name="designation" required maxlength="120"></div>
            <div class="col-md-2"><button class="btn btn-primary w-100" type="submit">Create</button></div>
          </form>
          <p class="small text-muted mt-3 mb-0">The person gets an email with a link to set their own password. Students register on the website instead.</p>
        </div></div>
        ${table(['Account', 'Role', 'Last login', 'Status', ''], data.accounts.map(a => `
          <tr>
            <td><div class="fw-semibold">${esc(a.name)}</div><div class="small text-muted">${esc(a.id)} · ${esc(a.email)}</div></td>
            <td>${esc(ROLES[a.role])}</td><td>${when(a.last_login_at)}</td>
            <td>${a.status === 'active' ? badge('Active', 'success') : badge('Disabled', 'danger')}</td>
            <td class="text-end text-nowrap">${a.status === 'active' ? `<button class="btn btn-soft-primary btn-sm" data-link="${esc(a.id)}" data-name="${esc(a.name)}">Password link</button>` : ''}
            ${a.id === user.id || a.email.endsWith('.example') ? '' : `<button class="btn btn-outline-secondary btn-sm" data-account="${esc(a.id)}" data-status="${a.status === 'active' ? 'disabled' : 'active'}">${a.status === 'active' ? 'Disable' : 'Enable'}</button>`}</td>
          </tr>`), 'No accounts.')}`
    };

    function render() {
      const counts = {
        registrations: data.registrations.filter(r => r.status === 'pending').length,
        resets: data.resets.length
      };
      content.querySelectorAll('[data-count]').forEach(el => {
        el.textContent = counts[el.dataset.count] || '';
        el.hidden = !counts[el.dataset.count];
      });
      const total = counts.registrations + counts.resets;
      const navBadge = document.querySelector('#hmsSidebar a[href*="approvals.html"] .hms-nav-badge');
      if (navBadge) { navBadge.textContent = total || ''; navBadge.hidden = !total; }
      content.querySelectorAll('[data-tab]').forEach(b => {
        b.classList.toggle('active', b.dataset.tab === tab);
        b.setAttribute('aria-selected', b.dataset.tab === tab);
      });
      panel.setAttribute('aria-labelledby', 'tab-' + tab);
      panel.innerHTML = views[tab]();
    }

    /* ---------- Registration review ---------- */
    function review(id) {
      const r = data.registrations.find(x => x.id === id);
      const details = [['Role', 'Student'], ['Enrollment number', r.enrollment_no], ['Email', r.email], ['Mobile', r.phone], ['Course', `${r.course} ${r.branch}`],
        ['Year / Semester', `${r.year}, ${r.semester}`], ['Gender', r.gender], ['Hostel', r.hostel_type], ['Sent', when(r.created_at)]];
      document.getElementById('regTitle').textContent = r.name;
      document.getElementById('regBody').innerHTML = `
        <div class="row g-4">
          ${r.photo_file ? `<div class="col-md-4"><img src="/api/files/photo/${esc(r.photo_file)}" alt="Photo of ${esc(r.name)}" class="rounded-3 w-100" style="max-height:220px;object-fit:cover"></div>` : ''}
          <div class="${r.photo_file ? 'col-md-8' : 'col-12'}"><dl class="row mb-0">${details.map(([k, v]) => `<dt class="col-5 small text-muted fw-normal">${k}</dt><dd class="col-7 fw-semibold" style="overflow-wrap:anywhere">${esc(v)}</dd>`).join('')}</dl>
            ${r.status === 'pending' && !isAdmin ? `<p class="mb-0">${badge(...STATUS.pending)} Only the admin can verify or reject a registration.</p>` : r.status === 'pending' ? `<label class="form-label mt-2" for="rejectNote">Reason (needed only to reject; the student sees it)</label><input class="form-control" id="rejectNote" maxlength="300">`
              : `<p class="mb-0">${badge(...STATUS[r.status])} by ${esc(r.reviewed_by || '—')}, ${when(r.reviewed_at)}${r.student_id ? ` · ${esc(r.student_id)}` : ''}${r.review_note ? `<br>Reason: ${esc(r.review_note)}` : ''}</p>`}
          </div>
        </div>`;
      const footer = document.getElementById('regFooter');
      const canDecide = isAdmin && r.status === 'pending';
      footer.innerHTML = canDecide
        ? '<button class="btn btn-soft-danger" id="rejectReg">Reject</button><button class="btn btn-primary" id="approveReg">Verify and activate</button>'
        : '<button class="btn btn-outline-secondary" data-bs-dismiss="modal">Close</button>';
      if (canDecide) {
        document.getElementById('approveReg').addEventListener('click', async e => {
          const res = await act(e.currentTarget, `/api/admin/registrations/${id}/approve`, {});
          if (!res) return;
          regModal.hide();
          HMS.showToast(`${r.name} can now login. Student ID: ${res.studentId}`, 'success');
        });
        document.getElementById('rejectReg').addEventListener('click', async e => {
          const input = document.getElementById('rejectNote');
          if (input.value.trim().length < 3) { HMS.showToast('Please write a reason first.', 'warning'); input.focus(); return; }
          if (await act(e.currentTarget, `/api/admin/registrations/${id}/reject`, { note: input.value.trim() }, 'Registration rejected.')) regModal.hide();
        });
      }
      regModal.show();
    }

    /* ---------- Events ---------- */
    content.querySelector('.hms-tabs').addEventListener('click', e => {
      const btn = e.target.closest('[data-tab]');
      if (!btn) return;
      tab = btn.dataset.tab;
      history.replaceState(null, '', '?tab=' + tab);
      if (data) render();
    });

    panel.addEventListener('change', e => {
      if (e.target.id === 'regFilter') { filter = e.target.value; render(); }
    });

    panel.addEventListener('click', async e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const d = btn.dataset;
      if (d.review) review(Number(d.review));
      else if (d.dismissReset) act(btn, `/api/admin/resets/${d.dismissReset}/dismiss`, {}, 'Request dismissed.');
      else if (d.link) {
        const res = await act(btn, `/api/admin/users/${encodeURIComponent(d.link)}/reset-link`, {});
        if (res) showLink(res, d.name);
      } else if (d.account) {
        const off = d.status === 'disabled';
        if (await HMS.confirmAction(off ? 'Disable Account' : 'Enable Account', off ? 'This person is signed out and cannot login again until you enable the account.' : 'This person will be able to login again.', off ? 'Disable' : 'Enable', off ? 'danger' : 'primary')) {
          act(btn, `/api/admin/accounts/${encodeURIComponent(d.account)}/status`, { status: d.status }, off ? 'Account disabled.' : 'Account enabled.');
        }
      }
    });

    panel.addEventListener('submit', async e => {
      e.preventDefault();
      const form = e.target;
      const button = form.querySelector('[type=submit]');
      const body = new FormData(form);
      if (form.id === 'accountForm') {
        const res = await act(button, '/api/admin/accounts', Object.fromEntries(body));
        if (res) showLink(res, body.get('name'));
      }
    });

    load();
  }

  window.HMSApprovals = { init };
})(window);
