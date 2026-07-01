const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3456;

const DATA_DIR = path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const PROFILES_FILE = path.join(DATA_DIR, 'profiles.json');
const ADMIN_FILE = path.join(DATA_DIR, 'admin.json');

[DATA_DIR, UPLOAD_DIR].forEach(dir => { if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true }); });
if (!fs.existsSync(PROFILES_FILE)) fs.writeFileSync(PROFILES_FILE, '[]', 'utf8');

const DEFAULT_ADMIN = { password: 'admin888' };
if (!fs.existsSync(ADMIN_FILE)) fs.writeFileSync(ADMIN_FILE, JSON.stringify(DEFAULT_ADMIN, null, 2), 'utf8');

function readProfiles() {
  try { return JSON.parse(fs.readFileSync(PROFILES_FILE, 'utf8')); }
  catch { return []; }
}

function writeProfiles(data) {
  fs.writeFileSync(PROFILES_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function readAdmin() {
  try { return JSON.parse(fs.readFileSync(ADMIN_FILE, 'utf8')); }
  catch { return DEFAULT_ADMIN; }
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, Date.now() + '-' + crypto.randomBytes(6).toString('hex') + ext);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /\.(jpg|jpeg|png|gif|webp)$/i;
    if (allowed.test(path.extname(file.originalname))) cb(null, true);
    else cb(new Error('仅支持 JPG/PNG/GIF/WEBP 格式图片'));
  }
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOAD_DIR));

app.post('/api/profiles', upload.single('photo'), (req, res) => {
  try {
    const body = req.body;
    if (!body.name || !body.name.trim()) {
      return res.status(400).json({ error: '请填写姓名或昵称' });
    }
    const profile = {
      id: crypto.randomBytes(8).toString('hex'),
      name: body.name.trim(),
      gender: body.gender || '其他',
      year: body.year || '',
      height: body.height || '',
      weight: body.weight || '',
      job: body.job || '',
      income: body.income || '',
      education: body.education || '',
      area: body.area || '',
      marriage: body.marriage || '',
      smoke: body.smoke || '',
      car: body.car || '',
      house: body.house || '',
      hobby: body.hobby || '',
      intro: body.intro || '',
      requirement: body.requirement || '',
      wechat: body.wechat || '',
      phone: body.phone || '',
      photo: req.file ? req.file.filename : '',
      createdAt: new Date().toISOString()
    };
    const profiles = readProfiles();
    profiles.push(profile);
    writeProfiles(profiles);
    res.json({ success: true, id: profile.id, photo: profile.photo });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/profiles', (req, res) => {
  const profiles = readProfiles();
  const safe = profiles.map(p => ({
    id: p.id,
    name: p.name,
    gender: p.gender,
    year: p.year,
    height: p.height,
    weight: p.weight,
    job: p.job,
    income: p.income,
    education: p.education,
    area: p.area,
    marriage: p.marriage,
    smoke: p.smoke,
    car: p.car,
    house: p.house,
    hobby: p.hobby,
    intro: p.intro,
    requirement: p.requirement,
    photo: p.photo,
    createdAt: p.createdAt
  }));
  res.json(safe);
});

app.post('/api/admin/login', (req, res) => {
  const { password } = req.body;
  const admin = readAdmin();
  if (password === admin.password) {
    const token = crypto.randomBytes(32).toString('hex');
    req.app.locals.adminToken = token;
    res.json({ success: true, token });
  } else {
    res.status(401).json({ error: '密码错误' });
  }
});

app.get('/api/admin/profiles', (req, res) => {
  const token = req.headers['x-admin-token'];
  if (!token || token !== req.app.locals.adminToken) {
    return res.status(401).json({ error: '未授权，请先登录' });
  }
  res.json(readProfiles());
});

app.delete('/api/admin/profiles/:id', (req, res) => {
  const token = req.headers['x-admin-token'];
  if (!token || token !== req.app.locals.adminToken) {
    return res.status(401).json({ error: '未授权' });
  }
  let profiles = readProfiles();
  const profile = profiles.find(p => p.id === req.params.id);
  if (profile && profile.photo) {
    const photoPath = path.join(UPLOAD_DIR, profile.photo);
    if (fs.existsSync(photoPath)) fs.unlinkSync(photoPath);
  }
  profiles = profiles.filter(p => p.id !== req.params.id);
  writeProfiles(profiles);
  res.json({ success: true });
});

app.put('/api/admin/password', (req, res) => {
  const token = req.headers['x-admin-token'];
  if (!token || token !== req.app.locals.adminToken) {
    return res.status(401).json({ error: '未授权' });
  }
  const { newPassword } = req.body;
  if (!newPassword || newPassword.length < 4) {
    return res.status(400).json({ error: '密码至少4位' });
  }
  fs.writeFileSync(ADMIN_FILE, JSON.stringify({ password: newPassword }, null, 2), 'utf8');
  res.json({ success: true });
});

app.get('/api/admin/export/csv', (req, res) => {
  const token = req.headers['x-admin-token'];
  if (!token || token !== req.app.locals.adminToken) {
    return res.status(401).json({ error: '未授权' });
  }
  const profiles = readProfiles();
  const headers = ['姓名','性别','出生年份','身高','体重','职业','年收入','学历',
    '居住区域','婚姻状况','烟酒','车子','房子','兴趣爱好','自我介绍','择偶要求',
    '微信号','手机号','照片','提交时间'];
  const escape = s => { s = String(s||''); return s.includes(',') || s.includes('"') || s.includes('\n')
    ? '"' + s.replace(/"/g,'""') + '"' : s; };
  const rows = [headers.join(',')];
  profiles.forEach(p => {
    rows.push([
      p.name,p.gender,p.year,p.height,p.weight,p.job,p.income,p.education,
      p.area,p.marriage,p.smoke,p.car,p.house,p.hobby,p.intro,p.requirement,
      p.wechat,p.phone,p.photo,p.createdAt
    ].map(escape).join(','));
  });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename=profiles.csv');
  res.write('\uFEFF');
  res.end(rows.join('\n'));
});

app.get('/api/admin/stats', (req, res) => {
  const token = req.headers['x-admin-token'];
  if (!token || token !== req.app.locals.adminToken) {
    return res.status(401).json({ error: '未授权' });
  }
  const profiles = readProfiles();
  const total = profiles.length;
  const male = profiles.filter(p => p.gender === '男').length;
  const female = profiles.filter(p => p.gender === '女').length;
  const today = new Date().toISOString().slice(0,10);
  const todayCount = profiles.filter(p => p.createdAt.slice(0,10) === today).length;
  res.json({ total, male, female, todayCount });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use((err, req, res, next) => {
  console.error(err);
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: '图片不能超过10MB' });
  res.status(500).json({ error: err.message || '服务器内部错误' });
});

app.listen(PORT, () => {
  console.log(`相亲资料管理系统已启动: http://localhost:${PORT}`);
  console.log(`管理密码（默认）: admin888`);
});
