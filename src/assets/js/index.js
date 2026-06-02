const token = localStorage.getItem('token');
const role = localStorage.getItem('role');
const username = localStorage.getItem('username');

if (!token || role !== 'admin') {
  location.href = '/';
}

const API = '';
let currentPage = 'dashboard';
let siswaPagination = { page: 1, limit: 10 };
let guruPagination = { page: 1, limit: 10 };
let searchTimers = {};
let editingId = null;
let editingType = null;
let deleteCallback = null;

// DOM refs
const sidebar = document.getElementById('sidebar');
const menuToggle = document.getElementById('menuToggle');
const sidebarClose = document.getElementById('sidebarClose');
const modalOverlay = document.getElementById('modalOverlay');
const confirmOverlay = document.getElementById('confirmOverlay');
const toast = document.getElementById('toast');

// Init UI
document.getElementById('userName').textContent = username || 'Admin';
document.getElementById('userAvatar').textContent = (username || 'A')[0].toUpperCase();
document.getElementById('topbarUser').textContent = username || 'Admin';

// ========== NAVIGATION ==========
document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', (e) => {
    e.preventDefault();
    const page = item.dataset.page;
    navigateTo(page);
    if (window.innerWidth < 768) sidebar.classList.remove('open');
  });
});

function navigateTo(page) {
  currentPage = page;
  document.querySelectorAll('.nav-item').forEach(i => i.classList.toggle('active', i.dataset.page === page));
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.id === `page-${page}`));
  const titles = { dashboard: 'Dashboard', siswa: 'Data Siswa', guru: 'Data Guru', admin: 'Data Admin' };
  document.getElementById('pageTitle').textContent = titles[page] || page;

  if (page === 'dashboard') loadDashboard();
  if (page === 'siswa') { siswaPagination.page = 1; loadSiswa(); }
  if (page === 'guru') { guruPagination.page = 1; loadGuru(); }
  if (page === 'admin') loadAdmin();
}

menuToggle.addEventListener('click', () => sidebar.classList.toggle('open'));
sidebarClose.addEventListener('click', () => sidebar.classList.remove('open'));

document.getElementById('btnLogout').addEventListener('click', () => {
  localStorage.clear();
  location.href = '/auth.html';
});

// ========== API HELPER ==========
async function api(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      ...(options.headers || {})
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Terjadi kesalahan');
  return data;
}

