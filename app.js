require('dotenv').config();
const express = require('express');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'kesiswaan_secret_key_2024';

// Database connection
const pool = new Pool({
  connectionString: 'postgresql://neondb_owner:npg_IP7NVro6kTLj@ep-odd-sun-aqarm8df-pooler.c-8.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require',
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : { rejectUnauthorized: false }
});

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/assets', express.static(path.join(__dirname, 'src/assets')));

// Init DB Tables
async function initDB() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS admin (
        id SERIAL PRIMARY KEY,
        username VARCHAR(100) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS siswa (
        id SERIAL PRIMARY KEY,
        nis VARCHAR(20) UNIQUE NOT NULL,
        nama_lengkap VARCHAR(150) NOT NULL,
        kelas VARCHAR(20),
        nomor_hp VARCHAR(20),
        gender VARCHAR(10),
        alamat TEXT,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS guru (
        id SERIAL PRIMARY KEY,
        nip VARCHAR(30) UNIQUE NOT NULL,
        nama_lengkap VARCHAR(150) NOT NULL,
        gender VARCHAR(10),
        mata_pelajaran VARCHAR(100),
        nomor_hp VARCHAR(20),
        alamat TEXT,
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

    // Seed default admin if not exists
    const adminCheck = await pool.query('SELECT id FROM admin WHERE username = $1', ['admin']);
    if (adminCheck.rows.length === 0) {
      const hashed = await bcrypt.hash('admin123', 10);
      await pool.query('INSERT INTO admin (username, password) VALUES ($1, $2)', ['admin', hashed]);
      console.log('Default admin created: admin / admin123');
    }

    console.log('Database initialized successfully');
  } catch (err) {
    console.error('DB init error:', err.message);
  }
}

// Auth Middleware
function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

function adminOnly(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
  next();
}

// ==================== AUTH ROUTES ====================

// Login
app.post('/api/auth/login', async (req, res) => {
  const { username, password, role } = req.body;

  try {
    if (role === 'admin') {
      const result = await pool.query('SELECT * FROM admin WHERE username = $1', [username]);
      if (!result.rows.length) return res.status(401).json({ error: 'Username tidak ditemukan' });

      const admin = result.rows[0];
      const valid = await bcrypt.compare(password, admin.password);
      if (!valid) return res.status(401).json({ error: 'Password salah' });

      const token = jwt.sign({ id: admin.id, username: admin.username, role: 'admin' }, JWT_SECRET, { expiresIn: '8h' });
      return res.json({ token, role: 'admin', username: admin.username });

    } else if (role === 'guru') {
      const result = await pool.query('SELECT * FROM guru WHERE nip = $1', [username]);
      if (!result.rows.length) return res.status(401).json({ error: 'NIP tidak ditemukan' });

      const guru = result.rows[0];
      const token = jwt.sign({ id: guru.id, nama: guru.nama_lengkap, role: 'guru', nip: guru.nip }, JWT_SECRET, { expiresIn: '8h' });
      return res.json({ token, role: 'guru', nama: guru.nama_lengkap, nip: guru.nip });

    } else if (role === 'siswa') {
      const result = await pool.query('SELECT * FROM siswa WHERE nis = $1', [username]);
      if (!result.rows.length) return res.status(401).json({ error: 'NIS tidak ditemukan' });

      const siswa = result.rows[0];
      const token = jwt.sign({ id: siswa.id, nama: siswa.nama_lengkap, role: 'siswa', nis: siswa.nis }, JWT_SECRET, { expiresIn: '8h' });
      return res.json({ token, role: 'siswa', nama: siswa.nama_lengkap, nis: siswa.nis });
    }

    res.status(400).json({ error: 'Role tidak valid' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// ==================== SISWA ROUTES ====================

app.get('/api/siswa', authMiddleware, async (req, res) => {
  try {
    const { search, kelas, page = 1, limit = 10 } = req.query;
    let query = 'SELECT * FROM siswa WHERE 1=1';
    const params = [];
    let idx = 1;

    if (search) {
      query += ` AND (nama_lengkap ILIKE $${idx} OR nis ILIKE $${idx})`;
      params.push(`%${search}%`);
      idx++;
    }
    if (kelas) {
      query += ` AND kelas = $${idx}`;
      params.push(kelas);
      idx++;
    }

    const countResult = await pool.query(query.replace('SELECT *', 'SELECT COUNT(*)'), params);
    const total = parseInt(countResult.rows[0].count);

    query += ` ORDER BY created_at DESC LIMIT $${idx} OFFSET $${idx + 1}`;
    params.push(parseInt(limit), (parseInt(page) - 1) * parseInt(limit));

    const result = await pool.query(query, params);
    res.json({ data: result.rows, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/siswa/:id', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM siswa WHERE id = $1', [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Siswa tidak ditemukan' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/siswa', authMiddleware, adminOnly, async (req, res) => {
  const { nis, nama_lengkap, kelas, nomor_hp, gender, alamat } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO siswa (nis, nama_lengkap, kelas, nomor_hp, gender, alamat) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
      [nis, nama_lengkap, kelas, nomor_hp, gender, alamat]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ error: 'NIS sudah terdaftar' });
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/siswa/:id', authMiddleware, adminOnly, async (req, res) => {
  const { nis, nama_lengkap, kelas, nomor_hp, gender, alamat } = req.body;
  try {
    const result = await pool.query(
      'UPDATE siswa SET nis=$1, nama_lengkap=$2, kelas=$3, nomor_hp=$4, gender=$5, alamat=$6 WHERE id=$7 RETURNING *',
      [nis, nama_lengkap, kelas, nomor_hp, gender, alamat, req.params.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Siswa tidak ditemukan' });
    res.json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ error: 'NIS sudah terdaftar' });
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/siswa/:id', authMiddleware, adminOnly, async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM siswa WHERE id = $1 RETURNING id', [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Siswa tidak ditemukan' });
    res.json({ message: 'Siswa berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== GURU ROUTES ====================

app.get('/api/guru', authMiddleware, async (req, res) => {
  try {
    const { search, page = 1, limit = 10 } = req.query;
    let query = 'SELECT * FROM guru WHERE 1=1';
    const params = [];
    let idx = 1;

    if (search) {
      query += ` AND (nama_lengkap ILIKE $${idx} OR nip ILIKE $${idx})`;
      params.push(`%${search}%`);
      idx++;
    }

    const countResult = await pool.query(query.replace('SELECT *', 'SELECT COUNT(*)'), params);
    const total = parseInt(countResult.rows[0].count);

    query += ` ORDER BY created_at DESC LIMIT $${idx} OFFSET $${idx + 1}`;
    params.push(parseInt(limit), (parseInt(page) - 1) * parseInt(limit));

    const result = await pool.query(query, params);
    res.json({ data: result.rows, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/guru/:id', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM guru WHERE id = $1', [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Guru tidak ditemukan' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/guru', authMiddleware, adminOnly, async (req, res) => {
  const { nip, nama_lengkap, gender, mata_pelajaran, nomor_hp, alamat } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO guru (nip, nama_lengkap, gender, mata_pelajaran, nomor_hp, alamat) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
      [nip, nama_lengkap, gender, mata_pelajaran, nomor_hp, alamat]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ error: 'NIP sudah terdaftar' });
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/guru/:id', authMiddleware, adminOnly, async (req, res) => {
  const { nip, nama_lengkap, gender, mata_pelajaran, nomor_hp, alamat } = req.body;
  try {
    const result = await pool.query(
      'UPDATE guru SET nip=$1, nama_lengkap=$2, gender=$3, mata_pelajaran=$4, nomor_hp=$5, alamat=$6 WHERE id=$7 RETURNING *',
      [nip, nama_lengkap, gender, mata_pelajaran, nomor_hp, alamat, req.params.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Guru tidak ditemukan' });
    res.json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ error: 'NIP sudah terdaftar' });
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/guru/:id', authMiddleware, adminOnly, async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM guru WHERE id = $1 RETURNING id', [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Guru tidak ditemukan' });
    res.json({ message: 'Guru berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== ADMIN ROUTES ====================

app.get('/api/admin', authMiddleware, adminOnly, async (req, res) => {
  try {
    const result = await pool.query('SELECT id, username, created_at FROM admin ORDER BY created_at DESC');
    res.json({ data: result.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin', authMiddleware, adminOnly, async (req, res) => {
  const { username, password } = req.body;
  try {
    const hashed = await bcrypt.hash(password, 10);
    const result = await pool.query(
      'INSERT INTO admin (username, password) VALUES ($1, $2) RETURNING id, username, created_at',
      [username, hashed]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ error: 'Username sudah terdaftar' });
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/:id', authMiddleware, adminOnly, async (req, res) => {
  const { username, password } = req.body;
  try {
    let query, params;
    if (password) {
      const hashed = await bcrypt.hash(password, 10);
      query = 'UPDATE admin SET username=$1, password=$2 WHERE id=$3 RETURNING id, username, created_at';
      params = [username, hashed, req.params.id];
    } else {
      query = 'UPDATE admin SET username=$1 WHERE id=$2 RETURNING id, username, created_at';
      params = [username, req.params.id];
    }
    const result = await pool.query(query, params);
    if (!result.rows.length) return res.status(404).json({ error: 'Admin tidak ditemukan' });
    res.json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ error: 'Username sudah terdaftar' });
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/:id', authMiddleware, adminOnly, async (req, res) => {
  try {
    if (req.user.id == req.params.id) return res.status(400).json({ error: 'Tidak bisa menghapus akun sendiri' });
    const result = await pool.query('DELETE FROM admin WHERE id = $1 RETURNING id', [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Admin tidak ditemukan' });
    res.json({ message: 'Admin berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== STATS ROUTE ====================

app.get('/api/stats', authMiddleware, adminOnly, async (req, res) => {
  try {
    const [siswaCount, guruCount, adminCount, kelasData] = await Promise.all([
      pool.query('SELECT COUNT(*) FROM siswa'),
      pool.query('SELECT COUNT(*) FROM guru'),
      pool.query('SELECT COUNT(*) FROM admin'),
      pool.query('SELECT kelas, COUNT(*) as total FROM siswa GROUP BY kelas ORDER BY kelas')
    ]);
    res.json({
      siswa: parseInt(siswaCount.rows[0].count),
      guru: parseInt(guruCount.rows[0].count),
      admin: parseInt(adminCount.rows[0].count),
      byKelas: kelasData.rows
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Profile endpoint for siswa/guru
app.get('/api/profile', authMiddleware, async (req, res) => {
  try {
    const { role, id } = req.user;
    let result;
    if (role === 'siswa') {
      result = await pool.query('SELECT * FROM siswa WHERE id = $1', [id]);
    } else if (role === 'guru') {
      result = await pool.query('SELECT * FROM guru WHERE id = $1', [id]);
    } else {
      return res.status(403).json({ error: 'Access denied' });
    }
    if (!result.rows.length) return res.status(404).json({ error: 'Data tidak ditemukan' });
    res.json({ ...result.rows[0], role });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Serve HTML pages
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public/auth.html')));
app.get('/dashboard', (req, res) => res.sendFile(path.join(__dirname, 'public/index.html')));
app.get('/profile', (req, res) => res.sendFile(path.join(__dirname, 'public/profile.html')));

// Start server
initDB().then(() => {
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
});