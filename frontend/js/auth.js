/* ============================================================================
   SISTec Hostel Portal
   auth.js — Signed-in user, dashboard data and page access

   The server puts window.HMS_BOOT (user + data) into every protected page and
   checks every change again. The role checks here only decide what to show.
   ============================================================================ */

(function (window) {
  'use strict';

  const THEME_KEY = 'crestview_hms_theme';
  const boot = window.HMS_BOOT || null;
  // Written only through logActivity / the server, never by comparing lists
  const SERVER_OWNED = ['meta', 'users', 'activities', 'auditLogs', 'notifications'];

  // Helper: get relative root prefix whether page is at / or /pages/
  function getBasePath() {
    const path = window.location.pathname.replace(/\\/g, '/');
    return path.includes('/pages/') ? '../' : '';
  }

  /* ---------- Data store ---------- */
  let cache = JSON.stringify(boot ? boot.db : {});
  let queue = { ops: [], logs: [], reads: [] };
  let timer = null;
  let sending = Promise.resolve(true);  // true when the last request was saved

  function keyOf(collection, item) {
    if (collection === 'attendance') return `${item.date}|${item.studentId}`;
    if (collection === 'messMenu') return item.day;
    return String(item.id);
  }

  // Send everything changed in this tick as one request, so it saves together or not at all
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(flush, 0);
  }

  function flush() {
    clearTimeout(timer);
    if (!queue.ops.length && !queue.logs.length && !queue.reads.length) return;
    const body = JSON.stringify(queue);
    queue = { ops: [], logs: [], reads: [] };
    sending = sending.then(() => fetch('/api/store/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'HMS' },
      body,
      keepalive: body.length < 60000
    })).then(async res => {
      if (res.ok) return true;
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        window.location.href = '/pages/login.html?next=' + encodeURIComponent(location.pathname + location.search);
        return false;
      }
      return saveFailed(data.message || 'The change could not be saved.');
    }).catch(() => saveFailed('Could not reach the server. Your last change was not saved.'));
  }

  // The page already shows the change, so reload to show what is really stored
  function saveFailed(message) {
    if (window.HMS && HMS.showToast) HMS.showToast(message, 'danger');
    setTimeout(() => location.reload(), 2600);
    return false;
  }

  window.addEventListener('pagehide', flush);

  const HMSStore = {
    // Always a fresh copy: changes count only after saveDB()
    getDB() {
      return JSON.parse(cache);
    },

    // Sends what is waiting; resolves to true once the server has saved it
    whenSaved() {
      flush();
      return sending;
    },

    saveDB(db) {
      const before = JSON.parse(cache);
      Object.keys(before).forEach(name => {
        if (name === 'notifications') {
          (db.notifications || []).forEach(n => {
            const old = before.notifications.find(x => x.id === n.id);
            if (old && n.read && !old.read) { old.read = true; queue.reads.push(n.id); }
          });
          return;
        }
        if (SERVER_OWNED.includes(name) || !Array.isArray(db[name])) return;

        const oldItems = new Map(before[name].map(x => [keyOf(name, x), JSON.stringify(x)]));
        const newKeys = new Set(db[name].map(x => keyOf(name, x)));
        const firstOld = db[name].findIndex(x => oldItems.has(keyOf(name, x)));
        oldItems.forEach((_, key) => {
          if (!newKeys.has(key)) queue.ops.push({ op: 'delete', collection: name, key });
        });
        db[name].forEach((item, i) => {
          const old = oldItems.get(keyOf(name, item));
          if (old === JSON.stringify(item)) return;
          queue.ops.push({ op: 'upsert', collection: name, data: item, isNew: old === undefined, front: firstOld === -1 || i < firstOld });
        });
        before[name] = db[name];
      });
      cache = JSON.stringify(before);
      schedule();
    },

    logActivity(icon, tone, title, moduleName, severity) {
      const db = JSON.parse(cache);
      const user = HMSAuth.getCurrentUser();
      const level = severity || (tone === 'red' ? 'Danger' : tone === 'green' ? 'Success' : tone === 'amber' ? 'Warning' : 'Info');
      db.activities.unshift({ id: 'ACT-' + Date.now(), icon: icon || 'bi-info-circle', tone: tone || 'blue', title, time: 'Just now' });
      if (user.role === 'admin') {
        db.auditLogs.unshift({ id: 'AUD-' + Date.now(), time: new Date().toISOString(), user: user.name, role: user.role, module: moduleName || 'System', action: title, severity: level });
      }
      cache = JSON.stringify(db);
      queue.logs.push({ icon, tone, title, module: moduleName, severity: level });
      schedule();
    }
  };

  // Role-Based Access Control (RBAC) Matrix
  const HMSPermissions = {
    admin: {
      label: 'Admin',
      dashboardPage: 'admin-dashboard.html',
      pages: ['dashboard', 'students', 'rooms', 'attendance', 'mess', 'fees', 'gatepass', 'leave', 'inventory', 'visitors', 'staff', 'complaints', 'calendar', 'notices', 'idcard', 'reports', 'audit', 'approvals', 'profile'],
      actions: [
        'manage_students', 'manage_rooms', 'manage_attendance', 'manage_mess',
        'manage_fees', 'approve_gatepass', 'approve_leave', 'manage_inventory', 'manage_visitors', 'manage_staff',
        'manage_complaints', 'manage_calendar', 'manage_notices', 'view_reports',
        'view_audit', 'export_data'
      ]
    },
    warden: {
      label: 'Warden',
      dashboardPage: 'warden-dashboard.html',
      pages: ['dashboard', 'students', 'rooms', 'attendance', 'mess', 'fees', 'gatepass', 'leave', 'inventory', 'visitors', 'staff', 'complaints', 'calendar', 'notices', 'idcard', 'reports', 'approvals', 'profile'],
      actions: [
        'manage_students', 'manage_rooms', 'manage_attendance', 'manage_mess',
        'manage_fees', 'approve_gatepass', 'approve_leave', 'manage_inventory', 'manage_visitors', 'manage_staff',
        'manage_complaints', 'manage_calendar', 'manage_notices', 'view_reports',
        'export_data'
      ]
    },
    student: {
      label: 'Student',
      dashboardPage: 'student-dashboard.html',
      pages: ['dashboard', 'attendance', 'mess', 'fees', 'gatepass', 'leave', 'complaints', 'calendar', 'notices', 'idcard', 'profile'],
      actions: [
        'view_own_attendance', 'submit_mess_feedback', 'view_own_fees',
        'submit_gatepass', 'submit_leave', 'submit_complaint'
      ]
    },
    staff: {
      label: 'Staff',
      dashboardPage: 'staff-dashboard.html',
      pages: ['dashboard', 'rooms', 'mess', 'inventory', 'visitors', 'complaints', 'calendar', 'notices', 'profile'],
      actions: [
        'view_rooms', 'update_inventory', 'manage_mess', 'manage_visitors', 'update_complaint_status', 'submit_mess_feedback'
      ]
    }
  };

  /* ---------- Signed-in user and page access ---------- */
  const HMSAuth = {
    getBasePath,
    THEME_KEY,

    getDashboardUrl(role) {
      const cfg = HMSPermissions[role] || HMSPermissions.student;
      return getBasePath() + cfg.dashboardPage;
    },

    getCurrentUser() {
      return boot ? boot.user : null;
    },

    async logout() {
      flush();
      await sending;
      try {
        await fetch('/api/logout', { method: 'POST', headers: { 'X-Requested-With': 'HMS' } });
        window.location.replace('/pages/login.html');
      } catch (e) {
        HMS.showToast('Could not reach the server, so you are still signed in.', 'danger');
      }
    },

    canAccessPage(pageKey, role) {
      const user = this.getCurrentUser();
      const r = role || (user && user.role);
      return !!HMSPermissions[r] && HMSPermissions[r].pages.includes(pageKey);
    },

    hasPermission(action, role) {
      const user = this.getCurrentUser();
      const r = role || (user && user.role);
      return !!HMSPermissions[r] && HMSPermissions[r].actions.includes(action);
    },

    requireAuth(pageKey, allowedRoles) {
      const user = this.getCurrentUser();
      if (!user) {
        window.location.replace(getBasePath() + 'login.html');
        return false;
      }
      if (allowedRoles && !allowedRoles.includes(user.role)) return 'forbidden';
      return !pageKey || this.canAccessPage(pageKey, user.role) ? true : 'forbidden';
    }
  };

  window.HMSStore = HMSStore;
  window.HMSPermissions = HMSPermissions;
  window.HMSAuth = HMSAuth;

  // A page restored by the Back button may belong to a session that has ended
  window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
})(window);
