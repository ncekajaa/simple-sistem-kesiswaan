const token = localStorage.getItem('token');
const role = localStorage.getItem('role');

if (!token || role === 'admin') {
  location.href = '/';
}

const API = '';

async function loadProfile() {
  try {
    const res = await fetch(`${API}/api/profile`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });

    if (!res.ok) {
      localStorage.clear();
      location.href = '/';
      return;
    }

    const data = await res.json();
    renderProfile(data);
  } catch (err) {
    document.getElementById('profileLoading').innerHTML = `
      <p style="color:#dc2626">Gagal memuat profil: ${err.message}</p>
    `;
  }
}

function renderProfile(data) {
  const loading = document.getElementById('profileLoading');
  const content = document.getElementById('profileContent');

  // Avatar & Name
  const nama = data.nama_lengkap || '?';
  document.getElementById('profileAvatar').textContent = nama[0].toUpperCase();
  document.getElementById('profileName').textContent = nama;
  document.getElementById('roleBadge').textContent = data.role === 'guru' ? 'Guru' : 'Siswa';

  if (data.role === 'siswa') {
    document.getElementById('profileSubtitle').textContent = `NIS: ${data.nis} · Kelas ${data.kelas || 'N/A'}`;
    document.title = `Profil Siswa — ${nama}`;
    renderInfoGrid([
      { label: 'NIS', value: data.nis },
      { label: 'Kelas', value: data.kelas || '—' },
      { label: 'Gender', value: data.gender || '—' },
      { label: 'Nomor HP', value: data.nomor_hp || '—' },
      { label: 'Alamat', value: data.alamat || '—', full: true },
    ]);
  } else {
    document.getElementById('profileSubtitle').textContent = `NIP: ${data.nip} · ${data.mata_pelajaran || 'Pengajar'}`;
    document.title = `Profil Guru — ${nama}`;
    renderInfoGrid([
      { label: 'NIP', value: data.nip },
      { label: 'Mata Pelajaran', value: data.mata_pelajaran || '—' },
      { label: 'Gender', value: data.gender || '—' },
      { label: 'Nomor HP', value: data.nomor_hp || '—' },
      { label: 'Alamat', value: data.alamat || '—', full: true },
    ]);
  }

  loading.style.display = 'none';
  content.style.display = 'block';
}

function renderInfoGrid(fields) {
  const grid = document.getElementById('infoGrid');
  grid.innerHTML = fields.map(f => `
    <div class="info-item${f.full ? ' full' : ''}">
      <div class="info-label">${f.label}</div>
      <div class="info-value">${f.value}</div>
    </div>
  `).join('');
}

document.getElementById('btnLogout').addEventListener('click', () => {
  localStorage.clear();
  location.href = '/';
});

loadProfile();