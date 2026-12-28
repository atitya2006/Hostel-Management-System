/* ============================================================================
   SISTec Hostel Portal
   main.js — Shared App Shell, Navigation, Theme, Toasts, Confirm & Utilities
   ============================================================================ */

(function (window) {
  'use strict';

  // Apply persisted theme immediately (prevents flash)
  function applySavedTheme() {
    const saved = localStorage.getItem(HMSAuth.THEME_KEY) || 'light';
    document.documentElement.setAttribute('data-theme', saved);
    document.documentElement.setAttribute('data-bs-theme', saved);
    updateThemeIcons(saved);
  }

  function updateThemeIcons(theme) {
    document.querySelectorAll('[data-theme-icon]').forEach(el => {
      el.className = theme === 'dark' ? 'bi bi-sun-fill' : 'bi bi-moon-stars-fill';
    });
  }

  function toggleTheme() {
    const curr = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = curr === 'dark' ? 'light' : 'dark';
    localStorage.setItem(HMSAuth.THEME_KEY, next);
    document.documentElement.setAttribute('data-theme', next);
    document.documentElement.setAttribute('data-bs-theme', next);
    updateThemeIcons(next);
    // Notify canvas charts to redraw for new theme colors
    window.dispatchEvent(new CustomEvent('hms:themechange', { detail: { theme: next } }));
  }

  // Run immediately on script load
  applySavedTheme();

  // HTML Escape Helper
  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getInitials(name) {
    if (!name) return 'U';
    return name.trim().split(/\s+/).slice(0, 2).map(p => p[0].toUpperCase()).join('');
  }

  function formatCurrency(num) {
    const n = Number(num || 0);
    return '₹' + n.toLocaleString('en-IN');
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function formatDateTime(dtStr) {
    if (!dtStr) return '—';
    const d = new Date(dtStr);
    if (isNaN(d.getTime())) return dtStr;
    return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function statusBadge(status) {
    const map = {
      'Active': 'badge-success',
      'Present': 'badge-success',
      'Paid': 'badge-success',
      'Approved': 'badge-success',
      'Resolved': 'badge-success',
      'Available': 'badge-success',
      'Pending': 'badge-warning',
      'Partial': 'badge-warning',
      'On Leave': 'badge-warning',
      'Leave': 'badge-warning',
      'In Progress': 'badge-info',
      'Occupied': 'badge-primary',
      'Absent': 'badge-danger',
      'Overdue': 'badge-danger',
      'Rejected': 'badge-danger',
      'Maintenance': 'badge-danger',
      'Urgent': 'badge-danger',
      'High': 'badge-danger',
      'Medium': 'badge-warning',
      'Low': 'badge-info',
      'Verified': 'badge-success',
      'Pending Verification': 'badge-warning',
      'Good': 'badge-success',
      'Needs repair': 'badge-warning',
      'Damaged': 'badge-danger',
      'Low stock': 'badge-danger',
      'Normal': 'badge-primary',
      'Inactive': 'badge-neutral'
    };
    const cls = map[status] || 'badge-neutral';
    return `<span class="hms-badge ${cls}">${escapeHtml(status)}</span>`;
  }

  // Toast Notification System
  function showToast(message, type) {
    let container = document.getElementById('hmsToastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'hmsToastContainer';
      container.className = 'hms-toast-container';
      document.body.appendChild(container);
    }
    const icons = {
      success: 'bi-check-circle-fill text-success',
      danger: 'bi-x-circle-fill text-danger',
      warning: 'bi-exclamation-triangle-fill text-warning',
      info: 'bi-info-circle-fill text-primary'
    };
    const t = type || 'info';
    const el = document.createElement('div');
    el.className = `hms-toast ${t}`;
    el.innerHTML = `
      <i class="bi ${icons[t] || icons.info} fs-5"></i>
      <div class="flex-grow-1 small fw-medium">${escapeHtml(message)}</div>
      <button type="button" class="btn-close btn-sm" aria-label="Close"></button>
    `;
    container.appendChild(el);
    const closeBtn = el.querySelector('.btn-close');
    const remove = () => el.remove();
    closeBtn.addEventListener('click', remove);
    setTimeout(remove, 3800);
  }

  // Reusable Bootstrap Confirmation Modal
  function confirmAction(title, message, confirmText, confirmVariant) {
    return new Promise(resolve => {
      let modalEl = document.getElementById('hmsConfirmModal');
      if (!modalEl) {
        modalEl = document.createElement('div');
        modalEl.id = 'hmsConfirmModal';
        modalEl.className = 'modal fade';
        modalEl.tabIndex = -1;
        modalEl.innerHTML = `
          <div class="modal-dialog modal-dialog-centered modal-sm">
            <div class="modal-content">
              <div class="modal-header border-0 pb-1">
                <h5 class="modal-title fs-6 fw-bold" id="hmsConfirmTitle">Confirm</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
              </div>
              <div class="modal-body text-secondary small pt-1" id="hmsConfirmMsg"></div>
              <div class="modal-footer border-0 pt-1">
                <button type="button" class="btn btn-outline-secondary btn-sm" data-bs-dismiss="modal">Cancel</button>
                <button type="button" class="btn btn-sm" id="hmsConfirmOk">Confirm</button>
              </div>
            </div>
          </div>
        `;
        document.body.appendChild(modalEl);
      }
      modalEl.querySelector('#hmsConfirmTitle').textContent = title || 'Are you sure?';
      modalEl.querySelector('#hmsConfirmMsg').textContent = message || '';
      const okBtn = modalEl.querySelector('#hmsConfirmOk');
      okBtn.className = `btn btn-sm btn-${confirmVariant || 'danger'}`;
      okBtn.textContent = confirmText || 'Confirm';

      const bsModal = new bootstrap.Modal(modalEl);
      let resolved = false;

      const onOk = () => {
        resolved = true;
        bsModal.hide();
        resolve(true);
      };
      const onHide = () => {
        okBtn.removeEventListener('click', onOk);
        modalEl.removeEventListener('hidden.bs.modal', onHide);
        if (!resolved) resolve(false);
      };
      okBtn.addEventListener('click', onOk);
      modalEl.addEventListener('hidden.bs.modal', onHide);
      bsModal.show();
    });
  }

  // CSV Export Helper
  function exportCSV(filename, headers, rows) {
    const esc = val => `"${String(val === null || val === undefined ? '' : val).replace(/"/g, '""')}"`;
    const csv = [headers.map(esc).join(',')]
      .concat(rows.map(r => r.map(esc).join(',')))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Exported ${filename}`, 'success');
  }

  // Excel (.xls) Export Helper (opens natively in Excel / Sheets)
  function exportExcel(filename, title, headers, rows) {
    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="UTF-8"></head>
      <body>
        <h2>${escapeHtml(title || 'SISTec Hostel Report')}</h2>
        <p>Generated: ${new Date().toLocaleString('en-IN')}</p>
        <table border="1" cellpadding="6" cellspacing="0">
          <thead><tr style="background:#0b1f3a;color:#ffffff;font-weight:bold;">
            ${headers.map(h => `<th>${escapeHtml(h)}</th>`).join('')}
          </tr></thead>
          <tbody>
            ${rows.map(r => `<tr>${r.map(c => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('')}
          </tbody>
        </table>
      </body></html>`;
    const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.endsWith('.xls') ? filename : filename + '.xls';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Exported ${a.download}`, 'success');
  }

  // Deterministic Offline SVG QR Matrix Generator (Zero external APIs)
  function renderQRCode(container, text, size) {
    if (!container) return;
    const sz = size || 128;
    const modules = 25;
    const cell = sz / modules;
    const str = String(text || 'SISTEC-HMS');

    // Simple seeded PRNG from string hash
    let hash = 2166136261;
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const rand = () => {
      hash = (hash * 1664525 + 1013904223) >>> 0;
      return hash / 4294967296;
    };

    const grid = Array.from({ length: modules }, () => Array(modules).fill(false));
    const drawFinder = (ox, oy) => {
      for (let y = 0; y < 7; y++) {
        for (let x = 0; x < 7; x++) {
          const border = x === 0 || x === 6 || y === 0 || y === 6;
          const inner = x >= 2 && x <= 4 && y >= 2 && y <= 4;
          grid[oy + y][ox + x] = border || inner;
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(modules - 7, 0);
    drawFinder(0, modules - 7);

    // Timing patterns
    for (let i = 8; i < modules - 8; i++) {
      grid[6][i] = i % 2 === 0;
      grid[i][6] = i % 2 === 0;
    }
    // Data modules
    for (let y = 0; y < modules; y++) {
      for (let x = 0; x < modules; x++) {
        const inTL = x < 8 && y < 8;
        const inTR = x >= modules - 8 && y < 8;
        const inBL = x < 8 && y >= modules - 8;
        if (inTL || inTR || inBL || x === 6 || y === 6) continue;
        grid[y][x] = rand() > 0.48;
      }
    }

    let rects = '';
    for (let y = 0; y < modules; y++) {
      for (let x = 0; x < modules; x++) {
        if (grid[y][x]) {
          rects += `<rect x="${(x * cell).toFixed(2)}" y="${(y * cell).toFixed(2)}" width="${(cell + 0.08).toFixed(2)}" height="${(cell + 0.08).toFixed(2)}" fill="#0b1f3a"/>`;
        }
      }
    }
    container.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="${sz}" height="${sz}" viewBox="0 0 ${sz} ${sz}" role="img" aria-label="QR Code">${rects}</svg>`;
  }

  // Reusable Pagination Helper
  function paginate(items, page, pageSize) {
    const size = pageSize || 8;
    const totalPages = Math.max(1, Math.ceil(items.length / size));
    const current = Math.min(Math.max(1, page || 1), totalPages);
    const start = (current - 1) * size;
    return {
      page: current,
      totalPages,
      total: items.length,
      start: items.length ? start + 1 : 0,
      end: Math.min(start + size, items.length),
      slice: items.slice(start, start + size)
    };
  }

  // Global Search Modal (Ctrl+K)
  function initGlobalSearch(user, base) {
    if (document.getElementById('hmsGlobalSearchModal')) return;
    const modalEl = document.createElement('div');
    modalEl.id = 'hmsGlobalSearchModal';
    modalEl.className = 'modal fade';
    modalEl.tabIndex = -1;
    modalEl.innerHTML = `
      <div class="modal-dialog modal-dialog-centered modal-lg">
        <div class="modal-content overflow-hidden">
          <div class="p-3 border-bottom d-flex align-items-center gap-2" style="border-color:var(--border-color)!important;">
            <i class="bi bi-search text-primary fs-5"></i>
            <input type="text" class="form-control border-0 shadow-none bg-transparent" id="hmsGlobalSearchInput" placeholder="Search students, rooms, staff, visitors, notices, complaints...">
            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
          </div>
          <div class="p-2" id="hmsGlobalSearchResults" style="max-height: 380px; overflow-y: auto;"></div>
          <div class="px-3 py-2 border-top small text-muted d-flex justify-content-between" style="background:var(--bg-subtle); border-color:var(--border-color)!important;">
            <span>Quick search filtered by your <strong>${escapeHtml(HMSPermissions[user.role].label)}</strong> access</span>
            <span>ESC to close</span>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modalEl);

    const bsModal = new bootstrap.Modal(modalEl);
    const input = modalEl.querySelector('#hmsGlobalSearchInput');
    const resultsBox = modalEl.querySelector('#hmsGlobalSearchResults');

    function renderResults(q) {
      const db = HMSStore.getDB();
      const term = (q || '').trim().toLowerCase();
      const hits = [];

      const pushIfAllowed = (pageKey, icon, tone, title, sub, href) => {
        if (!HMSAuth.canAccessPage(pageKey, user.role)) return;
        hits.push({ icon, tone, title, sub, href });
      };

      if (!term) {
        pushIfAllowed('students', 'bi-people-fill', 'tone-blue', 'Student Management', 'View and manage resident profiles', `${base}pages/students.html`);
        pushIfAllowed('rooms', 'bi-door-closed-fill', 'tone-green', 'Room & Bed Allocation', 'Check availability and transfer beds', `${base}pages/rooms.html`);
        pushIfAllowed('visitors', 'bi-person-vcard', 'tone-amber', 'Visitor Management', 'Check-in and check-out logs', `${base}pages/visitors.html`);
        pushIfAllowed('calendar', 'bi-calendar-event', 'tone-purple', 'Event & Holiday Calendar', 'Hostel schedule and holidays', `${base}pages/calendar.html`);
        pushIfAllowed('idcard', 'bi-qr-code', 'tone-info', 'Digital Student ID Card', 'QR code enabled digital ID', `${base}pages/idcard.html`);
        pushIfAllowed('reports', 'bi-file-earmark-bar-graph', 'tone-green', 'Reports & Exports', 'PDF, Excel and CSV exports', `${base}pages/reports.html`);
      } else {
        db.students.forEach(s => {
          if ([s.name, s.id, s.roomNumber, s.course, s.email].some(v => (v || '').toLowerCase().includes(term))) {
            pushIfAllowed('students', 'bi-person-fill', 'tone-blue', `${s.name} (${s.id})`, `Room ${s.roomNumber || 'Unassigned'} • ${s.course}`, `${base}pages/students.html`);
          }
        });
        db.rooms.forEach(r => {
          if ([r.number, r.block, r.type, r.status].some(v => (v || '').toLowerCase().includes(term))) {
            pushIfAllowed('rooms', 'bi-door-open-fill', 'tone-green', `Room ${r.number} — ${r.type}`, `${r.block} • ${r.status}`, `${base}pages/rooms.html`);
          }
        });
        db.visitors.forEach(v => {
          if ([v.name, v.phone, v.purpose, v.status].some(x => (x || '').toLowerCase().includes(term))) {
            pushIfAllowed('visitors', 'bi-person-vcard', 'tone-amber', `Visitor: ${v.name}`, `${v.relation} • ${v.status}`, `${base}pages/visitors.html`);
          }
        });
        db.notices.forEach(n => {
          if ([n.title, n.category, n.content].some(x => (x || '').toLowerCase().includes(term))) {
            pushIfAllowed('notices', 'bi-megaphone-fill', 'tone-purple', n.title, `${n.category} • ${formatDate(n.date)}`, `${base}pages/notices.html`);
          }
        });
        db.complaints.forEach(c => {
          if ([c.id, c.subject, c.room, c.category].some(x => (x || '').toLowerCase().includes(term))) {
            pushIfAllowed('complaints', 'bi-tools', 'tone-red', `${c.subject} (${c.room})`, `${c.category} • ${c.status}`, `${base}pages/complaints.html`);
          }
        });
      }

      resultsBox.innerHTML = hits.length
        ? hits.slice(0, 10).map(h => `
            <a href="${h.href}" class="global-search-result">
              <div class="hms-timeline-dot ${h.tone}"><i class="bi ${h.icon}"></i></div>
              <div class="min-w-0 flex-grow-1">
                <div class="fw-semibold small text-truncate">${escapeHtml(h.title)}</div>
                <div class="text-muted" style="font-size:12px;">${escapeHtml(h.sub)}</div>
              </div>
              <i class="bi bi-arrow-return-left text-muted small"></i>
            </a>
          `).join('')
        : `<div class="p-4 text-center text-muted small">No matching results found for "<strong>${escapeHtml(q)}</strong>".</div>`;
    }

    const triggerBtn = document.getElementById('globalSearchTrigger');
    if (triggerBtn) {
      triggerBtn.addEventListener('click', () => {
        bsModal.show();
        setTimeout(() => { input.focus(); renderResults(input.value); }, 180);
      });
    }
    input.addEventListener('input', () => renderResults(input.value));
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        bsModal.show();
        setTimeout(() => { input.focus(); renderResults(input.value); }, 180);
      }
    });
  }

  // Get Navigation Items Filtered by Role
  function getNavGroups(role, base) {
    const db = HMSStore.getDB();
    const pendingGatepass = db.gatepasses.filter(g => g.status === 'Pending').length;
    const pendingLeave = db.leaves.filter(l => l.status === 'Pending').length;
    const openComplaints = db.complaints.filter(c => c.status !== 'Resolved').length;
    const activeVisitors = (db.visitors || []).filter(v => v.status === 'Checked In').length;

    const dashUrl = HMSAuth.getDashboardUrl(role);
    const groups = [
      {
        heading: 'Overview',
        items: [
          { key: 'dashboard', label: 'Dashboard', icon: 'bi-grid-1x2-fill', href: dashUrl },
          { key: 'approvals', label: 'Approvals & Requests', icon: 'bi-person-check-fill', href: `${base}pages/approvals.html`, badge: db.meta.pendingApprovals || null },
          { key: 'reports', label: 'Reports & Export', icon: 'bi-file-earmark-bar-graph-fill', href: `${base}pages/reports.html` }
        ]
      },
      {
        heading: 'Hostel Management',
        items: [
          { key: 'students', label: 'Students', icon: 'bi-people-fill', href: `${base}pages/students.html` },
          { key: 'rooms', label: role === 'staff' ? 'Rooms (View)' : 'Rooms', icon: 'bi-door-closed-fill', href: `${base}pages/rooms.html` },
          { key: 'attendance', label: role === 'student' ? 'My Attendance' : 'Attendance', icon: 'bi-calendar2-check-fill', href: `${base}pages/attendance.html` },
          { key: 'mess', label: 'Mess Menu', icon: 'bi-cup-hot-fill', href: `${base}pages/mess.html` },
          { key: 'inventory', label: 'Inventory', icon: 'bi-box-seam-fill', href: `${base}pages/inventory.html` },
          { key: 'fees', label: role === 'student' ? 'My Fees' : 'Fees & Payments', icon: 'bi-wallet2', href: `${base}pages/fees.html` }
        ]
      },
      {
        heading: 'Requests & Campus',
        items: [
          {
            key: 'gatepass',
            label: role === 'student' ? 'My Gate Pass' : 'Gate Passes',
            icon: 'bi-qr-code-scan',
            href: `${base}pages/gatepass.html`,
            badge: (role === 'admin' || role === 'warden') && pendingGatepass ? pendingGatepass : null
          },
          {
            key: 'leave',
            label: role === 'student' ? 'My Leave' : 'Leave Requests',
            icon: 'bi-calendar-x-fill',
            href: `${base}pages/leave.html`,
            badge: (role === 'admin' || role === 'warden') && pendingLeave ? pendingLeave : null
          },
          {
            key: 'visitors',
            label: 'Visitors Log',
            icon: 'bi-person-vcard-fill',
            href: `${base}pages/visitors.html`,
            badge: activeVisitors || null
          },
          { key: 'staff', label: 'Staff Directory', icon: 'bi-person-badge-fill', href: `${base}pages/staff.html` },
          {
            key: 'complaints',
            label: role === 'student' ? 'My Complaints' : 'Complaints',
            icon: 'bi-tools',
            href: `${base}pages/complaints.html`,
            badge: (role !== 'student' && openComplaints) ? openComplaints : null
          },
          { key: 'calendar', label: 'Event Calendar', icon: 'bi-calendar-event-fill', href: `${base}pages/calendar.html` },
          { key: 'notices', label: 'Notice Board', icon: 'bi-megaphone-fill', href: `${base}pages/notices.html` },
          { key: 'idcard', label: role === 'student' ? 'My Digital ID' : 'Student ID Cards', icon: 'bi-person-bounding-box', href: `${base}pages/idcard.html` }
        ]
      },
      {
        heading: 'System & Account',
        items: [
          { key: 'audit', label: 'Audit Logs', icon: 'bi-shield-check', href: `${base}pages/audit.html` },
          { key: 'profile', label: 'Profile Settings', icon: 'bi-gear-fill', href: `${base}pages/profile.html` }
        ]
      }
    ];

    return groups
      .map(g => ({
        heading: g.heading,
        items: g.items.filter(it => HMSAuth.canAccessPage(it.key, role))
      }))
      .filter(g => g.items.length > 0);
  }

  // Render Notification Dropdown HTML
  function renderNotificationsMarkup(user, base) {
    const db = HMSStore.getDB();
    const list = db.notifications.filter(n => !n.roles || n.roles.includes(user.role));
    const unread = list.filter(n => !n.read).length;

    const iconMap = {
      fee: ['bi-wallet2', 'tone-amber'],
      gatepass: ['bi-qr-code-scan', 'tone-blue'],
      mess: ['bi-cup-hot', 'tone-green'],
      attendance: ['bi-calendar-check', 'tone-info'],
      complaint: ['bi-tools', 'tone-red'],
      notice: ['bi-megaphone', 'tone-purple']
    };

    const itemsHtml = list.length
      ? list.slice(0, 6).map(n => {
          const [ic, tone] = iconMap[n.type] || ['bi-bell', 'tone-blue'];
          return `
            <div class="notif-item ${n.read ? '' : 'unread'}" data-notif-id="${n.id}" data-notif-link="${base + (n.link || 'pages/notices.html')}">
              <div class="notif-icon ${tone}"><i class="bi ${ic}"></i></div>
              <div class="min-w-0 flex-grow-1">
                <div class="d-flex justify-content-between align-items-center gap-2">
                  <span class="fw-semibold small text-truncate">${escapeHtml(n.title)}</span>
                  <span class="text-muted" style="font-size:10.5px; white-space:nowrap;">${escapeHtml(n.time)}</span>
                </div>
                <div class="text-muted small text-wrap" style="font-size:12px;">${escapeHtml(n.message)}</div>
              </div>
            </div>
          `;
        }).join('')
      : `<div class="p-4 text-center text-muted small">No notifications yet.</div>`;

    return {
      unread,
      html: `
        <div class="dropdown">
          <button class="btn-icon hms-notif-btn" type="button" data-bs-toggle="dropdown" aria-expanded="false" title="Notifications">
            <i class="bi bi-bell-fill"></i>
            ${unread > 0 ? `<span class="hms-notif-dot" id="hmsNotifCount">${unread}</span>` : ''}
          </button>
          <div class="dropdown-menu dropdown-menu-end notif-dropdown-menu">
            <div class="d-flex justify-content-between align-items-center px-3 py-2 border-bottom">
              <span class="fw-bold small">Notifications (${unread} new)</span>
              <button class="btn btn-link btn-sm p-0 text-decoration-none small" id="markAllReadBtn">Mark all read</button>
            </div>
            <div style="max-height: 330px; overflow-y: auto;">
              ${itemsHtml}
            </div>
            <div class="text-center p-2 border-top">
              <a href="${base}pages/notices.html" class="small fw-semibold">View Notice Board →</a>
            </div>
          </div>
        </div>
      `
    };
  }

  // Render Access Denied State
  function renderAccessDenied(user) {
    const dashUrl = HMSAuth.getDashboardUrl(user.role);
    const content = document.getElementById('hmsPageContent');
    if (!content) return;
    content.innerHTML = `
      <div class="hms-card">
        <div class="hms-empty py-5">
          <div class="hms-empty-icon tone-red mx-auto"><i class="bi bi-shield-lock-fill"></i></div>
          <h4 class="fw-bold mb-2">Access Restricted</h4>
          <p class="text-muted mx-auto mb-4" style="max-width: 440px;">
            Your current role (<strong>${escapeHtml(HMSPermissions[user.role].label)}</strong>) does not have permission to view or modify this module.
          </p>
          <a href="${dashUrl}" class="btn btn-primary">
            <i class="bi bi-arrow-left"></i> Return to My Dashboard
          </a>
        </div>
      </div>
    `;
  }

  // Initialize Shared App Shell on Every Authenticated Page
  function initAppShell(options) {
    const opts = options || {};
    const pageKey = opts.pageKey || 'dashboard';
    const guard = HMSAuth.requireAuth(pageKey, opts.allowedRoles);
    if (guard === false) return null; // redirected to login

    const user = HMSAuth.getCurrentUser();
    const base = HMSAuth.getBasePath();
    const db = HMSStore.getDB();

    const groups = getNavGroups(user.role, base);
    const navHtml = groups.map(g => `
      <div class="hms-nav-section">${escapeHtml(g.heading)}</div>
      ${g.items.map(it => `
        <a href="${it.href}" class="hms-nav-link ${it.key === pageKey ? 'active' : ''}" title="${escapeHtml(it.label)}">
          <i class="bi ${it.icon}"></i>
          <span class="hms-nav-text">${escapeHtml(it.label)}</span>
          ${it.badge ? `<span class="hms-nav-badge">${it.badge}</span>` : ''}
        </a>
      `).join('')}
    `).join('');

    const sidebarEl = document.getElementById('hmsSidebar');
    if (sidebarEl) {
      sidebarEl.innerHTML = `
        <div class="hms-sidebar-header">
          <a class="hms-logo-img" href="${HMSAuth.getDashboardUrl(user.role)}" title="My Dashboard"><img src="${base}assets/images/sistec-logo.webp" alt="SISTec"></a>
          <div class="hms-logo-text">
            <div class="hms-logo-title">SISTec</div>
            <div class="hms-logo-sub">Hostel Portal</div>
          </div>
        </div>
        <nav class="hms-sidebar-nav" aria-label="Primary Navigation">
          ${navHtml}
        </nav>
        <div class="hms-sidebar-footer">
          <div class="hms-user-mini">
            <div class="hms-avatar hms-avatar-sm">${escapeHtml(getInitials(user.name))}</div>
            <div class="hms-user-mini-info min-w-0 flex-grow-1">
              <div class="hms-user-mini-name">${escapeHtml(user.name)}</div>
              <div class="hms-user-mini-role">${escapeHtml(HMSPermissions[user.role].label)} • ${escapeHtml(user.id)}</div>
            </div>
            <button class="btn btn-sm p-1 text-white-50 border-0" id="sidebarLogoutBtn" title="Sign Out">
              <i class="bi bi-box-arrow-right fs-6"></i>
            </button>
          </div>
        </div>
      `;
    }

    const notif = renderNotificationsMarkup(user, base);
    const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';

    const topbarEl = document.getElementById('hmsTopbar');
    if (topbarEl) {
      topbarEl.innerHTML = `
        <div class="hms-topbar-left">
          <button class="btn-icon" id="sidebarToggleBtn" type="button" aria-label="Toggle Sidebar" title="Toggle Sidebar">
            <i class="bi bi-list fs-5"></i>
          </button>
          <div class="min-w-0">
            <h1 class="hms-topbar-title">${escapeHtml(opts.title || 'Dashboard')}</h1>
            <div class="hms-breadcrumb">
              <span>${escapeHtml(db.meta.academicYear)}</span>
              <i class="bi bi-chevron-right" style="font-size:10px;"></i>
              <span>${escapeHtml(opts.breadcrumb || opts.title || 'Overview')}</span>
            </div>
          </div>
        </div>
        <div class="hms-topbar-right">
          <button class="hms-search-trigger" id="globalSearchTrigger" type="button" title="Global Search (Ctrl+K)">
            <i class="bi bi-search"></i>
            <span class="search-label">Quick search...</span>
            <span class="hms-kbd">Ctrl K</span>
          </button>
          <span class="hms-role-pill">
            <i class="bi bi-shield-check"></i> ${escapeHtml(HMSPermissions[user.role].label)} Panel
          </span>
          <button class="btn-icon" id="themeToggleBtn" type="button" title="Toggle Dark / Light Mode">
            <i data-theme-icon class="bi ${currentTheme === 'dark' ? 'bi-sun-fill' : 'bi-moon-stars-fill'}"></i>
          </button>
          ${notif.html}
          <div class="dropdown">
            <button class="btn p-0 border-0 d-flex align-items-center gap-2" type="button" data-bs-toggle="dropdown" aria-expanded="false">
              <div class="hms-avatar hms-avatar-sm">${escapeHtml(getInitials(user.name))}</div>
              <div class="d-none d-md-block text-start lh-sm">
                <div class="fw-semibold small text-body">${escapeHtml(user.name)}</div>
                <div class="text-muted" style="font-size:11px;">${escapeHtml(user.designation || HMSPermissions[user.role].label)}</div>
              </div>
              <i class="bi bi-chevron-down small text-muted d-none d-md-inline"></i>
            </button>
            <ul class="dropdown-menu dropdown-menu-end" style="min-width: 210px;">
              <li class="px-3 py-2 border-bottom mb-1">
                <div class="fw-bold small">${escapeHtml(user.name)}</div>
                <div class="text-muted" style="font-size:11.5px;">${escapeHtml(user.email)}</div>
              </li>
              <li><a class="dropdown-item" href="${HMSAuth.getDashboardUrl(user.role)}"><i class="bi bi-grid-1x2"></i> My Dashboard</a></li>
              <li><a class="dropdown-item" href="${base}pages/profile.html"><i class="bi bi-person-gear"></i> Profile Settings</a></li>
              <li><hr class="dropdown-divider my-1"></li>
              <li><button class="dropdown-item text-danger" id="topbarLogoutBtn"><i class="bi bi-box-arrow-right"></i> Sign Out</button></li>
            </ul>
          </div>
        </div>
      `;
    }

    // Add backdrop for mobile drawer
    if (!document.querySelector('.hms-sidebar-backdrop')) {
      const bd = document.createElement('div');
      bd.className = 'hms-sidebar-backdrop';
      bd.addEventListener('click', () => document.body.classList.remove('sidebar-open'));
      document.body.appendChild(bd);
    }

    // Render footer if container exists
    const footerEl = document.getElementById('hmsFooter');
    if (footerEl) {
      footerEl.innerHTML = `
        <span>© 2026 ${escapeHtml(db.meta.institution)} — Hostel Management System</span>
        <span>Academic Session ${escapeHtml(db.meta.academicYear)}</span>
      `;
    }

    // Sidebar Toggle Listener
    const toggleBtn = document.getElementById('sidebarToggleBtn');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        if (window.innerWidth < 992) {
          document.body.classList.toggle('sidebar-open');
        } else {
          document.body.classList.toggle('sidebar-collapsed');
          localStorage.setItem('hms_sidebar_collapsed', document.body.classList.contains('sidebar-collapsed') ? '1' : '0');
        }
      });
    }
    if (window.innerWidth >= 992 && localStorage.getItem('hms_sidebar_collapsed') === '1') {
      document.body.classList.add('sidebar-collapsed');
    }

    // Theme Toggle
    const themeBtn = document.getElementById('themeToggleBtn');
    if (themeBtn) themeBtn.addEventListener('click', toggleTheme);

    // Logout buttons
    const out1 = document.getElementById('topbarLogoutBtn');
    const out2 = document.getElementById('sidebarLogoutBtn');
    if (out1) out1.addEventListener('click', () => HMSAuth.logout());
    if (out2) out2.addEventListener('click', () => HMSAuth.logout());

    // Mark All Read & Click Notification
    const markAll = document.getElementById('markAllReadBtn');
    if (markAll) {
      markAll.addEventListener('click', e => {
        e.stopPropagation();
        const data = HMSStore.getDB();
        data.notifications.forEach(n => {
          if (!n.roles || n.roles.includes(user.role)) n.read = true;
        });
        HMSStore.saveDB(data);
        document.querySelectorAll('.notif-item.unread').forEach(el => el.classList.remove('unread'));
        const badge = document.getElementById('hmsNotifCount');
        if (badge) badge.remove();
        showToast('All notifications marked as read.', 'success');
      });
    }

    document.querySelectorAll('.notif-item[data-notif-id]').forEach(el => {
      el.addEventListener('click', () => {
        const nid = el.getAttribute('data-notif-id');
        const link = el.getAttribute('data-notif-link');
        const data = HMSStore.getDB();
        const item = data.notifications.find(x => x.id === nid);
        if (item) {
          item.read = true;
          HMSStore.saveDB(data);
        }
        window.location.href = link;
      });
    });

    // Initialize Global Search Command Modal
    initGlobalSearch(user, base);

    if (guard === 'forbidden') {
      renderAccessDenied(user);
      return null;
    }
    return user;
  }

  // Next free ID after the highest one in use, e.g. STU-2026-011
  function nextId(prefix, items) {
    const used = items.filter(x => x.id.startsWith(prefix)).map(x => parseInt(x.id.slice(prefix.length), 10) || 0);
    return prefix + String(Math.max(0, ...used) + 1).padStart(3, '0');
  }

  // Expose Public API
  window.HMS = {
    applySavedTheme,
    toggleTheme,
    escapeHtml,
    nextId,
    getInitials,
    formatCurrency,
    formatDate,
    formatDateTime,
    statusBadge,
    showToast,
    confirmAction,
    exportCSV,
    exportExcel,
    renderQRCode,
    paginate,
    initAppShell,
    renderAccessDenied
  };
})(window);