// ========== DASHBOARD ==========
async function loadDashboard() {
  try {
    const stats = await api('/api/stats');
    document.getElementById('statSiswa').textContent = stats.siswa;
    document.getElementById('statGuru').textContent = stats.guru;
    document.getElementById('statAdmin').textContent = stats.admin;

    const chartEl = document.getElementById('kelasChart');
    if (!stats.byKelas.length) {
      chartEl.innerHTML = '<p style="color:var(--text-muted);font-size:14px">Belum ada data siswa</p>';
      return;
    }
    const max = Math.max(...stats.byKelas.map(r => parseInt(r.total)));
    chartEl.innerHTML = stats.byKelas.map(r => `
      <div class="kelas-bar-row">
        <div class="kelas-bar-label">${r.kelas || 'N/A'}</div>
        <div class="kelas-bar-track"><div class="kelas-bar-fill" style="width:${max ? (r.total / max * 100) : 0}%"></div></div>
        <div class="kelas-bar-val">${r.total}</div>
      </div>
    `).join('');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ========== SISWA ==========
async function loadSiswa() {
  const search = document.getElementById('searchSiswa').value;
  const kelas = document.getElementById('filterKelas').value;
  const { page, limit } = siswaPagination;

  const tbody = document.getElementById('siswaTableBody');
  tbody.innerHTML = '<tr><td colspan="7" class="loading-row">Memuat data...</td></tr>';

  try {
    const params = new URLSearchParams({ page, limit });
    if (search) params.set('search', search);
    if (kelas) params.set('kelas', kelas);

    const data = await api(`/api/siswa?${params}`);
    renderSiswaTable(data.data, page, limit);
    renderPagination('siswaPagination', page, Math.ceil(data.total / limit), (p) => {
      siswaPagination.page = p;
      loadSiswa();
    });

    // Populate kelas filter
    if (!document.getElementById('filterKelas').dataset.loaded) {
      const allSiswa = await api('/api/siswa?limit=1000');
      const kelasSet = [...new Set(allSiswa.data.map(s => s.kelas).filter(Boolean))].sort();
      const sel = document.getElementById('filterKelas');
      kelasSet.forEach(k => {
        if (!sel.querySelector(`option[value="${k}"]`)) {
          const opt = document.createElement('option');
          opt.value = k; opt.textContent = k;
          sel.appendChild(opt);
        }
      });
      sel.dataset.loaded = '1';
    }
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-row">${err.message}</td></tr>`;
  }
}

function renderSiswaTable(rows, page, limit) {
  const tbody = document.getElementById('siswaTableBody');
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-row">Tidak ada data</td></tr>';
    return;
  }
  tbody.innerHTML = rows.map((r, i) => `
    <tr>
      <td>${(page - 1) * limit + i + 1}</td>
      <td>${r.nis}</td>
      <td><strong>${r.nama_lengkap}</strong></td>
      <td>${r.kelas || '—'}</td>
      <td><span class="badge badge-${r.gender === 'Laki-laki' ? 'p' : 'l'}">${r.gender || '—'}</span></td>
      <td>${r.nomor_hp || '—'}</td>
      <td>
        <div class="action-btns">
          <button class="btn-icon edit" onclick="editSiswa(${r.id})" title="Edit">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
          </button>
          <button class="btn-icon del" onclick="deleteSiswa(${r.id}, '${r.nama_lengkap}')" title="Hapus">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/>
              <path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/>
            </svg>
          </button>
        </div>
      </td>
    </tr>
  `).join('');
}

document.getElementById('searchSiswa').addEventListener('input', () => {
  clearTimeout(searchTimers.siswa);
  searchTimers.siswa = setTimeout(() => { siswaPagination.page = 1; loadSiswa(); }, 400);
});

document.getElementById('filterKelas').addEventListener('change', () => { siswaPagination.page = 1; loadSiswa(); });

document.getElementById('btnAddSiswa').addEventListener('click', () => openSiswaModal());

function openSiswaModal(data = null) {
  editingId = data?.id || null;
  editingType = 'siswa';
  document.getElementById('modalTitle').textContent = data ? 'Edit Siswa' : 'Tambah Siswa';
  document.getElementById('modalForm').innerHTML = `
    <div class="form-group"><label>NIS *</label><input type="text" name="nis" value="${data?.nis || ''}" required></div>
    <div class="form-group"><label>Nama Lengkap *</label><input type="text" name="nama_lengkap" value="${data?.nama_lengkap || ''}" required></div>
    <div class="form-group"><label>Kelas</label><input type="text" name="kelas" value="${data?.kelas || ''}" placeholder="Contoh: X IPA 1"></div>
    <div class="form-group"><label>Gender</label>
      <select name="gender">
        <option value="">Pilih Gender</option>
        <option value="Laki-laki" ${data?.gender === 'Laki-laki' ? 'selected' : ''}>Laki-laki</option>
        <option value="Perempuan" ${data?.gender === 'Perempuan' ? 'selected' : ''}>Perempuan</option>
      </select>
    </div>
    <div class="form-group"><label>Nomor HP</label><input type="text" name="nomor_hp" value="${data?.nomor_hp || ''}"></div>
    <div class="form-group"><label>Alamat</label><textarea name="alamat">${data?.alamat || ''}</textarea></div>
  `;
  modalOverlay.classList.add('open');
}

async function editSiswa(id) {
  try {
    const data = await api(`/api/siswa/${id}`);
    openSiswaModal(data);
  } catch (err) { showToast(err.message, 'error'); }
}

function deleteSiswa(id, nama) {
  document.getElementById('confirmMsg').textContent = `Hapus data siswa "${nama}"?`;
  confirmOverlay.classList.add('open');
  deleteCallback = async () => {
    try {
      await api(`/api/siswa/${id}`, { method: 'DELETE' });
      showToast('Siswa berhasil dihapus', 'success');
      loadSiswa();
    } catch (err) { showToast(err.message, 'error'); }
  };
}

// ========== GURU ==========
async function loadGuru() {
  const search = document.getElementById('searchGuru').value;
  const { page, limit } = guruPagination;
  const tbody = document.getElementById('guruTableBody');
  tbody.innerHTML = '<tr><td colspan="7" class="loading-row">Memuat data...</td></tr>';
  try {
    const params = new URLSearchParams({ page, limit });
    if (search) params.set('search', search);
    const data = await api(`/api/guru?${params}`);
    renderGuruTable(data.data, page, limit);
    renderPagination('guruPagination', page, Math.ceil(data.total / limit), (p) => {
      guruPagination.page = p;
      loadGuru();
    });
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-row">${err.message}</td></tr>`;
  }
}

function renderGuruTable(rows, page, limit) {
  const tbody = document.getElementById('guruTableBody');
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-row">Tidak ada data</td></tr>';
    return;
  }
  tbody.innerHTML = rows.map((r, i) => `
    <tr>
      <td>${(page - 1) * limit + i + 1}</td>
      <td>${r.nip}</td>
      <td><strong>${r.nama_lengkap}</strong></td>
      <td>${r.mata_pelajaran || '—'}</td>
      <td><span class="badge badge-${r.gender === 'Laki-laki' ? 'p' : 'l'}">${r.gender || '—'}</span></td>
      <td>${r.nomor_hp || '—'}</td>
      <td>
        <div class="action-btns">
          <button class="btn-icon edit" onclick="editGuru(${r.id})" title="Edit">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
          </button>
          <button class="btn-icon del" onclick="deleteGuru(${r.id}, '${r.nama_lengkap}')" title="Hapus">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/>
              <path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/>
            </svg>
          </button>
        </div>
      </td>
    </tr>
  `).join('');
}

