/* NasdaqistanIntel — shared clock, auth badge, and timezone-aware sessions */

const NI_MARKET_TIMEZONE = 'America/New_York';

function niLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function niMastClock(elId) {
  const el = document.getElementById(elId);
  if (!el) return;
  const tick = () => {
    const time = new Date().toLocaleTimeString([], {
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
    const label = el.querySelector('.clock-label');
    const value = el.querySelector('b');
    if (label && value) value.textContent = time;
    else el.textContent = `Local time: ${time}`;
  };
  tick();
  window.setInterval(tick, 1000);
}

function niRequireAuth() {
  const user = typeof niCurrentUser === 'function' ? niCurrentUser() : null;
  if (!user) {
    const page = location.pathname.split('/').pop() || 'index.html';
    location.replace('login.html?redirect=' + encodeURIComponent(page));
  }
  return user;
}

function niAuthBadge(elId) {
  const el = document.getElementById(elId);
  if (!el || typeof niCurrentUser !== 'function') return;
  el.replaceChildren();
  const user = niCurrentUser();
  if (!user) {
    const link = document.createElement('a');
    link.href = 'login.html';
    link.textContent = 'Log in';
    el.append('Guest · ', link);
    return;
  }

  const userLabel = document.createElement('b');
  userLabel.textContent = user;
  const separator = document.createElement('span');
  separator.className = 'auth-separator';
  separator.textContent = ' · ';
  const logout = document.createElement('a');
  logout.href = '#';
  logout.textContent = 'Log out';
  logout.addEventListener('click', (event) => {
    event.preventDefault();
    niLogout();
    location.replace('login.html');
  });
  el.append(userLabel, separator, logout);
}

/* Session definitions are New York wall-clock hours. Intl handles EST/EDT. */
const NI_ZONES = [
  { name: 'Asian', startET: 20, endET: 24, color: '#31556f', priority: 1 },
  { name: 'London', startET: 2, endET: 5, color: '#376b70', priority: 2 },
  { name: 'London Close', startET: 10, endET: 12, color: '#477677', priority: 3 },
  { name: 'NY AM', startET: 8.5, endET: 11, color: '#7fb94c', priority: 5 },
  { name: 'NY Lunch', startET: 12, endET: 13, color: '#4f5d6c', priority: 4 },
  { name: 'NY PM', startET: 13.5, endET: 16, color: '#679d43', priority: 5 }
];

function niZoneParts(date, timeZone) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hourCycle: 'h23'
  });
  const values = {};
  formatter.formatToParts(date).forEach((part) => {
    if (part.type !== 'literal') values[part.type] = Number(part.value);
  });
  return values;
}

function niNewYorkNow(date = new Date()) {
  const parts = niZoneParts(date, NI_MARKET_TIMEZONE);
  return {
    ...parts,
    hourDecimal: parts.hour + parts.minute / 60 + parts.second / 3600
  };
}

function niTimeZoneOffset(date, timeZone) {
  const p = niZoneParts(date, timeZone);
  const zonedAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return zonedAsUtc - date.getTime();
}

function niDateFromZoneParts(year, month, day, hour, minute, timeZone) {
  const normalized = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));
  const targetUtc = Date.UTC(
    normalized.getUTCFullYear(), normalized.getUTCMonth(), normalized.getUTCDate(),
    normalized.getUTCHours(), normalized.getUTCMinutes(), 0
  );
  let guess = new Date(targetUtc);
  let offset = niTimeZoneOffset(guess, timeZone);
  guess = new Date(targetUtc - offset);
  const refinedOffset = niTimeZoneOffset(guess, timeZone);
  if (refinedOffset !== offset) guess = new Date(targetUtc - refinedOffset);
  return guess;
}

function niEtHourToLocalLabel(etHour, date = new Date()) {
  const et = niNewYorkNow(date);
  const hour = Math.floor(etHour);
  const minute = Math.round((etHour - hour) * 60);
  const converted = niDateFromZoneParts(et.year, et.month, et.day, hour, minute, NI_MARKET_TIMEZONE);
  return converted.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function niCurrentZone(hourET) {
  return NI_ZONES
    .filter((zone) => hourET >= zone.startET && hourET < zone.endET)
    .sort((a, b) => b.priority - a.priority)[0] || null;
}

function niFormatDuration(hours) {
  const totalMinutes = Math.max(0, Math.round(hours * 60));
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

function niGetSessionSnapshot(date = new Date()) {
  const et = niNewYorkNow(date);
  const nowHour = et.hourDecimal;
  const active = niCurrentZone(nowHour);
  if (active) {
    return {
      active,
      label: active.name,
      detail: `${active.name} closes in ${niFormatDuration(active.endET - nowHour)}`,
      hourET: nowHour
    };
  }

  let next = null;
  let distance = Infinity;
  NI_ZONES.forEach((zone) => {
    const delta = (zone.startET - nowHour + 24) % 24;
    if (delta < distance) {
      distance = delta;
      next = zone;
    }
  });
  return {
    active: null,
    label: 'Off-session',
    detail: `${next.name} opens in ${niFormatDuration(distance)}`,
    hourET: nowHour,
    next
  };
}

function niBuildSessionStrip(trackId, hoursId, badgeId) {
  const track = document.getElementById(trackId);
  const hours = document.getElementById(hoursId);
  const badge = document.getElementById(badgeId);
  if (!track) return;
  track.replaceChildren();
  if (hours) hours.replaceChildren();

  NI_ZONES.forEach((zone) => {
    const block = document.createElement('div');
    block.className = 'session-block';
    block.style.left = `${zone.startET / 24 * 100}%`;
    block.style.width = `${(zone.endET - zone.startET) / 24 * 100}%`;
    block.style.background = zone.color;
    block.textContent = zone.name;
    block.dataset.name = zone.name;
    block.dataset.short = ({ 'Asian': 'AS', 'London': 'LDN', 'London Close': 'LC', 'NY AM': 'AM', 'NY Lunch': 'L', 'NY PM': 'PM' })[zone.name] || zone.name;
    track.appendChild(block);
  });

  const nowMarker = document.createElement('div');
  nowMarker.className = 'session-now';
  nowMarker.id = 'niNowMarker';
  nowMarker.setAttribute('aria-hidden', 'true');
  track.appendChild(nowMarker);

  if (hours) {
    for (let hour = 0; hour <= 24; hour += 3) {
      const tick = document.createElement('span');
      tick.textContent = niEtHourToLocalLabel(hour);
      hours.appendChild(tick);
    }
  }

  const tick = () => {
    const snapshot = niGetSessionSnapshot();
    nowMarker.style.left = `${snapshot.hourET / 24 * 100}%`;
    track.querySelectorAll('.session-block').forEach((block) => {
      block.classList.toggle('active', Boolean(snapshot.active && block.dataset.name === snapshot.active.name));
    });
    if (badge) {
      const stateText = snapshot.active ? `Active: ${snapshot.active.name}` : 'Outside primary windows';
      const detailText = `${snapshot.detail} · Timeline labels are local time`;
      const stateKey = `${stateText}|${detailText}`;
      if (badge.dataset.stateKey !== stateKey) {
        badge.dataset.stateKey = stateKey;
        badge.replaceChildren();
        const state = document.createElement('span');
        state.className = `status-badge ${snapshot.active ? 'good' : 'warn'}`;
        state.textContent = stateText;
        const detail = document.createElement('span');
        detail.textContent = detailText;
        badge.append(state, detail);
      }
    }
  };
  tick();
  window.setInterval(tick, 1000);
}
