/*
  NasdaqistanIntel demo access layer.
  This static project has no backend. Accounts and sessions live only in the
  current browser's localStorage and must never be treated as real security.
*/

const NI_USERS_KEY = 'ni_users';
const NI_SESSION_KEY = 'ni_session';
const NI_ALLOWED_REDIRECTS = new Set(['index.html', 'news.html', 'login.html', 'register.html', 'privacy.html']);

function niGetUsers() {
  try {
    const users = JSON.parse(localStorage.getItem(NI_USERS_KEY));
    return Array.isArray(users) ? users : [];
  } catch (error) {
    return [];
  }
}

function niSaveUsers(users) {
  localStorage.setItem(NI_USERS_KEY, JSON.stringify(users));
}

function niObscure(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).split('').reverse().join('');
}

function niValidateCredentials(username, password) {
  const cleanName = String(username || '').trim();
  if (!cleanName || !password) return { ok: false, msg: 'Codename and passphrase are both required.' };
  if (cleanName.length < 2 || cleanName.length > 32) return { ok: false, msg: 'Use a codename between 2 and 32 characters.' };
  if (String(password).length < 4 || String(password).length > 128) return { ok: false, msg: 'Use a passphrase between 4 and 128 characters.' };
  return { ok: true, username: cleanName };
}

function niRegister(username, password) {
  const valid = niValidateCredentials(username, password);
  if (!valid.ok) return valid;
  const users = niGetUsers();
  if (users.some((user) => user.username.toLowerCase() === valid.username.toLowerCase())) {
    return { ok: false, msg: 'That codename is already on file.' };
  }
  users.push({ username: valid.username, pass: niObscure(password), created: new Date().toISOString() });
  niSaveUsers(users);
  niSetSession(valid.username);
  return { ok: true };
}

function niLogin(username, password) {
  const cleanName = String(username || '').trim();
  const user = niGetUsers().find((candidate) => candidate.username.toLowerCase() === cleanName.toLowerCase());
  if (!user || user.pass !== niObscure(String(password || ''))) {
    return { ok: false, msg: 'Codename or passphrase not recognized.' };
  }
  niSetSession(user.username);
  return { ok: true };
}

function niSetSession(username) {
  localStorage.setItem(NI_SESSION_KEY, username);
}

function niCurrentUser() {
  return localStorage.getItem(NI_SESSION_KEY);
}

function niLogout() {
  localStorage.removeItem(NI_SESSION_KEY);
}

function niSafeRedirect(candidate, fallback = 'index.html') {
  const value = String(candidate || '').split(/[?#]/)[0];
  return NI_ALLOWED_REDIRECTS.has(value) ? value : fallback;
}
