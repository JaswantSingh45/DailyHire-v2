// ============================================================
// DailyHire v2.0 – Global JavaScript Utilities
// ============================================================

const API_BASE = '/api';

// ── Auth helpers ─────────────────────────────────────────────
const Auth = {
  get: () => {
    try { return JSON.parse(localStorage.getItem('dh_user') || 'null'); }
    catch { return null; }
  },
  set: (user) => localStorage.setItem('dh_user', JSON.stringify(user)),
  clear: () => { localStorage.removeItem('dh_user'); localStorage.removeItem('dh_token'); },
  token: () => localStorage.getItem('dh_token'),
  setToken: (t) => localStorage.setItem('dh_token', t),
  isLoggedIn: () => !!localStorage.getItem('dh_token'),
};

// ── API fetch wrapper ────────────────────────────────────────
async function apiFetch(path, options = {}) {
  const token = Auth.token();
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
  return data;
}

// ── Toast notifications ──────────────────────────────────────
function showToast(message, type = 'info', duration = 3500) {
  const container = document.getElementById('toast-container') || (() => {
    const el = document.createElement('div');
    el.id = 'toast-container';
    document.body.appendChild(el);
    return el;
  })();
  const toast = document.createElement('div');
  const icons = { success: '✅', error: '❌', info: '💜' };
  toast.className = `toast toast-${type} fade-in`;
  toast.innerHTML = `<span>${icons[type] || '💡'}</span><span>${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => { toast.style.opacity = '0'; toast.style.transform = 'translateX(100%)'; toast.style.transition = '0.3s'; setTimeout(() => toast.remove(), 300); }, duration);
}

// ── Star renderer ────────────────────────────────────────────
function renderStars(rating) {
  const full = Math.floor(rating);
  const half = rating % 1 >= 0.5;
  let stars = '';
  for (let i = 0; i < full; i++) stars += '★';
  if (half) stars += '½';
  while (stars.replace('½','').length + (half ? 1 : 0) < 5) stars += '☆';
  return `<span class="stars">${'★'.repeat(full)}${'☆'.repeat(5 - full)}</span> <span style="color:var(--text-secondary);font-size:.85rem">${rating.toFixed(1)}</span>`;
}

// ── Worker avatar ────────────────────────────────────────────
function workerAvatar(worker) {
  if (worker.image && worker.image.startsWith('http')) {
    return `<img src="${worker.image}" alt="${worker.name}" class="worker-avatar" onerror="this.outerHTML='<div class=\\'worker-avatar-fallback\\'>${worker.name.charAt(0).toUpperCase()}</div>'" />`;
  }
  return `<div class="worker-avatar-fallback">${(worker.name || 'W').charAt(0).toUpperCase()}</div>`;
}

// ── Build worker card ────────────────────────────────────────
function buildWorkerCard(worker, showBookBtn = true) {
  const skills = (worker.skills || []).slice(0, 3).map(s => `<span class="skill-tag">${s}</span>`).join('');
  const availBadge = worker.available
    ? `<span class="badge badge-available">● Available</span>`
    : `<span class="badge badge-busy">● Busy</span>`;
  const verBadge = worker.verified || worker.verificationStatus === 'verified'
    ? `<span class="badge badge-verified">✓ Verified</span>` : '';

  return `
  <div class="worker-card fade-in" data-id="${worker.id || worker._id}">
    <div class="worker-card-header">
      ${workerAvatar(worker)}
      <div class="worker-info">
        <div class="worker-name">${worker.name}</div>
        <div class="worker-profession">${worker.profession}</div>
        <div class="worker-badges">${availBadge}${verBadge}</div>
      </div>
    </div>
    <div class="worker-rating">${renderStars(worker.rating || 4.5)} · ${worker.reviewCount || 0} reviews · ${worker.distance || '~'}</div>
    ${worker.bio ? `<div class="worker-bio">${worker.bio}</div>` : ''}
    ${skills ? `<div class="worker-skills">${skills}</div>` : ''}
    <div class="worker-footer">
      <div class="worker-price">${worker.priceRange || `₹${worker.hourlyRate}/hr`} <span>/ hour</span></div>
      ${showBookBtn ? `<button class="btn btn-primary btn-sm" onclick="openBookingModal('${worker.id || worker._id}', '${worker.name}', '${worker.profession}', ${worker.hourlyRate || 100})">Book Now</button>` : ''}
    </div>
    ${!worker.available ? `<div style="margin-top:.75rem"><button class="btn btn-outline btn-sm w-full" onclick="getAISuggestions('${worker.profession}', '${worker.id || worker._id}')">🤖 AI: Find Similar Workers</button></div>` : ''}
  </div>`;
}

// ── Navbar scroll effect ─────────────────────────────────────
function initNavbar() {
  const navbar = document.querySelector('.navbar');
  if (!navbar) return;
  window.addEventListener('scroll', () => {
    navbar.classList.toggle('scrolled', window.scrollY > 50);
  });

  // Update nav auth links
  const user = Auth.get();
  const navActions = document.getElementById('nav-actions');
  if (navActions) {
    if (user) {
      navActions.innerHTML = `
        <span style="font-size:.85rem;color:var(--text-secondary)">Hi, ${user.firstName}</span>
        <a href="dashboard.html" class="btn btn-primary btn-sm">Dashboard</a>
        <button class="btn btn-ghost btn-sm" onclick="logout()">Logout</button>`;
    } else {
      navActions.innerHTML = `
        <a href="pages/login.html" class="btn btn-outline btn-sm">Login</a>
        <a href="pages/signup.html" class="btn btn-primary btn-sm">Sign Up Free</a>`;
    }
  }

  // Mobile menu
  const hamburger = document.getElementById('hamburger');
  const mobileMenu = document.getElementById('mobile-menu');
  if (hamburger && mobileMenu) {
    hamburger.addEventListener('click', () => mobileMenu.classList.toggle('open'));
  }
}

// ── Logout ───────────────────────────────────────────────────
function logout() {
  Auth.clear();
  showToast('Logged out successfully', 'info');
  setTimeout(() => window.location.href = '/static-frontend/index.html', 1000);
}

// ── AI Suggestion Modal ──────────────────────────────────────
let currentSuggestionModal = null;

async function getAISuggestions(profession, unavailableHelperId = null) {
  // Create or reuse modal
  let modal = document.getElementById('ai-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'ai-modal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal">
        <button class="modal-close" onclick="document.getElementById('ai-modal').classList.remove('open')">✕</button>
        <div class="ai-header">
          <div class="ai-icon">🤖</div>
          <div>
            <div class="ai-title">AI Worker Assistant</div>
            <div class="ai-subtitle">Finding the best alternatives for you…</div>
          </div>
        </div>
        <div id="ai-modal-body">
          <div class="ai-loading"><div class="ai-spinner"></div> Analyzing available workers…</div>
        </div>
      </div>`;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
  }
  modal.classList.add('open');

  try {
    const data = await apiFetch('/ai/suggest', {
      method: 'POST',
      body: JSON.stringify({ profession, unavailableHelperId }),
    });

    const tipsHTML = data.tips.map(t => `<li>${t}</li>`).join('');
    const workersHTML = data.suggestions.length > 0
      ? data.suggestions.map(w => buildWorkerCard(w, true)).join('')
      : `<div class="empty-state"><div class="icon">🔍</div><h3>No alternatives found</h3><p>Try searching for a different skill.</p></div>`;

    document.getElementById('ai-modal-body').innerHTML = `
      <div class="ai-suggestion-box" style="margin-bottom:1.5rem">
        <ul class="ai-tips">${tipsHTML}</ul>
        <span class="badge badge-ai">🤖 AI Powered · ${data.suggestions.length} suggestions</span>
      </div>
      <h3 style="margin-bottom:1rem;color:var(--text-primary)">Available Workers</h3>
      <div style="display:flex;flex-direction:column;gap:1rem">${workersHTML}</div>`;
  } catch (err) {
    document.getElementById('ai-modal-body').innerHTML = `
      <div class="empty-state"><div class="icon">⚠️</div><h3>AI Service Unavailable</h3><p>${err.message}</p></div>`;
  }
}

