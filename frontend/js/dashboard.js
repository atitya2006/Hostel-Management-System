/* ============================================================================
   SISTec Hostel Portal
   dashboard.js — Interactive Canvas Charts & 4 Role-Based Dashboards
   ============================================================================ */

(function (window) {
  'use strict';

  function getChartColors() {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    return {
      text: dark ? '#cbd5e1' : '#475569',
      muted: dark ? '#64748b' : '#94a3b8',
      grid: dark ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)',
      surface: dark ? '#0e1c30' : '#ffffff',
      primary: '#2563eb',
      primaryLight: '#60a5fa',
      navy: dark ? '#38bdf8' : '#0b1f3a',
      success: '#059669',
      warning: '#d97706',
      danger: '#dc2626',
      info: '#0284c7'
    };
  }

  function setupCanvas(container) {
    if (!container) return null;
    container.innerHTML = '';
    const canvas = document.createElement('canvas');
    const tooltip = document.createElement('div');
    tooltip.className = 'hms-chart-tooltip';
    container.appendChild(canvas);
    container.appendChild(tooltip);

    const rect = container.getBoundingClientRect();
    const width = Math.max(rect.width || 320, 220);
    const height = Math.max(rect.height || 240, 180);
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    return { canvas, ctx, width, height, tooltip };
  }

  // Interactive Donut Chart (Vanilla Canvas)
  function drawDonutChart(containerId, segments, centerTitle, centerValue) {
    const container = document.getElementById(containerId);
    const setup = setupCanvas(container);
    if (!setup) return;
    const { canvas, ctx, width, height, tooltip } = setup;
    const colors = getChartColors();

    const total = segments.reduce((s, x) => s + Math.max(0, x.value), 0) || 1;
    const cx = width / 2;
    const cy = height / 2 - 12;
    const radius = Math.min(width, height) * 0.34;
    const thickness = Math.max(18, radius * 0.32);

    const arcs = [];
    let angle = -Math.PI / 2;
    segments.forEach(seg => {
      const slice = (Math.max(0, seg.value) / total) * Math.PI * 2;
      arcs.push({ ...seg, start: angle, end: angle + slice });
      angle += slice;
    });

    function render(hoverIdx) {
      ctx.clearRect(0, 0, width, height);
      arcs.forEach((a, i) => {
        if (a.value <= 0) return;
        ctx.beginPath();
        const r = hoverIdx === i ? radius + 5 : radius;
        ctx.arc(cx, cy, r, a.start + 0.02, a.end - 0.02);
        ctx.strokeStyle = a.color;
        ctx.lineWidth = hoverIdx === i ? thickness + 4 : thickness;
        ctx.lineCap = 'butt';
        ctx.stroke();
      });

      // Center Label
      ctx.fillStyle = colors.text;
      ctx.font = '800 22px "Plus Jakarta Sans", Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(centerValue), cx, cy - 6);
      ctx.fillStyle = colors.muted;
      ctx.font = '600 11px Inter, sans-serif';
      ctx.fillText(centerTitle, cx, cy + 15);

      // Legend Row
      const legendY = height - 14;
      const spacing = Math.min(115, width / Math.max(segments.length, 1));
      const startX = cx - ((segments.length - 1) * spacing) / 2;
      ctx.font = '600 11px Inter, sans-serif';
      segments.forEach((s, i) => {
        const lx = startX + i * spacing;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(lx - 26, legendY, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = colors.text;
        ctx.textAlign = 'left';
        ctx.fillText(`${s.label} (${s.value})`, lx - 18, legendY + 0.5);
      });
    }

    render(-1);

    canvas.addEventListener('mousemove', e => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const dx = mx - cx;
      const dy = my - cy;
      const dist = Math.hypot(dx, dy);
      if (dist >= radius - thickness && dist <= radius + thickness * 0.7) {
        let ang = Math.atan2(dy, dx);
        if (ang < -Math.PI / 2) ang += Math.PI * 2;
        const idx = arcs.findIndex(a => ang >= a.start && ang <= a.end);
        if (idx >= 0) {
          const item = arcs[idx];
          const pct = Math.round((item.value / total) * 100);
          render(idx);
          tooltip.style.opacity = '1';
          tooltip.style.left = `${mx}px`;
          tooltip.style.top = `${my}px`;
          tooltip.textContent = `${item.label}: ${item.value} (${pct}%)`;
          return;
        }
      }
      render(-1);
      tooltip.style.opacity = '0';
    });
    canvas.addEventListener('mouseleave', () => {
      render(-1);
      tooltip.style.opacity = '0';
    });
  }

  // Interactive Bar Chart (Vanilla Canvas)
  function drawBarChart(containerId, labels, datasets) {
    const container = document.getElementById(containerId);
    const setup = setupCanvas(container);
    if (!setup) return;
    const { canvas, ctx, width, height, tooltip } = setup;
    const colors = getChartColors();

    const pad = { top: 24, right: 18, bottom: 38, left: 40 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    let maxVal = 1;
    datasets.forEach(ds => ds.data.forEach(v => { if (v > maxVal) maxVal = v; }));
    maxVal = Math.ceil(maxVal * 1.15);

    const bars = [];

    function render(hoverKey) {
      ctx.clearRect(0, 0, width, height);
      bars.length = 0;

      // Grid lines
      const steps = 4;
      ctx.font = '500 11px Inter, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let i = 0; i <= steps; i++) {
        const y = pad.top + (plotH / steps) * i;
        const val = Math.round(maxVal - (maxVal / steps) * i);
        ctx.strokeStyle = colors.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(width - pad.right, y);
        ctx.stroke();
        ctx.fillStyle = colors.muted;
        ctx.fillText(String(val), pad.left - 8, y);
      }

      // Legend at top right
      let legX = width - pad.right;
      ctx.font = '600 11px Inter, sans-serif';
      ctx.textAlign = 'right';
      for (let d = datasets.length - 1; d >= 0; d--) {
        const ds = datasets[d];
        ctx.fillStyle = colors.text;
        ctx.fillText(ds.label, legX, 11);
        const tw = ctx.measureText(ds.label).width;
        ctx.fillStyle = ds.color;
        ctx.fillRect(legX - tw - 14, 7, 9, 9);
        legX -= tw + 28;
      }

      const groupW = plotW / Math.max(labels.length, 1);
      const innerW = Math.min(groupW * 0.68, 56);
      const barW = Math.max(8, (innerW - (datasets.length - 1) * 5) / datasets.length);

      labels.forEach((lbl, li) => {
        const gx = pad.left + li * groupW + groupW / 2;
        const startX = gx - innerW / 2;
        datasets.forEach((ds, di) => {
          const val = ds.data[li] || 0;
          const bh = Math.max(2, (val / maxVal) * plotH);
          const bx = startX + di * (barW + 5);
          const by = pad.top + plotH - bh;
          const key = `${li}-${di}`;

          ctx.fillStyle = ds.color;
          ctx.globalAlpha = hoverKey && hoverKey !== key ? 0.55 : 1;
          roundTopRect(ctx, bx, by, barW, bh, 5);
          ctx.fill();
          ctx.globalAlpha = 1;

          bars.push({ x: bx, y: by, w: barW, h: bh, key, label: lbl, series: ds.label, val });
        });

        ctx.fillStyle = colors.text;
        ctx.font = '600 11px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(lbl, gx, height - 16);
      });
    }

    function roundTopRect(c, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h);
      c.beginPath();
      c.moveTo(x, y + h);
      c.lineTo(x, y + rr);
      c.quadraticCurveTo(x, y, x + rr, y);
      c.lineTo(x + w - rr, y);
      c.quadraticCurveTo(x + w, y, x + w, y + rr);
      c.lineTo(x + w, y + h);
      c.closePath();
    }

    render(null);

    canvas.addEventListener('mousemove', e => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const hit = bars.find(b => mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h);
      if (hit) {
        render(hit.key);
        tooltip.style.opacity = '1';
        tooltip.style.left = `${hit.x + hit.w / 2}px`;
        tooltip.style.top = `${hit.y}px`;
        tooltip.textContent = `${hit.label} • ${hit.series}: ${hit.val}`;
      } else {
        render(null);
        tooltip.style.opacity = '0';
      }
    });
    canvas.addEventListener('mouseleave', () => {
      render(null);
      tooltip.style.opacity = '0';
    });
  }

  // Helper: compute occupancy & hostel KPIs
  function computeStats(db) {
    const today = new Date().toISOString().split('T')[0];
    const totalStudents = db.students.length;
    const totalRooms = db.rooms.length;
    const totalBeds = db.rooms.reduce((s, r) => s + Number(r.capacity || 0), 0);

    const occupiedBedsByRoom = {};
    db.students.forEach(st => {
      if (st.roomNumber) occupiedBedsByRoom[st.roomNumber] = (occupiedBedsByRoom[st.roomNumber] || 0) + 1;
    });

    const occupiedRooms = db.rooms.filter(r => (occupiedBedsByRoom[r.number] || 0) >= r.capacity).length;
    const maintenanceRooms = db.rooms.filter(r => r.status === 'Maintenance').length;
    const availableRooms = db.rooms.filter(r => r.status !== 'Maintenance' && (occupiedBedsByRoom[r.number] || 0) < r.capacity).length;

    const totalStaff = db.staff.length;
    const monthlyFeesCollected = db.fees
      .filter(f => f.month === 'December 2026')
      .reduce((s, f) => s + Number(f.paidAmount || 0), 0);
    const pendingPayments = db.fees
      .filter(f => f.month === 'December 2026')
      .reduce((s, f) => s + Math.max(0, Number(f.amount || 0) - Number(f.paidAmount || 0)), 0);

    const todayAtt = db.attendance.filter(a => a.date === today);
    const presentToday = todayAtt.filter(a => a.status === 'Present').length;
    const absentToday = todayAtt.filter(a => a.status === 'Absent').length;
    const leaveToday = todayAtt.filter(a => a.status === 'Leave').length;

    const pendingGatepasses = db.gatepasses.filter(g => g.status === 'Pending').length;
    const openComplaints = db.complaints.filter(c => c.status !== 'Resolved').length;

    return {
      today, totalStudents, totalRooms, totalBeds, occupiedBedsByRoom,
      occupiedRooms, availableRooms, maintenanceRooms, totalStaff,
      monthlyFeesCollected, pendingPayments, presentToday, absentToday, leaveToday,
      pendingGatepasses, openComplaints
    };
  }

  function getTodayName() {
    return new Date().toLocaleDateString('en-US', { weekday: 'long' });
  }

  // Render Admin Dashboard
  function renderAdminDashboard() {
    const user = HMS.initAppShell({ pageKey: 'dashboard', title: 'Admin Dashboard', breadcrumb: 'Admin Overview', allowedRoles: ['admin'] });
    if (!user) return;
    const db = HMSStore.getDB();
    const s = computeStats(db);
    const attPct = s.totalStudents ? Math.round((s.presentToday / Math.max(s.presentToday + s.absentToday + s.leaveToday, 1)) * 100) : 0;

    // Student distribution by course
    const courseCounts = {};
    db.students.forEach(st => { courseCounts[st.course] = (courseCounts[st.course] || 0) + 1; });

    // 5-day attendance trend labels
    const dates = [...new Set(db.attendance.map(a => a.date))].sort().slice(-5);
    const trendLabels = dates.map(d => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }));
    const presentSeries = dates.map(d => db.attendance.filter(a => a.date === d && a.status === 'Present').length);
    const absentSeries = dates.map(d => db.attendance.filter(a => a.date === d && a.status !== 'Present').length);

    const content = document.getElementById('hmsPageContent');
    content.innerHTML = `
      <div class="hms-welcome-banner">
        <div>
          <h2>Welcome back, ${HMS.escapeHtml(user.name)}</h2>
          <p>Here is today’s live snapshot across Blocks A, B, and C — ${HMS.formatDate(s.today)}.</p>
        </div>
        <div class="d-flex gap-2 flex-wrap position-relative" style="z-index:1;">
          <a href="pages/students.html?action=new" class="btn btn-light btn-sm text-primary fw-bold"><i class="bi bi-person-plus-fill"></i> Add Student</a>
          <a href="pages/notices.html?action=new" class="btn btn-outline-light btn-sm"><i class="bi bi-megaphone"></i> Post Notice</a>
        </div>
      </div>

      <!-- KPI Grid -->
      <div class="row g-3 mb-4">
        <div class="col-6 col-xl-3">
          <div class="hms-kpi-card">
            <div class="hms-kpi-top">
              <div><div class="hms-kpi-label">Total Students</div><div class="hms-kpi-value">${s.totalStudents}</div></div>
              <div class="hms-kpi-icon tone-blue"><i class="bi bi-people-fill"></i></div>
            </div>
            <div class="hms-kpi-foot"><span class="text-success fw-semibold"><i class="bi bi-arrow-up-short"></i> ${Object.keys(courseCounts).length} courses</span> active</div>
          </div>
        </div>
        <div class="col-6 col-xl-3">
          <div class="hms-kpi-card">
            <div class="hms-kpi-top">
              <div><div class="hms-kpi-label">Total Rooms</div><div class="hms-kpi-value">${s.totalRooms}</div></div>
              <div class="hms-kpi-icon tone-info"><i class="bi bi-buildings-fill"></i></div>
            </div>
            <div class="hms-kpi-foot"><span>${s.availableRooms} available • ${s.occupiedRooms} full</span></div>
          </div>
        </div>
        <div class="col-6 col-xl-3">
          <div class="hms-kpi-card">
            <div class="hms-kpi-top">
              <div><div class="hms-kpi-label">Monthly Fees Collected</div><div class="hms-kpi-value">${HMS.formatCurrency(s.monthlyFeesCollected)}</div></div>
              <div class="hms-kpi-icon tone-green"><i class="bi bi-cash-stack"></i></div>
            </div>
            <div class="hms-kpi-foot"><span class="text-danger fw-semibold">${HMS.formatCurrency(s.pendingPayments)}</span> pending dues</div>
          </div>
        </div>
        <div class="col-6 col-xl-3">
          <div class="hms-kpi-card">
            <div class="hms-kpi-top">
              <div><div class="hms-kpi-label">Attendance Today</div><div class="hms-kpi-value">${attPct}%</div></div>
              <div class="hms-kpi-icon tone-purple"><i class="bi bi-calendar2-check-fill"></i></div>
            </div>
            <div class="hms-kpi-foot"><span class="text-success fw-semibold">${s.presentToday} P</span> • <span class="text-danger fw-semibold">${s.absentToday} A</span> • <span class="text-warning fw-semibold">${s.leaveToday} L</span></div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="hms-kpi-card">
            <div class="hms-kpi-top">
              <div><div class="hms-kpi-label">Available Rooms</div><div class="hms-kpi-value">${s.availableRooms}</div></div>
              <div class="hms-kpi-icon tone-green"><i class="bi bi-door-open-fill"></i></div>
            </div>
            <div class="hms-kpi-foot">Ready for allocation</div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="hms-kpi-card">
            <div class="hms-kpi-top">
              <div><div class="hms-kpi-label">Occupied Rooms</div><div class="hms-kpi-value">${s.occupiedRooms}</div></div>
              <div class="hms-kpi-icon tone-blue"><i class="bi bi-door-closed-fill"></i></div>
            </div>
            <div class="hms-kpi-foot">${s.maintenanceRooms} under maintenance</div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="hms-kpi-card">
            <div class="hms-kpi-top">
              <div><div class="hms-kpi-label">Total Staff</div><div class="hms-kpi-value">${s.totalStaff}</div></div>
              <div class="hms-kpi-icon tone-amber"><i class="bi bi-person-badge-fill"></i></div>
            </div>
            <div class="hms-kpi-foot">${db.staff.filter(x => x.attendanceToday === 'Present').length} on duty today</div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="hms-kpi-card">
            <div class="hms-kpi-top">
              <div><div class="hms-kpi-label">Pending Payments</div><div class="hms-kpi-value">${db.fees.filter(f => f.status !== 'Paid').length}</div></div>
              <div class="hms-kpi-icon tone-red"><i class="bi bi-exclamation-circle-fill"></i></div>
            </div>
            <div class="hms-kpi-foot">${s.pendingGatepasses} gate passes • ${s.openComplaints} tickets</div>
          </div>
        </div>
      </div>

      <div id="verificationBox"></div>

      <!-- Charts Row -->
      <div class="row g-3 mb-4">
        <div class="col-lg-5">
          <div class="hms-card h-100">
            <div class="hms-card-header">
              <div>
                <h3 class="hms-card-title"><i class="bi bi-pie-chart-fill text-primary"></i> Room Occupancy Chart</h3>
                <p class="hms-card-subtitle">Live status across ${s.totalRooms} hostel rooms</p>
              </div>
              <a href="pages/rooms.html" class="btn btn-soft-primary btn-sm">Manage</a>
            </div>
            <div class="hms-card-body">
              <div class="hms-chart-box" id="roomOccupancyChart"></div>
            </div>
          </div>
        </div>
        <div class="col-lg-7">
          <div class="hms-card h-100">
            <div class="hms-card-header">
              <div>
                <h3 class="hms-card-title"><i class="bi bi-bar-chart-fill text-primary"></i> Attendance Overview (Last 5 Days)</h3>
                <p class="hms-card-subtitle">Daily present vs. absent/leave comparison</p>
              </div>
              <a href="pages/attendance.html" class="btn btn-soft-primary btn-sm">Roll Call</a>
            </div>
            <div class="hms-card-body">
              <div class="hms-chart-box" id="attendanceBarChart"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- Quick Actions + Student Stats + Recent Activities -->
      <div class="row g-3">
        <div class="col-lg-4">
          <div class="hms-card h-100">
            <div class="hms-card-header">
              <h3 class="hms-card-title"><i class="bi bi-lightning-charge-fill text-warning"></i> Quick Actions</h3>
            </div>
            <div class="hms-card-body d-flex flex-column gap-2">
              <a href="pages/students.html" class="hms-quick-action"><i class="bi bi-person-plus tone-blue"></i><span>Manage Students</span><i class="bi bi-chevron-right ms-auto small text-muted" style="width:auto;"></i></a>
              <a href="pages/rooms.html" class="hms-quick-action"><i class="bi bi-key tone-green"></i><span>Allocate / Transfer Room</span><i class="bi bi-chevron-right ms-auto small text-muted" style="width:auto;"></i></a>
              <a href="pages/attendance.html" class="hms-quick-action"><i class="bi bi-calendar-check tone-info"></i><span>Mark Today’s Attendance</span><i class="bi bi-chevron-right ms-auto small text-muted" style="width:auto;"></i></a>
              <a href="pages/fees.html" class="hms-quick-action"><i class="bi bi-receipt tone-amber"></i><span>Record Fee Payment</span><i class="bi bi-chevron-right ms-auto small text-muted" style="width:auto;"></i></a>
              <a href="pages/gatepass.html" class="hms-quick-action"><i class="bi bi-qr-code-scan tone-purple"></i><span>Review Gate Passes (${s.pendingGatepasses})</span><i class="bi bi-chevron-right ms-auto small text-muted" style="width:auto;"></i></a>
              <a href="pages/staff.html" class="hms-quick-action"><i class="bi bi-person-badge tone-red"></i><span>Manage Staff & Payroll</span><i class="bi bi-chevron-right ms-auto small text-muted" style="width:auto;"></i></a>
              <a href="pages/visitors.html" class="hms-quick-action"><i class="bi bi-person-vcard tone-info"></i><span>Visitors Check-In / Out</span><i class="bi bi-chevron-right ms-auto small text-muted" style="width:auto;"></i></a>
              <a href="pages/reports.html" class="hms-quick-action"><i class="bi bi-file-earmark-bar-graph tone-green"></i><span>Reports & Excel / PDF</span><i class="bi bi-chevron-right ms-auto small text-muted" style="width:auto;"></i></a>
              <a href="pages/audit.html" class="hms-quick-action"><i class="bi bi-shield-check tone-blue"></i><span>Admin Audit History</span><i class="bi bi-chevron-right ms-auto small text-muted" style="width:auto;"></i></a>
            </div>
          </div>
        </div>

        <div class="col-lg-4">
          <div class="hms-card h-100">
            <div class="hms-card-header">
              <h3 class="hms-card-title"><i class="bi bi-mortarboard-fill text-primary"></i> Student Statistics</h3>
            </div>
            <div class="hms-card-body">
              <div class="mb-3">
                ${Object.entries(courseCounts).map(([course, count]) => {
                  const pct = Math.round((count / s.totalStudents) * 100);
                  return `
                    <div class="mb-3">
                      <div class="d-flex justify-content-between small mb-1">
                        <span class="fw-semibold">${HMS.escapeHtml(course)}</span>
                        <span class="text-muted tabular-nums">${count} students (${pct}%)</span>
                      </div>
                      <div class="hms-progress"><div class="hms-progress-bar" style="width:${pct}%"></div></div>
                    </div>
                  `;
                }).join('')}
              </div>
              <hr class="my-3" style="border-color:var(--border-color);">
              <div class="row g-2 text-center">
                <div class="col-6"><div class="p-2 rounded" style="background:var(--bg-subtle);"><div class="fw-bold fs-5 text-primary">${s.totalStudents} / ${s.totalBeds}</div><div class="small text-muted">Beds Occupied</div></div></div>
                <div class="col-6"><div class="p-2 rounded" style="background:var(--bg-subtle);"><div class="fw-bold fs-5 text-success">${Math.round((s.totalStudents / Math.max(s.totalBeds, 1)) * 100)}%</div><div class="small text-muted">Bed Utilization</div></div></div>
              </div>
            </div>
          </div>
        </div>

        <div class="col-lg-4">
          <div class="hms-card h-100">
            <div class="hms-card-header">
              <h3 class="hms-card-title"><i class="bi bi-clock-history text-info"></i> Recent Activities</h3>
            </div>
            <div class="hms-card-body">
              <div class="hms-timeline">
                ${db.activities.slice(0, 5).map(a => `
                  <div class="hms-timeline-item">
                    <div class="hms-timeline-dot tone-${a.tone}"><i class="bi ${a.icon}"></i></div>
                    <div class="min-w-0">
                      <div class="hms-timeline-title">${HMS.escapeHtml(a.title)}</div>
                      <div class="hms-timeline-meta">${HMS.escapeHtml(a.time)}</div>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    HMSVerification.mount(document.getElementById('verificationBox'));

    const drawAll = () => {
      const c = getChartColors();
      drawDonutChart('roomOccupancyChart', [
        { label: 'Full', value: s.occupiedRooms, color: c.primary },
        { label: 'Available', value: s.availableRooms, color: c.success },
        { label: 'Maint.', value: s.maintenanceRooms, color: c.danger }
      ], 'Total Rooms', s.totalRooms);

      drawBarChart('attendanceBarChart', trendLabels, [
        { label: 'Present', data: presentSeries, color: c.success },
        { label: 'Absent / Leave', data: absentSeries, color: c.warning }
      ]);
    };
    drawAll();
    window.addEventListener('resize', drawAll);
    window.addEventListener('hms:themechange', drawAll);
  }

  // Render Warden Dashboard
  function renderWardenDashboard() {
    const user = HMS.initAppShell({ pageKey: 'dashboard', title: 'Warden Dashboard', breadcrumb: 'Warden Operations', allowedRoles: ['warden', 'admin'] });
    if (!user) return;
    const db = HMSStore.getDB();
    const s = computeStats(db);
    const todayMenu = db.messMenu.find(m => m.day === getTodayName()) || db.messMenu[0];
    const pendingGps = db.gatepasses.filter(g => g.status === 'Pending');

    const content = document.getElementById('hmsPageContent');
    content.innerHTML = `
      <div class="hms-welcome-banner">
        <div>
          <h2>Good day, ${HMS.escapeHtml(user.name)}</h2>
          <p>Daily hostel operations summary — ${s.pendingGatepasses} gate passes awaiting approval and ${s.openComplaints} open maintenance tickets.</p>
        </div>
        <div class="d-flex gap-2 flex-wrap position-relative" style="z-index:1;">
          <a href="pages/attendance.html" class="btn btn-light btn-sm text-primary fw-bold"><i class="bi bi-calendar-check"></i> Mark Roll Call</a>
          <a href="pages/gatepass.html" class="btn btn-outline-light btn-sm"><i class="bi bi-qr-code-scan"></i> Gate Passes</a>
        </div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-6 col-xl-3"><div class="hms-kpi-card"><div class="hms-kpi-top"><div><div class="hms-kpi-label">Active Residents</div><div class="hms-kpi-value">${s.totalStudents}</div></div><div class="hms-kpi-icon tone-blue"><i class="bi bi-people-fill"></i></div></div><div class="hms-kpi-foot">${s.totalBeds - s.totalStudents} vacant beds</div></div></div>
        <div class="col-6 col-xl-3"><div class="hms-kpi-card"><div class="hms-kpi-top"><div><div class="hms-kpi-label">Present Today</div><div class="hms-kpi-value">${s.presentToday}</div></div><div class="hms-kpi-icon tone-green"><i class="bi bi-person-check-fill"></i></div></div><div class="hms-kpi-foot">${s.absentToday} absent • ${s.leaveToday} on leave</div></div></div>
        <div class="col-6 col-xl-3"><div class="hms-kpi-card"><div class="hms-kpi-top"><div><div class="hms-kpi-label">Pending Gate Passes</div><div class="hms-kpi-value">${s.pendingGatepasses}</div></div><div class="hms-kpi-icon tone-amber"><i class="bi bi-door-open-fill"></i></div></div><div class="hms-kpi-foot">Action required</div></div></div>
        <div class="col-6 col-xl-3"><div class="hms-kpi-card"><div class="hms-kpi-top"><div><div class="hms-kpi-label">Open Complaints</div><div class="hms-kpi-value">${s.openComplaints}</div></div><div class="hms-kpi-icon tone-red"><i class="bi bi-tools"></i></div></div><div class="hms-kpi-foot">Across Blocks A, B & C</div></div></div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-lg-7">
          <div class="hms-card h-100">
            <div class="hms-card-header">
              <div><h3 class="hms-card-title"><i class="bi bi-qr-code-scan text-warning"></i> Pending Gate Pass Approvals</h3><p class="hms-card-subtitle">Approve or reject directly from the dashboard</p></div>
              <a href="pages/gatepass.html" class="btn btn-soft-primary btn-sm">View All</a>
            </div>
            <div class="hms-table-wrap">
              <table class="hms-table">
                <thead><tr><th>Student</th><th>Reason & Destination</th><th>Departure</th><th class="text-end">Action</th></tr></thead>
                <tbody id="wardenGpBody">
                  ${pendingGps.length ? pendingGps.map(g => {
                    const st = db.students.find(x => x.id === g.studentId) || { name: g.studentId, roomNumber: '—' };
                    return `
                      <tr>
                        <td><div class="fw-semibold">${HMS.escapeHtml(st.name)}</div><div class="small text-muted">${HMS.escapeHtml(st.roomNumber)}</div></td>
                        <td><div>${HMS.escapeHtml(g.reason)}</div><div class="small text-muted"><i class="bi bi-geo-alt"></i> ${HMS.escapeHtml(g.destination)}</div></td>
                        <td class="small">${HMS.formatDateTime(g.departure)}</td>
                        <td class="text-end text-nowrap">
                          <button class="btn btn-soft-success btn-sm me-1" data-gp-act="Approved" data-gp-id="${g.id}"><i class="bi bi-check-lg"></i> Approve</button>
                          <button class="btn btn-soft-danger btn-sm" data-gp-act="Rejected" data-gp-id="${g.id}"><i class="bi bi-x-lg"></i></button>
                        </td>
                      </tr>
                    `;
                  }).join('') : `<tr><td colspan="4" class="text-center text-muted py-4">All gate pass requests are reviewed.</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="col-lg-5">
          <div class="hms-card h-100">
            <div class="hms-card-header">
              <div><h3 class="hms-card-title"><i class="bi bi-pie-chart-fill text-primary"></i> Block Room Status</h3></div>
              <a href="pages/rooms.html" class="btn btn-soft-primary btn-sm">Rooms</a>
            </div>
            <div class="hms-card-body">
              <div class="hms-chart-box hms-chart-box-sm" id="wardenRoomChart"></div>
            </div>
          </div>
        </div>
      </div>

      <div class="row g-3">
        <div class="col-lg-6">
          <div class="hms-card h-100">
            <div class="hms-card-header">
              <h3 class="hms-card-title"><i class="bi bi-cup-hot-fill text-warning"></i> Today’s Mess Menu (${todayMenu.day})</h3>
              <a href="pages/mess.html" class="btn btn-soft-primary btn-sm">Manage Menu</a>
            </div>
            <div class="hms-card-body">
              <div class="mb-3"><span class="hms-badge badge-warning mb-1">Breakfast</span><div class="small fw-medium">${HMS.escapeHtml(todayMenu.breakfast)}</div></div>
              <div class="mb-3"><span class="hms-badge badge-success mb-1">Lunch</span><div class="small fw-medium">${HMS.escapeHtml(todayMenu.lunch)}</div></div>
              <div><span class="hms-badge badge-primary mb-1">Dinner</span><div class="small fw-medium">${HMS.escapeHtml(todayMenu.dinner)}</div></div>
            </div>
          </div>
        </div>
        <div class="col-lg-6">
          <div class="hms-card h-100">
            <div class="hms-card-header">
              <h3 class="hms-card-title"><i class="bi bi-exclamation-triangle-fill text-danger"></i> Recent Open Complaints</h3>
              <a href="pages/complaints.html" class="btn btn-soft-primary btn-sm">Handle</a>
            </div>
            <div class="hms-card-body">
              ${db.complaints.filter(c => c.status !== 'Resolved').slice(0, 3).map(c => `
                <div class="d-flex justify-content-between align-items-start gap-2 pb-3 mb-3 border-bottom" style="border-color:var(--border-color)!important;">
                  <div>
                    <div class="fw-semibold small">${HMS.escapeHtml(c.subject)} <span class="text-muted">• Room ${HMS.escapeHtml(c.room)}</span></div>
                    <div class="text-muted small">${HMS.escapeHtml(c.category)} — Assigned: ${HMS.escapeHtml(c.assignedTo)}</div>
                  </div>
                  ${HMS.statusBadge(c.status)}
                </div>
              `).join('') || '<p class="text-muted small mb-0">No pending complaints.</p>'}
            </div>
          </div>
        </div>
      </div>
    `;

    // Inline approve/reject handler
    content.querySelectorAll('[data-gp-act]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-gp-id');
        const act = btn.getAttribute('data-gp-act');
        const data = HMSStore.getDB();
        const gp = data.gatepasses.find(x => x.id === id);
        if (!gp) return;
        gp.status = act;
        gp.reviewedBy = user.name;
        HMSStore.saveDB(data);
        HMSStore.logActivity('bi-qr-code-scan', act === 'Approved' ? 'green' : 'red', `Gate pass ${id} ${act.toLowerCase()} by ${user.name}`);
        HMS.showToast(`Gate pass ${id} ${act.toLowerCase()}.`, act === 'Approved' ? 'success' : 'warning');
        renderWardenDashboard();
      });
    });

    const draw = () => {
      const c = getChartColors();
      drawDonutChart('wardenRoomChart', [
        { label: 'Full', value: s.occupiedRooms, color: c.primary },
        { label: 'Available', value: s.availableRooms, color: c.success },
        { label: 'Maint.', value: s.maintenanceRooms, color: c.danger }
      ], 'Rooms', s.totalRooms);
    };
    draw();
    window.addEventListener('resize', draw);
    window.addEventListener('hms:themechange', draw);
  }

  // Render Student Dashboard (Strictly Own Data, Read-Only Management)
  function renderStudentDashboard() {
    const user = HMS.initAppShell({ pageKey: 'dashboard', title: 'Student Dashboard', breadcrumb: 'Resident Portal', allowedRoles: ['student'] });
    if (!user) return;
    const db = HMSStore.getDB();
    const stu = db.students.find(x => x.id === (user.linkedId || user.id)) || db.students[0];
    const myRoom = db.rooms.find(r => r.number === stu.roomNumber) || { number: '—', type: 'Not allotted', block: '—', floor: '—', amenities: '—' };

    const myAtt = db.attendance.filter(a => a.studentId === stu.id);
    const attPresent = myAtt.filter(a => a.status === 'Present').length;
    const attPct = myAtt.length ? Math.round((attPresent / myAtt.length) * 100) : 100;

    const myFees = db.fees.filter(f => f.studentId === stu.id);
    const dueAmt = myFees.reduce((s, f) => s + Math.max(0, f.amount - f.paidAmount), 0);

    const myGps = db.gatepasses.filter(g => g.studentId === stu.id);
    const myComplaints = db.complaints.filter(c => c.studentId === stu.id);
    const todayMenu = db.messMenu.find(m => m.day === getTodayName()) || db.messMenu[0];

    const content = document.getElementById('hmsPageContent');
    content.innerHTML = `
      <div class="hms-welcome-banner">
        <div>
          <h2>Hello, ${HMS.escapeHtml(stu.name)}!</h2>
          <p>${HMS.escapeHtml(stu.course)} • ${HMS.escapeHtml(stu.branch)} (${HMS.escapeHtml(stu.semester)}) — ${stu.roomNumber ? `Room <strong>${HMS.escapeHtml(stu.roomNumber)}</strong>, ${HMS.escapeHtml(stu.block)}` : 'Room not allotted yet'}</p>
        </div>
        <div class="d-flex gap-2 flex-wrap position-relative" style="z-index:1;">
          <a href="pages/gatepass.html?action=new" class="btn btn-light btn-sm text-primary fw-bold"><i class="bi bi-plus-circle"></i> Apply Gate Pass</a>
          <a href="pages/complaints.html?action=new" class="btn btn-outline-light btn-sm"><i class="bi bi-tools"></i> Report Issue</a>
        </div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-6 col-xl-3"><div class="hms-kpi-card"><div class="hms-kpi-top"><div><div class="hms-kpi-label">My Room</div><div class="hms-kpi-value">${HMS.escapeHtml(myRoom.number)}</div></div><div class="hms-kpi-icon tone-blue"><i class="bi bi-door-closed-fill"></i></div></div><div class="hms-kpi-foot">${HMS.escapeHtml(myRoom.type)} • ${HMS.escapeHtml(myRoom.floor)}</div></div></div>
        <div class="col-6 col-xl-3"><div class="hms-kpi-card"><div class="hms-kpi-top"><div><div class="hms-kpi-label">My Attendance</div><div class="hms-kpi-value">${attPct}%</div></div><div class="hms-kpi-icon tone-green"><i class="bi bi-calendar2-check-fill"></i></div></div><div class="hms-kpi-foot">${attPresent} of ${myAtt.length} days present</div></div></div>
        <div class="col-6 col-xl-3"><div class="hms-kpi-card"><div class="hms-kpi-top"><div><div class="hms-kpi-label">Pending Fees</div><div class="hms-kpi-value">${HMS.formatCurrency(dueAmt)}</div></div><div class="hms-kpi-icon ${dueAmt > 0 ? 'tone-amber' : 'tone-green'}"><i class="bi bi-wallet2"></i></div></div><div class="hms-kpi-foot">${dueAmt === 0 ? 'All dues cleared!' : 'Due before 15th'}</div></div></div>
        <div class="col-6 col-xl-3"><div class="hms-kpi-card"><div class="hms-kpi-top"><div><div class="hms-kpi-label">My Gate Passes</div><div class="hms-kpi-value">${myGps.length}</div></div><div class="hms-kpi-icon tone-purple"><i class="bi bi-qr-code-scan"></i></div></div><div class="hms-kpi-foot">${myGps.filter(x => x.status === 'Pending').length} pending approval</div></div></div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-lg-5">
          <div class="hms-card h-100">
            <div class="hms-card-header">
              <h3 class="hms-card-title"><i class="bi bi-pie-chart-fill text-success"></i> Attendance Summary</h3>
              <a href="pages/attendance.html" class="btn btn-soft-primary btn-sm">History</a>
            </div>
            <div class="hms-card-body">
              <div class="hms-chart-box hms-chart-box-sm" id="studentAttChart"></div>
            </div>
          </div>
        </div>
        <div class="col-lg-7">
          <div class="hms-card h-100">
            <div class="hms-card-header">
              <div><h3 class="hms-card-title"><i class="bi bi-cup-hot-fill text-warning"></i> Today’s Mess Menu — ${todayMenu.day}</h3><p class="hms-card-subtitle">Category: ${HMS.escapeHtml(todayMenu.category)}</p></div>
              <a href="pages/mess.html" class="btn btn-soft-primary btn-sm">Full Week</a>
            </div>
            <div class="hms-card-body">
              <div class="row g-3">
                <div class="col-md-4"><div class="p-3 rounded-3 h-100" style="background:var(--bg-subtle); border-top:3px solid #f59e0b;"><div class="fw-bold small mb-1"><i class="bi bi-sunrise text-warning"></i> Breakfast</div><div class="small text-secondary">${HMS.escapeHtml(todayMenu.breakfast)}</div></div></div>
                <div class="col-md-4"><div class="p-3 rounded-3 h-100" style="background:var(--bg-subtle); border-top:3px solid #059669;"><div class="fw-bold small mb-1"><i class="bi bi-sun text-success"></i> Lunch</div><div class="small text-secondary">${HMS.escapeHtml(todayMenu.lunch)}</div></div></div>
                <div class="col-md-4"><div class="p-3 rounded-3 h-100" style="background:var(--bg-subtle); border-top:3px solid #2563eb;"><div class="fw-bold small mb-1"><i class="bi bi-moon-stars text-primary"></i> Dinner</div><div class="small text-secondary">${HMS.escapeHtml(todayMenu.dinner)}</div></div></div>
              </div>
              <div class="mt-3 pt-2 border-top d-flex flex-wrap gap-2">
                <a href="pages/idcard.html" class="btn btn-soft-primary btn-sm"><i class="bi bi-qr-code"></i> My Digital ID Card</a>
                <a href="pages/calendar.html" class="btn btn-outline-secondary btn-sm"><i class="bi bi-calendar-event"></i> Event Calendar</a>
                <a href="pages/fees.html" class="btn btn-outline-secondary btn-sm"><i class="bi bi-receipt"></i> Payment History</a>
                <a href="pages/mess.html" class="btn btn-outline-secondary btn-sm"><i class="bi bi-chat-square-heart"></i> Mess Feedback</a>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="row g-3">
        <div class="col-lg-6">
          <div class="hms-card h-100">
            <div class="hms-card-header"><h3 class="hms-card-title"><i class="bi bi-qr-code-scan text-primary"></i> Recent Gate Pass Requests</h3><a href="pages/gatepass.html" class="btn btn-soft-primary btn-sm">View All</a></div>
            <div class="hms-table-wrap">
              <table class="hms-table">
                <thead><tr><th>ID</th><th>Destination</th><th>Departure</th><th>Status</th></tr></thead>
                <tbody>
                  ${myGps.slice(0, 4).map(g => `<tr><td class="fw-semibold tabular-nums">${g.id}</td><td>${HMS.escapeHtml(g.destination)}</td><td class="small">${HMS.formatDateTime(g.departure)}</td><td>${HMS.statusBadge(g.status)}</td></tr>`).join('') || '<tr><td colspan="4" class="text-center text-muted py-3">No gate passes applied yet.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div class="col-lg-6">
          <div class="hms-card h-100">
            <div class="hms-card-header"><h3 class="hms-card-title"><i class="bi bi-megaphone-fill text-info"></i> Latest Hostel Notices</h3><a href="pages/notices.html" class="btn btn-soft-primary btn-sm">Notice Board</a></div>
            <div class="hms-card-body">
              ${db.notices.slice(0, 3).map(n => `
                <div class="pb-2 mb-2 border-bottom" style="border-color:var(--border-color)!important;">
                  <div class="d-flex justify-content-between gap-2"><span class="fw-semibold small">${HMS.escapeHtml(n.title)}</span>${HMS.statusBadge(n.priority)}</div>
                  <div class="text-muted" style="font-size:12px;">${HMS.escapeHtml(n.category)} • ${HMS.formatDate(n.date)}</div>
                </div>
              `).join('')}
              <div class="small text-muted mt-2"><i class="bi bi-info-circle"></i> You have <strong>${myComplaints.filter(c => c.status !== 'Resolved').length}</strong> open complaint(s).</div>
            </div>
          </div>
        </div>
      </div>
    `;

    const draw = () => {
      const c = getChartColors();
      drawDonutChart('studentAttChart', [
        { label: 'Present', value: attPresent, color: c.success },
        { label: 'Absent', value: myAtt.filter(a => a.status === 'Absent').length, color: c.danger },
        { label: 'Leave', value: myAtt.filter(a => a.status === 'Leave').length, color: c.warning }
      ], 'Attendance', attPct + '%');
    };
    draw();
    window.addEventListener('resize', draw);
    window.addEventListener('hms:themechange', draw);
  }

  // Render Staff Dashboard (Assigned Modules Only)
  function renderStaffDashboard() {
    const user = HMS.initAppShell({ pageKey: 'dashboard', title: 'Staff Dashboard', breadcrumb: 'Assigned Operations', allowedRoles: ['staff'] });
    if (!user) return;
    const db = HMSStore.getDB();
    const me = db.staff.find(x => x.id === (user.linkedId || user.id)) || db.staff[0];
    const openComplaints = db.complaints.filter(c => c.status !== 'Resolved');
    const myComplaints = db.complaints.filter(c => c.assignedTo === me.name);
    const todayMenu = db.messMenu.find(m => m.day === getTodayName()) || db.messMenu[0];

    const content = document.getElementById('hmsPageContent');
    content.innerHTML = `
      <div class="hms-welcome-banner">
        <div>
          <h2>Welcome, ${HMS.escapeHtml(me.name)}</h2>
          <p>${HMS.escapeHtml(me.designation)} • ${HMS.escapeHtml(me.department)} — Shift: ${HMS.escapeHtml(me.shift)}</p>
        </div>
        <div class="d-flex gap-2 flex-wrap position-relative" style="z-index:1;">
          <a href="pages/complaints.html" class="btn btn-light btn-sm text-primary fw-bold"><i class="bi bi-tools"></i> Open Tickets</a>
          <a href="pages/mess.html" class="btn btn-outline-light btn-sm"><i class="bi bi-cup-hot"></i> Mess Schedule</a>
        </div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-6 col-xl-3"><div class="hms-kpi-card"><div class="hms-kpi-top"><div><div class="hms-kpi-label">My Duty Status</div><div class="hms-kpi-value" style="font-size:21px;">${HMS.escapeHtml(me.attendanceToday)}</div></div><div class="hms-kpi-icon tone-green"><i class="bi bi-person-check-fill"></i></div></div><div class="hms-kpi-foot">${HMS.escapeHtml(me.shift)}</div></div></div>
        <div class="col-6 col-xl-3"><div class="hms-kpi-card"><div class="hms-kpi-top"><div><div class="hms-kpi-label">Assigned Tickets</div><div class="hms-kpi-value">${myComplaints.length}</div></div><div class="hms-kpi-icon tone-amber"><i class="bi bi-wrench-adjustable"></i></div></div><div class="hms-kpi-foot">${openComplaints.length} total open in hostel</div></div></div>
        <div class="col-6 col-xl-3"><div class="hms-kpi-card"><div class="hms-kpi-top"><div><div class="hms-kpi-label">Monthly Salary</div><div class="hms-kpi-value">${HMS.formatCurrency(me.salary)}</div></div><div class="hms-kpi-icon tone-blue"><i class="bi bi-cash-coin"></i></div></div><div class="hms-kpi-foot">Joined ${HMS.formatDate(me.joined)}</div></div></div>
        <div class="col-6 col-xl-3"><div class="hms-kpi-card"><div class="hms-kpi-top"><div><div class="hms-kpi-label">Rooms in Maintenance</div><div class="hms-kpi-value">${db.rooms.filter(r => r.status === 'Maintenance').length}</div></div><div class="hms-kpi-icon tone-red"><i class="bi bi-door-closed"></i></div></div><div class="hms-kpi-foot">Out of ${db.rooms.length} total rooms</div></div></div>
      </div>

      <div class="row g-3">
        <div class="col-lg-7">
          <div class="hms-card h-100">
            <div class="hms-card-header">
              <div><h3 class="hms-card-title"><i class="bi bi-tools text-warning"></i> Hostel Maintenance Complaints</h3><p class="hms-card-subtitle">Assigned modules allow updating ticket progress</p></div>
              <a href="pages/complaints.html" class="btn btn-soft-primary btn-sm">Open Module</a>
            </div>
            <div class="hms-table-wrap">
              <table class="hms-table">
                <thead><tr><th>Ticket</th><th>Room</th><th>Category</th><th>Priority</th><th>Status</th></tr></thead>
                <tbody>
                  ${openComplaints.map(c => `
                    <tr>
                      <td><div class="fw-semibold">${HMS.escapeHtml(c.subject)}</div><div class="small text-muted">${c.id}</div></td>
                      <td>${HMS.escapeHtml(c.room)}</td>
                      <td>${HMS.escapeHtml(c.category)}</td>
                      <td>${HMS.statusBadge(c.priority)}</td>
                      <td>${HMS.statusBadge(c.status)}</td>
                    </tr>
                  `).join('') || '<tr><td colspan="5" class="text-center text-muted py-4">No pending complaints.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div class="col-lg-5">
          <div class="hms-card h-100">
            <div class="hms-card-header">
              <h3 class="hms-card-title"><i class="bi bi-cup-hot-fill text-primary"></i> Today’s Mess Operations (${todayMenu.day})</h3>
              <a href="pages/mess.html" class="btn btn-soft-primary btn-sm">Update</a>
            </div>
            <div class="hms-card-body">
              <div class="mb-3"><div class="small fw-bold text-warning mb-1">Breakfast</div><div class="small">${HMS.escapeHtml(todayMenu.breakfast)}</div></div>
              <div class="mb-3"><div class="small fw-bold text-success mb-1">Lunch</div><div class="small">${HMS.escapeHtml(todayMenu.lunch)}</div></div>
              <div class="mb-3"><div class="small fw-bold text-primary mb-1">Dinner</div><div class="small">${HMS.escapeHtml(todayMenu.dinner)}</div></div>
              <div class="alert alert-info py-2 px-3 small mb-0 border-0" style="background:var(--hms-info-soft); color:var(--hms-info);">
                <i class="bi bi-shield-lock me-1"></i> Access limited to assigned modules: <strong>Rooms (View), Mess, Complaints, Notices</strong>.
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  window.HMSDashboard = {
    renderAdminDashboard,
    renderWardenDashboard,
    renderStudentDashboard,
    renderStaffDashboard,
    drawDonutChart,
    drawBarChart
  };
})(window);