document.getElementById('searchGuru').addEventListener('input', () => {
  clearTimeout(searchTimers.guru);
  searchTimers.guru = setTimeout(() => { guruPagination.page = 1; loadGuru(); }, 400);
});

document.getElementById('btnAddGuru').addEventListener('click', () => openGuruModal());

function openGuruModal(data = null) {
  editingId = data?.id || null;
  editingType = 'guru';
  document.getElementById('modalTitle').textContent = data ? 'Edit Guru' : 'Tambah Guru';
  document.getElementById('modalForm').innerHTML = `
    <div class="form-group"><label>NIP *</label><input type="text" name="nip" value="${data?.nip || ''}" required></div>
    <div class="form-group"><label>Nama Lengkap *</label><input type="text" name="nama_lengkap" value="${data?.nama_lengkap || ''}" required></div>
    <div class="form-group"><label>Gender</label>
      <select name="gender">
        <option value="">Pilih Gender</option>
        <option value="Laki-laki" ${data?.gender === 'Laki-laki' ? 'selected' : ''}>Laki-laki</option>
        <option value="Perempuan" ${data?.gender === 'Perempuan' ? 'selected' : ''}>Perempuan</option>
      </select>
    </div>
    <div class="form-group"><label>Mata Pelajaran</label><input type="text" name="mata_pelajaran" value="${data?.mata_pelajaran || ''}"></div>
    <div class="form-group"><label>Nomor HP</label><input type="text" name="nomor_hp" value="${data?.nomor_hp || ''}"></div>
    <div class="form-group"><label>Alamat</label><textarea name="alamat">${data?.alamat || ''}</textarea></div>
  `;
  modalOverlay.classList.add('open');
}

async function editGuru(id) {
  try {
    const data = await api(`/api/guru/${id}`);
    openGuruModal(data);
  } catch (err) { showToast(err.message, 'error'); }
}

function deleteGuru(id, nama) {
  document.getElementById('confirmMsg').textContent = `Hapus data guru "${nama}"?`;
  confirmOverlay.classList.add('open');
  deleteCallback = async () => {
    try {
      await api(`/api/guru/${id}`, { method: 'DELETE' });
      showToast('Guru berhasil dihapus', 'success');
      loadGuru();
    } catch (err) { showToast(err.message, 'error'); }
  };
}

