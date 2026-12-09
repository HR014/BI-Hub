const fs = require('fs');
const path = require('path');

const USERS_FILE = path.join(__dirname, 'data', 'hub_users.json');

const DEFAULT_USERS = {admin:{pass:'demo-local-only',email:'demo@example.invalid',role:'Demo administrator',pages:['home','leads','lead-register','rfq','sales','projects','services','design','accounts']}};
function readUsers() {
  try {
    if (!fs.existsSync(USERS_FILE)) {
      fs.writeFileSync(USERS_FILE, JSON.stringify(DEFAULT_USERS, null, 2), 'utf8');
      return { ...DEFAULT_USERS };
    }
    const raw = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
    return (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : { ...DEFAULT_USERS };
  } catch {
    return { ...DEFAULT_USERS };
  }
}

function writeUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
}

function getUsersMap() {
  return readUsers();
}

function authenticate(identifier, password) {
  const users = readUsers();
  const raw = String(identifier || '').trim().toLowerCase();
  const pass = String(password || '');
  if (!raw || !pass) return null;

  const key = Object.keys(users).find(k =>
    k.toLowerCase() === raw || (users[k].email && users[k].email.toLowerCase() === raw)
  );
  if (!key || users[key].pass !== pass) return null;
  return { username: key, user: users[key] };
}

function createUser(payload = {}) {
  const users = readUsers();
  const username = String(payload.username || '').trim().toLowerCase().replace(/\s+/g, '_');
  if (!username) return { error: 'Username is required.' };
  if (users[username]) return { error: `User '${username}' already exists.` };
  if (!payload.pass || String(payload.pass).length < 4) return { error: 'Password must be at least 4 characters.' };

  const pages = Array.isArray(payload.pages) && payload.pages.length > 0 ? payload.pages : ['home'];
  users[username] = {
    pass: String(payload.pass),
    email: String(payload.email || '').trim().toLowerCase(),
    leadOwner: String(payload.leadOwner || 'SALES').trim(),
    role: String(payload.role || 'Staff User').trim(),
    pages
  };
  writeUsers(users);
  return { username, user: users[username] };
}

function updateUser(username, payload = {}) {
  const users = readUsers();
  const key = Object.keys(users).find(k => k.toLowerCase() === String(username || '').trim().toLowerCase());
  if (!key) return { error: 'User not found.' };

  const cur = users[key];
  if (payload.pass !== undefined && String(payload.pass).trim() !== '') {
    if (String(payload.pass).length < 4) return { error: 'Password must be at least 4 characters.' };
    cur.pass = String(payload.pass);
  }
  if (payload.email !== undefined) cur.email = String(payload.email || '').trim().toLowerCase();
  if (payload.leadOwner !== undefined) cur.leadOwner = String(payload.leadOwner || '').trim();
  if (payload.role !== undefined) cur.role = String(payload.role || '').trim();
  if (Array.isArray(payload.pages) && payload.pages.length > 0) cur.pages = payload.pages;

  users[key] = cur;
  writeUsers(users);
  return { username: key, user: cur };
}

function deleteUser(username) {
  const users = readUsers();
  const key = Object.keys(users).find(k => k.toLowerCase() === String(username || '').trim().toLowerCase());
  if (!key) return { error: 'User not found.' };
  if (key === 'admin') return { error: 'Primary admin account cannot be deleted.' };
  delete users[key];
  writeUsers(users);
  return { deleted: key };
}

module.exports = {
  getUsersMap,
  authenticate,
  createUser,
  updateUser,
  deleteUser
};
