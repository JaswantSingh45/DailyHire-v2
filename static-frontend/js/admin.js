(() => {
  const adminUser = Auth.get();
  const isAdmin = adminUser && (
    adminUser.accountType === 'admin' ||
    adminUser.role === 'admin' ||
    adminUser.isAdmin === true
  );

  if (!Auth.isLoggedIn() || !isAdmin) {
    Auth.clear();
    window.location.replace('login.html');
    return;
  }

  const titleByPanel = {
    overview: 'Overview',
    pending: 'Verification Queue',
    helpers: 'Helpers',
    users: 'Customers',
    bookings: 'Bookings',
    'add-helper': 'Add Helper',
  };
  let data = { stats: {}, helpers: [], users: [], bookings: [] };

  document.getElementById('admin-name').textContent =
    `${adminUser.firstName || ''} ${adminUser.lastName || ''}`.trim() || 'Administrator';
  document.getElementById('admin-email').textContent = adminUser.email || '';

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[char]);
  }

  function formatDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
  }

  function formatCurrency(value) {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(Number(value) || 0);
  }

  function getId(item) {
    return item._id || item.id || item.customId || '';
  }

  function statusOf(helper) {
    return helper.verificationStatus || (helper.verified ? 'verified' : 'pending');
  }

  function statusBadge(status) {
    const safeStatus = escapeHtml(String(status || 'unknown').toLowerCase());
    return `<span class="admin-status status-${safeStatus}">${escapeHtml(status || 'Unknown')}</span>`;
  }

  function proofLink(value) {
    const url = String(value || '');
    const isDataProof = /^data:(image\/(jpeg|png|webp)|application\/pdf);base64,/i.test(url);
    const isHttpProof = /^https?:\/\//i.test(url);
    if (!isDataProof && !isHttpProof) return 'Not uploaded';
    return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">View ID proof</a>`;
  }

  function emptyRow(columns, message) {
    return `<tr><td colspan="${columns}" class="admin-empty">${escapeHtml(message)}</td></tr>`;
  }

  function showMessage(message, isError = false) {
    const element = document.getElementById('admin-message');
    element.textContent = message;
    element.classList.toggle('error', isError);
    element.classList.remove('hidden');
    if (!isError) setTimeout(() => element.classList.add('hidden'), 3500);
  }

  function renderStats() {
    const stats = data.stats;
    document.getElementById('stat-users').textContent = stats.totalUsers ?? data.users.length;
    document.getElementById('stat-helpers').textContent = stats.totalHelpers ?? data.helpers.length;
    document.getElementById('stat-pending').textContent = stats.pendingApprovals ?? data.helpers.filter((h) => statusOf(h) === 'pending').length;
    document.getElementById('stat-bookings').textContent = stats.totalBookings ?? data.bookings.length;
    document.getElementById('stat-revenue').textContent = formatCurrency(stats.totalRevenue);
  }

  function renderPendingHelpers() {
    const pending = data.helpers.filter((helper) => statusOf(helper) === 'pending');
    document.getElementById('pending-count').textContent = pending.length;
    document.getElementById('pending-helpers').innerHTML = pending.length
      ? pending.map((helper) => `
        <tr>
          <td><strong>${escapeHtml(helper.name || 'Unnamed helper')}</strong><br><small>${escapeHtml(helper.email || '')}</small></td>
          <td>${escapeHtml(helper.profession || '—')}</td>
          <td>${escapeHtml(helper.phone || '—')}</td>
          <td>${escapeHtml(helper.govIdType || '—')}<br><small>${escapeHtml(helper.govIdNumber || '—')}</small></td>
          <td>${proofLink(helper.govIdProofUrl)}</td>
          <td>${formatDate(helper.createdAt)}</td>
          <td><div class="admin-actions">
            <button class="admin-action approve" data-action="verify-helper" data-id="${escapeHtml(getId(helper))}" data-status="verified">Approve</button>
            <button class="admin-action reject" data-action="verify-helper" data-id="${escapeHtml(getId(helper))}" data-status="rejected">Reject</button>
          </div></td>
        </tr>`).join('')
      : emptyRow(7, 'No helpers are waiting for verification.');
  }

  function renderHelpers() {
    const helpers = [...data.helpers].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    document.getElementById('helpers-list').innerHTML = helpers.length
      ? helpers.map((helper) => `
        <tr>
          <td><strong>${escapeHtml(helper.name || 'Unnamed helper')}</strong><br><small>${escapeHtml(helper.email || helper.customId || '')}</small></td>
          <td>${escapeHtml(helper.profession || '—')}</td>
          <td>${formatCurrency(helper.hourlyRate)}</td>
          <td>${statusBadge(statusOf(helper))}</td>
          <td><div class="admin-actions">
            ${statusOf(helper) !== 'verified' ? `<button class="admin-action approve" data-action="verify-helper" data-id="${escapeHtml(getId(helper))}" data-status="verified">Approve</button>` : ''}
            <button class="admin-action delete" data-action="delete-helper" data-id="${escapeHtml(getId(helper))}" data-name="${escapeHtml(helper.name || 'this helper')}">Delete</button>
          </div></td>
        </tr>`).join('')
      : emptyRow(5, 'No helper profiles found.');
  }

  function renderUsers() {
    const customers = data.users.filter((user) => (user.accountType || user.role) === 'customer');
    document.getElementById('users-list').innerHTML = customers.length
      ? customers.map((user) => `
        <tr>
          <td><strong>${escapeHtml(`${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username || 'Customer')}</strong></td>
          <td>${escapeHtml(user.email || '—')}</td>
          <td>${escapeHtml(user.phone || '—')}</td>
          <td>${formatDate(user.createdAt)}</td>
          <td><button class="admin-action delete" data-action="delete-user" data-id="${escapeHtml(getId(user))}" data-name="${escapeHtml(user.firstName || 'this customer')}">Delete</button></td>
        </tr>`).join('')
      : emptyRow(5, 'No customer accounts found.');
  }

  function renderBookings() {
    const rows = [...data.bookings].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    const html = rows.length
      ? rows.map((booking) => bookingRow(booking)).join('')
      : emptyRow(7, 'No bookings found.');
    document.getElementById('bookings-list').innerHTML = html;
    document.getElementById('recent-bookings').innerHTML = rows.length
      ? rows.slice(0, 5).map((booking) => `
        <tr>
          <td><strong>${escapeHtml(getId(booking) || '—')}</strong></td>
          <td>${escapeHtml(booking.customerName || booking.customer?.name || '—')}</td>
          <td>${escapeHtml(booking.helperName || booking.helper?.name || '—')}</td>
          <td>${escapeHtml(booking.serviceName || booking.service || '—')}</td>
          <td>${statusBadge(booking.status)}</td>
        </tr>`).join('')
      : emptyRow(5, 'No bookings yet.');
  }

  function bookingRow(booking) {
    const status = String(booking.status || 'pending').toLowerCase();
    const statuses = ['pending', 'confirmed', 'completed', 'cancelled'];
    const options = statuses.map((item) =>
      `<option value="${item}" ${item === status ? 'selected' : ''}>${item}</option>`
    ).join('');
    return `<tr>
      <td><strong>${escapeHtml(getId(booking) || '—')}</strong><br><small>${formatDate(booking.createdAt)}</small></td>
      <td>${escapeHtml(booking.customerName || booking.customer?.name || '—')}</td>
      <td>${escapeHtml(booking.helperName || booking.helper?.name || '—')}</td>
      <td>${escapeHtml(booking.serviceName || booking.service || '—')}</td>
      <td>${formatCurrency(booking.price)}</td>
      <td>${statusBadge(status)}</td>
      <td><div class="admin-actions">
        <select class="admin-booking-status" aria-label="Booking status" data-booking-status="${escapeHtml(getId(booking))}">${options}</select>
        <button class="admin-action" data-action="save-booking" data-id="${escapeHtml(getId(booking))}">Save</button>
      </div></td>
    </tr>`;
  }

  async function loadData() {
    const loading = document.getElementById('admin-loading');
    loading.classList.remove('hidden');
    try {
      const [stats, helpers, users, bookings] = await Promise.all([
        apiFetch('/admin/stats'),
        apiFetch('/admin/helpers'),
        apiFetch('/admin/users'),
        apiFetch('/admin/bookings'),
      ]);
      data = {
        stats,
        helpers: Array.isArray(helpers) ? helpers : [],
        users: Array.isArray(users) ? users : [],
        bookings: Array.isArray(bookings) ? bookings : [],
      };
      renderStats();
      renderPendingHelpers();
      renderHelpers();
      renderUsers();
      renderBookings();
      document.getElementById('admin-message').classList.add('hidden');
    } catch (error) {
      showMessage(error.message || 'Could not load admin data.', true);
    } finally {
      loading.classList.add('hidden');
    }
  }

  async function performAction(button) {
    const { action, id, status, name } = button.dataset;
    if (!id) return;
    button.disabled = true;
    try {
      if (action === 'verify-helper') {
        await apiFetch(`/admin/helpers/${encodeURIComponent(id)}/verify`, {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        });
        showMessage(`Helper ${status === 'verified' ? 'approved' : 'rejected'}.`);
      } else if (action === 'delete-helper') {
        if (!confirm(`Delete helper profile for ${name}?`)) return;
        await apiFetch(`/admin/helpers/${encodeURIComponent(id)}`, { method: 'DELETE' });
        showMessage('Helper profile deleted.');
      } else if (action === 'delete-user') {
        if (!confirm(`Delete customer account for ${name}?`)) return;
        await apiFetch(`/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE' });
        showMessage('Customer account deleted.');
      } else if (action === 'save-booking') {
        const select = document.querySelector(`[data-booking-status="${CSS.escape(id)}"]`);
        await apiFetch(`/admin/bookings/${encodeURIComponent(id)}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: select.value }),
        });
        showMessage('Booking status updated.');
      }
      await loadData();
    } catch (error) {
      showMessage(error.message || 'The action could not be completed.', true);
    } finally {
      button.disabled = false;
    }
  }

  document.querySelectorAll('[data-panel-target]').forEach((button) => {
    button.addEventListener('click', () => {
      const panel = button.dataset.panelTarget;
      document.querySelectorAll('.admin-panel').forEach((item) => item.classList.remove('active'));
      document.getElementById(`panel-${panel}`).classList.add('active');
      document.querySelectorAll('.admin-menu button').forEach((item) => item.classList.toggle('active', item === button));
      document.getElementById('panel-title').textContent = titleByPanel[panel];
    });
  });

  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (button) performAction(button);
  });

  document.getElementById('refresh-admin').addEventListener('click', loadData);
  document.getElementById('add-helper-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    try {
      await apiFetch('/admin/helpers', {
        method: 'POST',
        body: JSON.stringify({
          name: values.get('name').trim(),
          profession: values.get('profession').trim(),
          hourlyRate: Number(values.get('hourlyRate')),
          phone: values.get('phone').trim(),
          bio: values.get('bio').trim(),
          verified: values.get('verified') === 'on',
        }),
      });
      form.reset();
      form.elements.hourlyRate.value = 85;
      form.elements.verified.checked = true;
      showMessage('Helper profile created.');
      document.querySelector('[data-panel-target="helpers"]').click();
      await loadData();
    } catch (error) {
      showMessage(error.message || 'Could not create helper.', true);
    } finally {
      submit.disabled = false;
    }
  });

  loadData();
})();