// ── Booking Modal ────────────────────────────────────────────
function openBookingModal(helperId, helperName, profession, hourlyRate) {
  if (!Auth.isLoggedIn()) {
    showToast('Please login to book a worker', 'error');
    setTimeout(() => window.location.href = '/static-frontend/pages/login.html', 1200);
    return;
  }

  let modal = document.getElementById('booking-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'booking-modal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal">
        <button class="modal-close" onclick="document.getElementById('booking-modal').classList.remove('open')">✕</button>
        <h2 style="margin-bottom:1.5rem">Book a Worker</h2>
        <div id="booking-modal-body"></div>
      </div>`;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
  }

  document.getElementById('booking-modal-body').innerHTML = `
    <div style="margin-bottom:1.5rem;padding:1rem;background:rgba(124,58,237,.1);border:1px solid rgba(124,58,237,.25);border-radius:12px">
      <div style="font-weight:700;color:var(--text-primary)">${helperName}</div>
      <div style="font-size:.85rem;color:var(--accent-neon)">${profession}</div>
      <div style="font-size:.85rem;color:var(--text-muted)">₹${hourlyRate}/hr</div>
    </div>
    <form id="booking-form" style="display:flex;flex-direction:column;gap:1.25rem">
      <div class="form-group">
        <label class="form-label">Service Required</label>
        <select class="form-select" name="serviceName" required>
          <option value="">Select service…</option>
          <option>Basic Inspection (₹120)</option>
          <option>Standard Repair (₹250)</option>
          <option>Full Service (₹450)</option>
          <option>Emergency Service (₹350)</option>
          <option>Custom Work</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Date</label>
        <input type="date" class="form-input" name="date" required min="${new Date().toISOString().split('T')[0]}" />
      </div>
      <div class="form-group">
        <label class="form-label">Time Slot</label>
        <select class="form-select" name="time">
          <option>9:00 AM</option><option>10:00 AM</option><option>11:00 AM</option>
          <option>12:00 PM</option><option>2:00 PM</option><option>3:00 PM</option>
          <option>4:00 PM</option><option>5:00 PM</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Your Address</label>
        <input type="text" class="form-input" name="address" placeholder="Enter your full address" required />
      </div>
      <div class="form-group">
        <label class="form-label">Special Notes</label>
        <textarea class="form-textarea" name="notes" placeholder="Any special instructions…" style="min-height:80px"></textarea>
      </div>
      <button type="submit" class="btn btn-primary btn-block btn-lg">Confirm Booking</button>
    </form>`;

  modal.classList.add('open');

  document.getElementById('booking-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const user = Auth.get();
    const priceMap = { 'Basic Inspection (₹120)': 120, 'Standard Repair (₹250)': 250, 'Full Service (₹450)': 450, 'Emergency Service (₹350)': 350, 'Custom Work': hourlyRate };
    const serviceName = fd.get('serviceName');
    const submitBtn = e.target.querySelector('[type=submit]');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Booking…';
    try {
      await apiFetch('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          customerId: user?._id || user?.id || 'guest',
          customerName: user ? `${user.firstName} ${user.lastName || ''}`.trim() : 'Customer',
          helperId,
          helperName,
          serviceName,
          price: priceMap[serviceName] || hourlyRate,
          date: fd.get('date'),
          time: fd.get('time'),
          address: fd.get('address'),
          notes: fd.get('notes'),
        }),
      });
      modal.classList.remove('open');
      showToast(`Booking confirmed with ${helperName}! 🎉`, 'success');
    } catch (err) {
      showToast(err.message || 'Booking failed. Try again.', 'error');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Confirm Booking';
    }
  };
}

// ── Init on DOM ready ────────────────────────────────────────
document.addEventListener('DOMContentLoaded', initNavbar);