// ========== ADMIN ==========
async function loadAdmin() {
  const tbody = document.getElementById('adminTableBody');
  tbody.innerHTML = '<tr><td colspan="4" class="loading-row">Memuat data...</td></tr>';
  try {
    const data = await api('/api/admin');
    if (!data.data.length) {
      tbody.innerHTML = '<tr><td colspan="4" class="empty-row">Tidak ada data</td></tr>';
      return;
    }
    tbody.innerHTML = data.data.map((r, i) => `
      <tr>
        <td>${i + 1}</td>
        <td><strong>${r.username}</strong></td>
        <td>${new Date(r.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
        <td>
          <div class="action-btns">
            <button class="btn-icon edit" onclick="editAdmin(${r.id}, '${r.username}')" title="Edit">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
              </svg>
            </button>
            <button class="btn-icon del" onclick="deleteAdmin(${r.id}, '${r.username}')" title="Hapus">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/>
                <path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/>
              </svg>
            </button>
          </div>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="4" class="empty-row">${err.message}</td></tr>`;
  }
}

document.getElementById('btnAddAdmin').addEventListener('click', () => {
  editingId = null;
  editingType = 'admin';
  document.getElementById('modalTitle').textContent = 'Tambah Admin';
  document.getElementById('modalForm').innerHTML = `
    <div class="form-group"><label>Username *</label><input type="text" name="username" required></div>
    <div class="form-group"><label>Password *</label><input type="password" name="password" required></div>
  `;
  modalOverlay.classList.add('open');
});

function editAdmin(id, username) {
  editingId = id;
  editingType = 'admin';
  document.getElementById('modalTitle').textContent = 'Edit Admin';
  document.getElementById('modalForm').innerHTML = `
    <div class="form-group"><label>Username *</label><input type="text" name="username" value="${username}" required></div>
    <div class="form-group"><label>Password Baru <small style="color:var(--text-muted)">(kosongkan jika tidak diubah)</small></label><input type="password" name="password"></div>
  `;
  modalOverlay.classList.add('open');
}

function deleteAdmin(id, username) {
  document.getElementById('confirmMsg').textContent = `Hapus admin "${username}"?`;
  confirmOverlay.classList.add('open');
  deleteCallback = async () => {
    try {
      await api(`/api/admin/${id}`, { method: 'DELETE' });
      showToast('Admin berhasil dihapus', 'success');
      loadAdmin();
    } catch (err) { showToast(err.message, 'error'); }
  };
}

// ========== MODAL SAVE ==========
document.getElementById('btnSave').addEventListener('click', async () => {
  const form = document.getElementById('modalForm');
  const inputs = form.querySelectorAll('input[required], select[required]');
  for (const inp of inputs) {
    if (!inp.value.trim()) { inp.focus(); showToast('Mohon isi semua field wajib', 'error'); return; }
  }

  const body = {};
  form.querySelectorAll('input, select, textarea').forEach(el => {
    if (el.name) body[el.name] = el.value.trim();
  });

  const btn = document.getElementById('btnSave');
  btn.disabled = true;
  btn.textContent = 'Menyimpan...';

  try {
    if (editingType === 'siswa') {
      if (editingId) {
        await api(`/api/siswa/${editingId}`, { method: 'PUT', body });
        showToast('Data siswa berhasil diperbarui', 'success');
      } else {
        await api('/api/siswa', { method: 'POST', body });
        showToast('Siswa berhasil ditambahkan', 'success');
        closeModal();
      }
      loadSiswa();

    } else if (editingType === 'guru') {
      if (editingId) {
        await api(`/api/guru/${editingId}`, { method: 'PUT', body });
        showToast('Data guru berhasil diperbarui', 'success');
      } else {
        await api('/api/guru', { method: 'POST', body });
        showToast('Guru berhasil ditambahkan', 'success');
      }
      closeModal();
      loadGuru();

    } else if (editingType === 'admin') {
      if (!body.password) delete body.password;
      if (editingId) {
        await api(`/api/admin/${editingId}`, { method: 'PUT', body });
        showToast('Admin berhasil diperbarui', 'success');
      } else {
        await api('/api/admin', { method: 'POST', body });
        showToast('Admin berhasil ditambahkan', 'success');
      }
      closeModal();
      loadAdmin();
    }
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Simpan';
  }
});

function closeModal() {
  modalOverlay.classList.remove('open');
  editingId = null;
  editingType = null;
}

document.getElementById('modalClose').addEventListener('click', closeModal);
document.getElementById('btnCancel').addEventListener('click', closeModal);
modalOverlay.addEventListener('click', (e) => { if (e.target === modalOverlay) closeModal(); });

// Confirm modal
document.getElementById('confirmOk').addEventListener('click', async () => {
  confirmOverlay.classList.remove('open');
  if (deleteCallback) { await deleteCallback(); deleteCallback = null; }
});

document.getElementById('confirmCancel').addEventListener('click', () => {
  confirmOverlay.classList.remove('open');
  deleteCallback = null;
});

// ========== PAGINATION ==========
function renderPagination(containerId, current, totalPages, onPage) {
  const container = document.getElementById(containerId);
  if (totalPages <= 1) { container.innerHTML = ''; return; }

  let html = '';
  html += `<button class="page-btn" ${current === 1 ? 'disabled' : ''} onclick="(${onPage})(${current - 1})">‹</button>`;

  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || (p >= current - 1 && p <= current + 1)) {
      html += `<button class="page-btn ${p === current ? 'active' : ''}" onclick="(${onPage})(${p})">${p}</button>`;
    } else if (p === current - 2 || p === current + 2) {
      html += `<button class="page-btn" disabled>…</button>`;
    }
  }
}