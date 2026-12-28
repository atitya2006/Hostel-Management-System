/* ============================================================================
   SISTec Hostel Portal
   inventory.js — Hostel furniture and supplies
   The office sets up items; hostel staff update the count and condition.
   ============================================================================ */

(function (window) {
  'use strict';

  const CATEGORIES = ['Furniture', 'Electrical', 'Bedding', 'Kitchen', 'Cleaning', 'Sports', 'Safety', 'Other'];
  const CONDITIONS = ['Good', 'Needs repair', 'Damaged'];
  const esc = value => HMS.escapeHtml(value);
  const isLow = item => Number(item.quantity) < Number(item.minQuantity);
  const options = list => list.map(o => `<option>${o}</option>`).join('');

  function init() {
    const user = HMS.initAppShell({
      pageKey: 'inventory',
      title: 'Inventory',
      breadcrumb: 'Hostel Management / Inventory',
      allowedRoles: ['admin', 'warden', 'staff']
    });
    if (!user) return;

    const canManage = HMSAuth.hasPermission('manage_inventory');
    const content = document.getElementById('hmsPageContent');
    const field = id => document.getElementById(id);
    let editId = null;

    content.innerHTML = `
      <div class="hms-page-header">
        <div>
          <h2 class="hms-page-title">Inventory</h2>
          <p class="hms-page-desc">${canManage ? 'Furniture, bedding and supplies in the hostel.' : 'Update the count and condition after checking the items.'}</p>
        </div>
        ${canManage ? '<button class="btn btn-primary btn-sm" id="addItem"><i class="bi bi-plus-lg"></i> Add Item</button>' : ''}
      </div>
      <div class="row g-3 mb-3" id="invTotals"></div>
      <div class="hms-card">
        <div class="hms-card-header d-flex flex-wrap gap-2">
          <div class="hms-search-box"><i class="bi bi-search"></i><input type="search" class="form-control form-control-sm" id="invSearch" placeholder="Search item or place" aria-label="Search item or place"></div>
          <select class="form-select form-select-sm" style="width:auto;" id="invCategory" aria-label="Category"><option value="">All categories</option>${options(CATEGORIES)}</select>
        </div>
        <div class="hms-table-wrap">
          <table class="hms-table">
            <thead><tr><th>Item</th><th>Category</th><th>Place</th><th>Quantity</th><th>Condition</th><th>Updated</th><th class="text-end">Action</th></tr></thead>
            <tbody id="invRows"></tbody>
          </table>
        </div>
      </div>

      <div class="modal fade" id="invModal" tabindex="-1" aria-labelledby="invTitle">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header"><h5 class="modal-title fw-bold" id="invTitle"></h5><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button></div>
            <form id="invForm">
              <div class="modal-body">
                <div class="row g-3">
                  <div class="col-12"><label class="form-label" for="invName">Item name *</label><input class="form-control" id="invName" maxlength="120" required ${canManage ? '' : 'disabled'}></div>
                  <div class="col-md-6"><label class="form-label" for="invCat">Category *</label><select class="form-select" id="invCat" ${canManage ? '' : 'disabled'}>${options(CATEGORIES)}</select></div>
                  <div class="col-md-6"><label class="form-label" for="invPlace">Place *</label><input class="form-control" id="invPlace" maxlength="80" placeholder="Block A" required ${canManage ? '' : 'disabled'}></div>
                  <div class="col-md-4"><label class="form-label" for="invQty">Quantity *</label><input type="number" min="0" max="100000" step="1" class="form-control" id="invQty" required></div>
                  <div class="col-md-4"><label class="form-label" for="invMin">Minimum *</label><input type="number" min="0" max="100000" step="1" class="form-control" id="invMin" required ${canManage ? '' : 'disabled'}></div>
                  <div class="col-md-4"><label class="form-label" for="invCond">Condition</label><select class="form-select" id="invCond">${options(CONDITIONS)}</select></div>
                </div>
              </div>
              <div class="modal-footer"><button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary">Save</button></div>
            </form>
          </div>
        </div>
      </div>
    `;
    const modal = new bootstrap.Modal(field('invModal'));

    function open(item) {
      editId = item ? item.id : null;
      field('invTitle').textContent = item ? 'Update Item' : 'Add Item';
      field('invName').value = item ? item.name : '';
      field('invCat').value = item ? item.category : CATEGORIES[0];
      field('invPlace').value = item ? item.block : '';
      field('invQty').value = item ? item.quantity : '';
      field('invMin').value = item ? item.minQuantity : 0;
      field('invCond').value = item ? item.condition : CONDITIONS[0];
      modal.show();
    }

    function render() {
      const all = HMSStore.getDB().inventory;
      const term = field('invSearch').value.trim().toLowerCase();
      const category = field('invCategory').value;
      const list = all.filter(i => (!category || i.category === category) && `${i.name} ${i.block}`.toLowerCase().includes(term));
      const totals = [['Items', all.length, ''], ['Low stock', all.filter(isLow).length, 'text-danger'], ['Need repair or damaged', all.filter(i => i.condition !== 'Good').length, 'text-warning']];
      field('invTotals').innerHTML = totals.map(([label, value, tone]) => `
        <div class="col-6 col-md-4"><div class="hms-kpi-card"><div class="hms-kpi-label">${label}</div><div class="hms-kpi-value ${tone}">${value}</div></div></div>`).join('');
      field('invRows').innerHTML = list.map(i => `
        <tr>
          <td class="fw-semibold">${esc(i.name)}</td>
          <td>${esc(i.category)}</td>
          <td>${esc(i.block)}</td>
          <td class="tabular-nums text-nowrap">${esc(String(i.quantity))} <span class="small text-muted">/ min ${esc(String(i.minQuantity))}</span> ${isLow(i) ? HMS.statusBadge('Low stock') : ''}</td>
          <td>${HMS.statusBadge(i.condition)}</td>
          <td class="small text-nowrap">${HMS.formatDate(i.updatedOn)}</td>
          <td class="text-end text-nowrap">
            <button class="btn btn-soft-primary btn-sm" data-edit="${esc(i.id)}" aria-label="Update ${esc(i.name)}"><i class="bi bi-pencil"></i></button>
            ${canManage ? `<button class="btn btn-soft-danger btn-sm" data-delete="${esc(i.id)}" aria-label="Delete ${esc(i.name)}"><i class="bi bi-trash"></i></button>` : ''}
          </td>
        </tr>`).join('') || `<tr><td colspan="7" class="text-center text-muted py-4">${all.length ? 'No items match your search.' : 'No items added yet.'}</td></tr>`;
    }

    field('invRows').addEventListener('click', async e => {
      const button = e.target.closest('button');
      if (!button) return;
      const item = HMSStore.getDB().inventory.find(i => i.id === (button.dataset.edit || button.dataset.delete));
      if (!item) return;
      if (button.dataset.edit) return open(item);
      if (!await HMS.confirmAction('Delete Item', `Remove ${item.name} from the inventory?`, 'Delete', 'danger')) return;
      const db = HMSStore.getDB();
      db.inventory = db.inventory.filter(i => i.id !== item.id);
      HMSStore.saveDB(db);
      HMSStore.logActivity('bi-box-seam', 'red', `Removed ${item.name} from the inventory`, 'Inventory');
      HMS.showToast('Item removed.', 'success');
      render();
    });

    field('invForm').addEventListener('submit', e => {
      e.preventDefault();
      const db = HMSStore.getDB();
      const values = {
        name: field('invName').value.trim(),
        category: field('invCat').value,
        block: field('invPlace').value.trim(),
        quantity: Number(field('invQty').value),
        minQuantity: Number(field('invMin').value),
        condition: field('invCond').value,
        updatedOn: new Date().toISOString().slice(0, 10)
      };
      const item = db.inventory.find(i => i.id === editId);
      if (item) Object.assign(item, values);
      else db.inventory.unshift({ id: 'INV-' + Date.now(), ...values });
      HMSStore.saveDB(db);
      HMSStore.logActivity('bi-box-seam', 'blue', `${item ? 'Updated' : 'Added'} ${values.name} (${values.quantity}) in the inventory`, 'Inventory');
      modal.hide();
      HMS.showToast('Item saved.', 'success');
      render();
    });

    if (canManage) field('addItem').addEventListener('click', () => open(null));
    field('invSearch').addEventListener('input', render);
    field('invCategory').addEventListener('change', render);
    render();
  }

  window.HMSInventory = { init };
})(window);
