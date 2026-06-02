const API = '';
let currentRole = 'admin';

const roleTabs = document.querySelectorAll('.role-tab');
const usernameInput = document.getElementById('username');
const passwordGroup = document.getElementById('passwordGroup');
const usernameLabel = document.getElementById('usernameLabel');
const loginHint = document.getElementById('loginHint');
const alertMsg = document.getElementById('alertMsg');
const btnLogin = document.getElementById('btnLogin');
const loginForm = document.getElementById('loginForm');
const togglePw = document.getElementById('togglePw');
const passwordInput = document.getElementById('password');

// If already logged in, redirect
const token = localStorage.getItem('token');
const role = localStorage.getItem('role');
if (token && role) {
  if (role === 'admin') location.href = '/dashboard';
  else location.href = '/profile';
}

roleTabs.forEach(tab => {
  tab.addEventListener('click', () => {
    roleTabs.forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    currentRole = tab.dataset.role;
    updateForm();
  });
});

function updateForm() {
  alertMsg.style.display = 'none';
  usernameInput.value = '';
  passwordInput.value = '';

  if (currentRole === 'admin') {
    usernameLabel.textContent = 'Username';
    usernameInput.placeholder = 'Masukkan username';
    passwordGroup.style.display = 'block';
    loginHint.textContent = 'Login sebagai Admin menggunakan username & password';
  } else if (currentRole === 'guru') {
    usernameLabel.textContent = 'NIP';
    usernameInput.placeholder = 'Masukkan NIP guru';
    passwordGroup.style.display = 'none';
    loginHint.textContent = 'Login sebagai Guru cukup menggunakan NIP';
  } else {
    usernameLabel.textContent = 'NIS';
    usernameInput.placeholder = 'Masukkan NIS siswa';
    passwordGroup.style.display = 'none';
    loginHint.textContent = 'Login sebagai Siswa cukup menggunakan NIS';
  }
}

togglePw.addEventListener('click', () => {
  const type = passwordInput.type === 'password' ? 'text' : 'password';
  passwordInput.type = type;
});

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  await handleLogin();
});

async function handleLogin() {
  alertMsg.style.display = 'none';
  btnLogin.disabled = true;
  btnLogin.innerHTML = '<span>Memproses...</span>';

  const username = usernameInput.value.trim();
  const password = passwordInput.value;

  if (!username) {
    showAlert('Mohon isi field ini');
    btnLogin.disabled = false;
    btnLogin.innerHTML = '<span>Masuk</span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M12 5l7 7-7 7"/></svg>';
    return;
  }

  try {
    const body = { username, role: currentRole };
    if (currentRole === 'admin') body.password = password;

    const res = await fetch(`${API}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    const data = await res.json();

    if (!res.ok) {
      showAlert(data.error || 'Login gagal');
      return;
    }

    localStorage.setItem('token', data.token);
    localStorage.setItem('role', data.role);
    localStorage.setItem('username', data.username || data.nama || username);

    if (data.role === 'admin') {
      location.href = '/dashboard';
    } else {
      location.href = '/profile';
    }

  } catch (err) {
    showAlert('Gagal terhubung ke server');
  } finally {
    btnLogin.disabled = false;
    btnLogin.innerHTML = '<span>Masuk</span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M12 5l7 7-7 7"/></svg>';
  }
}

function showAlert(msg) {
  alertMsg.textContent = msg;
  alertMsg.style.display = 'block';
}