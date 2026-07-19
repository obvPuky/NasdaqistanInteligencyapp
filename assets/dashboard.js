/* NasdaqistanIntel — dashboard features (localStorage only, no live market data) */

function niUserId() {
  return typeof niCurrentUser === 'function' && niCurrentUser() ? niCurrentUser() : 'guest';
}

function niReadJson(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value ?? fallback;
  } catch (error) {
    return fallback;
  }
}

function niWriteJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function niMoney(value) {
  const amount = Number.isFinite(Number(value)) ? Number(value) : 0;
  const sign = amount < 0 ? '-' : '';
  return `${sign}$${Math.abs(amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function niNumber(value, digits = 2) {
  return Number(value).toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function niStatCard(label, value, tone = '') {
  const card = document.createElement('div');
  card.className = `out-card${tone ? ` ${tone}` : ''}`;
  const labelEl = document.createElement('span');
  labelEl.className = 'lbl';
  labelEl.textContent = label;
  const valueEl = document.createElement('strong');
  valueEl.className = 'val';
  valueEl.textContent = value;
  card.append(labelEl, valueEl);
  return card;
}

function niNotifyDataChange() {
  window.dispatchEvent(new CustomEvent('ni:datachange'));
}

/* ---------- Daily overview ---------- */
function niGetRiskSettings() {
  const stored = niReadJson(`ni_riskguard_settings_${niUserId()}`, {});
  const storedMaxLoss = Number(stored.maxLoss);
  const storedMaxTrades = Number(stored.maxTrades);
  return {
    maxLoss: Number.isFinite(storedMaxLoss) && storedMaxLoss >= 0 ? storedMaxLoss : 300,
    maxTrades: Number.isFinite(storedMaxTrades) && storedMaxTrades >= 1 ? Math.round(storedMaxTrades) : 5
  };
}

function niRiskDayKey() {
  return `ni_riskguard_${niUserId()}_${niLocalDateKey()}`;
}

function niGetRiskDay() {
  const day = niReadJson(niRiskDayKey(), { entries: [] });
  const entries = Array.isArray(day.entries) ? day.entries.map(Number).filter(Number.isFinite) : [];
  return { entries };
}

function niGetRiskSummary() {
  const settings = niGetRiskSettings();
  const day = niGetRiskDay();
  const net = day.entries.reduce((total, entry) => total + entry, 0);
  const count = day.entries.length;
  const overLoss = net <= -Math.abs(settings.maxLoss);
  const overTrades = count >= settings.maxTrades;
  return {
    settings,
    day,
    net,
    count,
    overLoss,
    overTrades,
    stopped: overLoss || overTrades,
    buffer: Math.max(0, settings.maxLoss + net)
  };
}

const NI_CHECKLIST_ITEMS = [
  'Marked the 14:00–15:00 Prague CRT range and key level',
  'Checked overnight range and gap versus the prior close',
  'Set the higher-timeframe bias and invalidation',
  'Confirmed today’s exact high-impact news schedule',
  'Marked prior-day/week liquidity and primary draw',
  'Set the max daily loss and max trade count',
  'Reviewed the last journal entry for repeated mistakes'
];

function niChecklistKey() {
  return `ni_checklist_${niUserId()}_${niLocalDateKey()}`;
}

function niGetChecklistState() {
  const stored = niReadJson(niChecklistKey(), []);
  return Array.isArray(stored) ? stored : [];
}

function niRenderOverview() {
  const session = niGetSessionSnapshot();
  const risk = niGetRiskSummary();
  const checklistDone = niGetChecklistState().filter(Boolean).length;
  const sessionEl = document.getElementById('heroSession');
  const countdownEl = document.getElementById('heroCountdown');
  const statusEl = document.getElementById('overviewStatus');

  if (sessionEl && sessionEl.textContent !== session.label) sessionEl.textContent = session.label;
  if (countdownEl && countdownEl.textContent !== session.detail) countdownEl.textContent = session.detail;
  if (statusEl) {
    statusEl.className = `status-badge ${risk.stopped ? 'stop' : 'good'}`;
    statusEl.textContent = risk.stopped ? 'Stop for today' : 'Risk enabled';
  }

  const trades = document.getElementById('overviewTrades');
  const net = document.getElementById('overviewNet');
  const buffer = document.getElementById('overviewBuffer');
  const checklist = document.getElementById('overviewChecklist');
  if (trades) trades.textContent = String(risk.count);
  if (net) {
    net.textContent = niMoney(risk.net);
    net.className = `value ${risk.net < 0 ? 'result-negative' : risk.net > 0 ? 'result-positive' : ''}`;
  }
  if (buffer) buffer.textContent = niMoney(risk.buffer);
  if (checklist) checklist.textContent = `${checklistDone} / ${NI_CHECKLIST_ITEMS.length}`;
}

function niInitOverview() {
  if (!document.getElementById('heroSession')) return;
  niRenderOverview();
  window.addEventListener('ni:datachange', niRenderOverview);
  window.setInterval(niRenderOverview, 30000);
}

/* ---------- Daily plan ---------- */
const NI_PLAN_FIELDS = [
  'planBias', 'planInstrument', 'planLastPrice', 'planPdh', 'planPdl',
  'planKeyLevel', 'planOnh', 'planOnl', 'planInvalidation', 'planTarget', 'planNotes'
];

function niPlanPrefix() {
  return `ni_plan_${encodeURIComponent(niUserId())}_`;
}

function niPlanKey(dateKey = niLocalDateKey()) {
  return niPlanPrefix() + dateKey;
}

function niCollectPlan() {
  const plan = { savedAt: new Date().toISOString() };
  NI_PLAN_FIELDS.forEach((id) => {
    const field = document.getElementById(id);
    if (field) plan[id] = field.value;
  });
  return plan;
}

function niApplyPlan(plan) {
  NI_PLAN_FIELDS.forEach((id) => {
    const field = document.getElementById(id);
    if (field) field.value = plan && typeof plan[id] === 'string' ? plan[id] : '';
  });
  const bias = document.getElementById('planBias');
  const instrument = document.getElementById('planInstrument');
  if (bias && !bias.value) bias.value = 'Neutral';
  if (instrument && !instrument.value) instrument.value = 'NQ';
}

function niPlanLevelRow(label, rawValue, referencePrice) {
  if (String(rawValue ?? '').trim() === '') return null;
  const value = Number(rawValue);
  if (!Number.isFinite(value)) return null;
  const item = document.createElement('li');
  item.className = 'level-row';
  const left = document.createElement('span');
  left.textContent = label;
  const right = document.createElement('span');
  const price = document.createElement('strong');
  price.textContent = niNumber(value, 2);
  right.appendChild(price);
  if (Number.isFinite(referencePrice)) {
    const distance = value - referencePrice;
    const detail = document.createElement('small');
    detail.textContent = ` · ${distance >= 0 ? '+' : ''}${niNumber(distance, 2)} pts`;
    right.appendChild(detail);
  }
  item.append(left, right);
  return item;
}

function niRenderPlan() {
  const plan = niCollectPlan();
  const biasEl = document.getElementById('planBiasDisplay');
  const dateEl = document.getElementById('planDate');
  const list = document.getElementById('planLevelList');
  const thesis = document.getElementById('planThesis');
  if (!biasEl || !list) return;

  biasEl.textContent = `${plan.planBias || 'Neutral'} bias · ${plan.planInstrument || 'NQ'}`;
  if (dateEl) {
    dateEl.textContent = new Date().toLocaleDateString([], {
      weekday: 'long', month: 'long', day: 'numeric'
    });
  }

  list.replaceChildren();
  const referencePrice = String(plan.planLastPrice || '').trim() === '' ? NaN : Number(plan.planLastPrice);
  const levels = [
    ['Prior-day high', plan.planPdh],
    ['Prior-day low', plan.planPdl],
    ['Overnight high', plan.planOnh],
    ['Overnight low', plan.planOnl],
    ['CRT key level', plan.planKeyLevel],
    ['Invalidation', plan.planInvalidation]
  ];
  levels.forEach(([label, value]) => {
    const row = niPlanLevelRow(label, value, Number.isFinite(referencePrice) ? referencePrice : NaN);
    if (row) list.appendChild(row);
  });
  if (!list.children.length) {
    const empty = document.createElement('li');
    empty.className = 'level-row';
    empty.textContent = 'Add key levels to build the map.';
    list.appendChild(empty);
  }

  const parts = [];
  if (plan.planTarget) parts.push(`Primary draw: ${plan.planTarget}`);
  if (plan.planNotes) parts.push(plan.planNotes);
  thesis.textContent = parts.length ? parts.join(' — ') : 'Your thesis and no-trade condition will appear here.';
}

function niFindPreviousPlan() {
  const prefix = niPlanPrefix();
  const today = niLocalDateKey();
  const keys = [];
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (key && key.startsWith(prefix)) {
      const dateKey = key.slice(prefix.length);
      if (dateKey < today) keys.push({ key, dateKey });
    }
  }
  keys.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  return keys.length ? niReadJson(keys[0].key, null) : null;
}

function niInitDailyPlan() {
  const form = document.getElementById('planForm');
  if (!form) return;
  niApplyPlan(niReadJson(niPlanKey(), null));
  niRenderPlan();

  NI_PLAN_FIELDS.forEach((id) => {
    const field = document.getElementById(id);
    field?.addEventListener('input', niRenderPlan);
    field?.addEventListener('change', niRenderPlan);
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    niWriteJson(niPlanKey(), niCollectPlan());
    const status = document.getElementById('planSavedState');
    if (status) status.textContent = `Saved locally at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`;
  });

  document.getElementById('btnCopyPlan')?.addEventListener('click', () => {
    const previous = niFindPreviousPlan();
    const status = document.getElementById('planSavedState');
    if (!previous) {
      if (status) status.textContent = 'No earlier saved plan was found.';
      return;
    }
    niApplyPlan(previous);
    niRenderPlan();
    if (status) status.textContent = 'Previous plan copied. Review it before saving today.';
  });

  document.getElementById('btnClearPlan')?.addEventListener('click', () => {
    niApplyPlan(null);
    niRenderPlan();
    localStorage.removeItem(niPlanKey());
    const status = document.getElementById('planSavedState');
    if (status) status.textContent = 'Today’s plan cleared.';
  });
}

/* ---------- Candlestick / structure chart ---------- */
function niGenerateSampleCandles() {
  let price = 18500;
  const output = [];
  const start = new Date();
  start.setMinutes(0, 0, 0);
  for (let index = 0; index < 60; index += 1) {
    const drift = (Math.random() - 0.48) * 22;
    const open = price;
    const close = index % 9 === 0 ? open + (Math.random() > 0.5 ? 38 : -38) : open + drift;
    const high = Math.max(open, close) + Math.random() * 8;
    const low = Math.min(open, close) - Math.random() * 8;
    output.push({ t: new Date(start.getTime() + index * 5 * 60000), o: open, h: high, l: low, c: close });
    price = close;
  }
  return output;
}

function niParseCandles(text) {
  if (!String(text || '').trim()) return [];
  return String(text).trim().split(/\r?\n/).map((line) => line.trim()).filter(Boolean).reduce((output, line) => {
    const [time, open, high, low, close] = line.split(',').map((value) => value.trim());
    const candle = { t: time, o: Number(open), h: Number(high), l: Number(low), c: Number(close) };
    if ([candle.o, candle.h, candle.l, candle.c].every(Number.isFinite) && candle.h >= Math.max(candle.o, candle.c, candle.l) && candle.l <= Math.min(candle.o, candle.c, candle.h)) {
      output.push(candle);
    }
    return output;
  }, []);
}

function niDetectFvg(candles) {
  const gaps = [];
  for (let index = 1; index < candles.length - 1; index += 1) {
    const left = candles[index - 1];
    const right = candles[index + 1];
    if (left.h < right.l) gaps.push({ index, type: 'bull', top: right.l, bottom: left.h });
    else if (left.l > right.h) gaps.push({ index, type: 'bear', top: left.l, bottom: right.h });
  }
  return gaps;
}

function niDetectOrderBlocks(candles) {
  const blocks = [];
  const bodies = candles.map((candle) => Math.abs(candle.c - candle.o));
  const average = bodies.reduce((total, body) => total + body, 0) / Math.max(bodies.length, 1);
  for (let index = 1; index < candles.length; index += 1) {
    const current = candles[index];
    const previous = candles[index - 1];
    if (Math.abs(current.c - current.o) <= average * 1.6) continue;
    if (current.c > current.o && previous.c < previous.o) blocks.push({ index: index - 1, type: 'bull' });
    else if (current.c < current.o && previous.c > previous.o) blocks.push({ index: index - 1, type: 'bear' });
  }
  return blocks;
}

let niCandles = [];

function niDrawChart(candles) {
  const canvas = document.getElementById('chartCanvas');
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, rect.width || canvas.parentElement?.clientWidth || 900);
  const height = Math.max(280, rect.height || 390);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#090f16';
  ctx.fillRect(0, 0, width, height);

  const stats = document.getElementById('chartStats');
  if (!candles.length) {
    ctx.fillStyle = '#8f9caf';
    ctx.font = '12px ui-monospace, Consolas, monospace';
    ctx.fillText('No data plotted — load the sample or paste OHLC candles.', 20, height / 2);
    if (stats) stats.textContent = 'No valid candles plotted yet.';
    canvas.setAttribute('aria-label', 'Empty candlestick chart. No valid candles plotted.');
    return;
  }

  const padding = { left: width < 560 ? 48 : 62, right: 18, top: 18, bottom: 22 };
  let high = -Infinity;
  let low = Infinity;
  candles.forEach((candle) => {
    if (candle.h > high) high = candle.h;
    if (candle.l < low) low = candle.l;
  });
  const range = high - low || 1;
  const candleWidth = (width - padding.left - padding.right) / candles.length;
  const y = (value) => padding.top + (1 - (value - low) / range) * (height - padding.top - padding.bottom);

  ctx.strokeStyle = 'rgba(149,169,194,0.12)';
  ctx.fillStyle = '#718094';
  ctx.font = '10px ui-monospace, Consolas, monospace';
  ctx.lineWidth = 1;
  for (let grid = 0; grid <= 4; grid += 1) {
    const value = low + range * grid / 4;
    const yy = y(value);
    ctx.beginPath();
    ctx.moveTo(padding.left, yy);
    ctx.lineTo(width - padding.right, yy);
    ctx.stroke();
    ctx.fillText(value.toFixed(2), 3, yy + 3);
  }

  const gaps = niDetectFvg(candles);
  const blocks = niDetectOrderBlocks(candles);
  if (document.getElementById('toggleFvg')?.checked ?? true) {
    gaps.forEach((gap) => {
      const x0 = padding.left + (gap.index - 1) * candleWidth;
      const top = y(gap.top);
      const bottom = y(gap.bottom);
      ctx.fillStyle = gap.type === 'bull' ? 'rgba(78,229,162,0.12)' : 'rgba(255,107,118,0.12)';
      ctx.fillRect(x0, top, width - padding.right - x0, bottom - top);
      ctx.strokeStyle = gap.type === 'bull' ? 'rgba(78,229,162,0.62)' : 'rgba(255,107,118,0.62)';
      ctx.strokeRect(x0, top, width - padding.right - x0, bottom - top);
    });
  }

  if (document.getElementById('toggleOb')?.checked ?? true) {
    blocks.forEach((block) => {
      const candle = candles[block.index];
      const x0 = padding.left + block.index * candleWidth;
      ctx.fillStyle = block.type === 'bull' ? 'rgba(93,226,255,0.07)' : 'rgba(255,200,90,0.07)';
      ctx.fillRect(x0, y(candle.h), width - padding.right - x0, y(candle.l) - y(candle.h));
    });
  }

  candles.forEach((candle, index) => {
    const x = padding.left + index * candleWidth + candleWidth / 2;
    const bullish = candle.c >= candle.o;
    ctx.strokeStyle = bullish ? '#4ee5a2' : '#ff6b76';
    ctx.fillStyle = bullish ? '#4ee5a2' : '#ff6b76';
    ctx.beginPath();
    ctx.moveTo(x, y(candle.h));
    ctx.lineTo(x, y(candle.l));
    ctx.stroke();
    const bodyWidth = Math.max(Math.min(candleWidth * 0.54, 8), 1.2);
    const openY = y(candle.o);
    const closeY = y(candle.c);
    ctx.fillRect(x - bodyWidth / 2, Math.min(openY, closeY), bodyWidth, Math.max(Math.abs(closeY - openY), 1));
  });

  if (stats) {
    stats.replaceChildren();
    [['Candles', candles.length], ['Fair value gaps', gaps.length], ['Order blocks', blocks.length]].forEach(([label, value]) => {
      const item = document.createElement('span');
      const strong = document.createElement('b');
      strong.textContent = String(value);
      item.append(`${label}: `, strong);
      stats.appendChild(item);
    });
  }
  canvas.setAttribute('aria-label', `Candlestick chart with ${candles.length} candles, ${gaps.length} fair value gaps, and ${blocks.length} order-block candidates.`);
}

function niInitChart() {
  const canvas = document.getElementById('chartCanvas');
  if (!canvas) return;
  document.getElementById('btnSample')?.addEventListener('click', () => {
    niCandles = niGenerateSampleCandles();
    const input = document.getElementById('candleInput');
    input.value = niCandles.map((candle) => {
      const date = candle.t.toISOString().slice(0, 16).replace('T', ' ');
      return `${date},${candle.o.toFixed(2)},${candle.h.toFixed(2)},${candle.l.toFixed(2)},${candle.c.toFixed(2)}`;
    }).join('\n');
    niDrawChart(niCandles);
  });
  document.getElementById('btnPlot')?.addEventListener('click', () => {
    niCandles = niParseCandles(document.getElementById('candleInput').value);
    niDrawChart(niCandles);
  });
  document.getElementById('btnClearChart')?.addEventListener('click', () => {
    niCandles = [];
    document.getElementById('candleInput').value = '';
    niDrawChart(niCandles);
  });
  document.getElementById('toggleFvg')?.addEventListener('change', () => niDrawChart(niCandles));
  document.getElementById('toggleOb')?.addEventListener('change', () => niDrawChart(niCandles));
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(() => niDrawChart(niCandles));
    observer.observe(canvas.parentElement);
  } else {
    window.addEventListener('resize', () => niDrawChart(niCandles));
  }
  niDrawChart([]);
}

/* ---------- Risk / position planner ---------- */
function niPointValue() {
  const instrument = document.getElementById('instrument');
  const customWrap = document.getElementById('customPtWrap');
  if (!instrument) return 0;
  const custom = instrument.value === 'custom';
  if (customWrap) customWrap.hidden = !custom;
  return custom ? Math.max(0, Number(document.getElementById('customPt')?.value) || 0) : Number(instrument.value);
}

function niCalculatePosition() {
  const output = document.getElementById('calcOut');
  if (!output) return;
  const pointValue = niPointValue();
  const account = Math.max(0, Number(document.getElementById('accountSize').value) || 0);
  const rawRiskPercent = Number(document.getElementById('riskPct').value) || 0;
  const riskPercent = Math.min(100, Math.max(0, rawRiskPercent));
  const entry = Number(document.getElementById('entryPx').value) || 0;
  const stop = Number(document.getElementById('stopPx').value) || 0;
  const target = Number(document.getElementById('targetPx').value) || 0;
  const direction = document.getElementById('tradeDirection').value;
  const fees = Math.max(0, Number(document.getElementById('feesPerUnit').value) || 0);
  const slippage = Math.max(0, Number(document.getElementById('slippagePts').value) || 0);
  const riskSummary = niGetRiskSummary();
  const accountBudget = account * riskPercent / 100;
  const capEnabled = document.getElementById('capByDailyBuffer').checked;
  const riskBudget = capEnabled ? (riskSummary.stopped ? 0 : Math.min(accountBudget, riskSummary.buffer)) : accountBudget;
  const stopDistance = Math.abs(entry - stop);
  const rewardDistance = Math.abs(target - entry);
  const riskPerUnit = (stopDistance + slippage) * pointValue + fees;
  const rewardPerUnit = Math.max(0, rewardDistance - slippage) * pointValue - fees;
  const directionValid = direction === 'Long' ? stop < entry && target > entry : stop > entry && target < entry;
  const size = directionValid && riskPerUnit > 0 ? Math.max(0, Math.floor(riskBudget / riskPerUnit)) : 0;
  const actualRisk = size * riskPerUnit;
  const potentialReward = Math.max(0, size * rewardPerUnit);
  const rr = directionValid && riskPerUnit > 0 ? Math.max(0, rewardPerUnit / riskPerUnit) : 0;

  output.replaceChildren(
    niStatCard('Position size', String(size), size > 0 ? 'good' : 'warn'),
    niStatCard('Actual risk', niMoney(actualRisk)),
    niStatCard('Potential reward', niMoney(potentialReward), 'good'),
    niStatCard('Net reward : risk', `${rr.toFixed(2)}R`, rr >= 1.5 ? 'good' : 'warn')
  );

  const message = document.getElementById('calcMessage');
  const notes = [];
  if (rawRiskPercent > 100) notes.push('Risk percentage was capped at 100% of account size.');
  if (!directionValid) notes.push(`${direction} setup is inconsistent: check that the stop and target are on the correct sides of entry.`);
  if (riskSummary.stopped && capEnabled) notes.push('Daily risk guard is active, so the allowed position size is zero.');
  else if (capEnabled && riskBudget < accountBudget) notes.push(`Risk was capped at the remaining daily-loss buffer of ${niMoney(riskSummary.buffer)}.`);
  if (size === 0 && riskPerUnit > 0 && riskBudget > 0) notes.push('The current risk budget is smaller than the estimated risk of one unit.');
  notes.push(`Estimated risk per unit: ${niMoney(riskPerUnit)}, including ${niNumber(slippage, 2)} points of slippage and ${niMoney(fees)} in round-trip fees.`);
  message.textContent = notes.join(' ');
  message.className = `form-note${!directionValid ? ' result-negative' : ''}`;
}

function niInitCalc() {
  if (!document.getElementById('instrument')) return;
  [
    'instrument', 'customPt', 'tradeDirection', 'accountSize', 'riskPct',
    'entryPx', 'stopPx', 'targetPx', 'feesPerUnit', 'slippagePts', 'capByDailyBuffer'
  ].forEach((id) => {
    const field = document.getElementById(id);
    field?.addEventListener('input', niCalculatePosition);
    field?.addEventListener('change', niCalculatePosition);
  });
  window.addEventListener('ni:datachange', niCalculatePosition);
  niCalculatePosition();
}

/* ---------- Trade journal ---------- */
function niJournalKey() {
  return `ni_trades_${niUserId()}`;
}

let niTrades = [];

function niLoadTrades() {
  const stored = niReadJson(niJournalKey(), []);
  niTrades = Array.isArray(stored) ? stored.filter((trade) => trade && typeof trade === 'object') : [];
}

function niSaveTrades() {
  niWriteJson(niJournalKey(), niTrades);
}

function niFilteredTrades() {
  const result = document.getElementById('jFilterResult')?.value || 'all';
  const setup = document.getElementById('jFilterSetup')?.value || 'all';
  const search = (document.getElementById('jFilterSearch')?.value || '').trim().toLowerCase();
  return niTrades.filter((trade) => {
    if (result !== 'all' && trade.result !== result) return false;
    if (setup !== 'all' && trade.setup !== setup) return false;
    if (search && !String(trade.notes || '').toLowerCase().includes(search)) return false;
    return true;
  });
}

function niJournalStats(trades) {
  const resolved = trades.filter((trade) => trade.result === 'Win' || trade.result === 'Loss');
  const wins = resolved.filter((trade) => trade.result === 'Win').length;
  const rValues = trades.map((trade) => Number(trade.r) || 0);
  const positiveR = rValues.filter((value) => value > 0).reduce((sum, value) => sum + value, 0);
  const negativeR = Math.abs(rValues.filter((value) => value < 0).reduce((sum, value) => sum + value, 0));
  const adherenceKnown = trades.filter((trade) => trade.followed === 'yes' || trade.followed === 'no');
  const adherence = adherenceKnown.length ? adherenceKnown.filter((trade) => trade.followed === 'yes').length / adherenceKnown.length * 100 : null;
  let streak = '—';
  if (trades.length) {
    const first = trades[0].result;
    let count = 0;
    for (const trade of trades) {
      if (trade.result !== first) break;
      count += 1;
    }
    streak = `${count}${first === 'Win' ? 'W' : first === 'Loss' ? 'L' : 'BE'}`;
  }
  return {
    total: trades.length,
    winRate: resolved.length ? wins / resolved.length * 100 : null,
    expectancy: trades.length ? rValues.reduce((sum, value) => sum + value, 0) / trades.length : null,
    profitFactor: negativeR > 0 ? positiveR / negativeR : positiveR > 0 ? Infinity : null,
    adherence,
    streak
  };
}

function niRenderJournalStats(trades) {
  const wrap = document.getElementById('jStats');
  if (!wrap) return;
  const stats = niJournalStats(trades);
  wrap.replaceChildren(
    niStatCard('Trades shown', String(stats.total)),
    niStatCard('Win rate', stats.winRate === null ? '—' : `${stats.winRate.toFixed(0)}%`, stats.winRate !== null && stats.winRate >= 50 ? 'good' : ''),
    niStatCard('Expectancy', stats.expectancy === null ? '—' : `${stats.expectancy.toFixed(2)}R`, stats.expectancy !== null && stats.expectancy > 0 ? 'good' : stats.expectancy < 0 ? 'warn' : ''),
    niStatCard('Profit factor', stats.profitFactor === null ? '—' : stats.profitFactor === Infinity ? '∞' : stats.profitFactor.toFixed(2)),
    niStatCard('Plan adherence', stats.adherence === null ? '—' : `${stats.adherence.toFixed(0)}%`, stats.adherence !== null && stats.adherence >= 80 ? 'good' : ''),
    niStatCard('Current streak', stats.streak)
  );
}

function niRenderTrades() {
  const body = document.getElementById('jBody');
  if (!body) return;
  const trades = niFilteredTrades();
  body.replaceChildren();
  if (!trades.length) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 8;
    cell.className = 'empty-state';
    cell.textContent = niTrades.length ? 'No trades match these filters.' : 'No trades logged yet. Add the first review above.';
    row.appendChild(cell);
    body.appendChild(row);
  } else {
    trades.forEach((trade) => {
      const originalIndex = niTrades.indexOf(trade);
      const row = document.createElement('tr');
      const values = [trade.date || '', trade.setup || '', trade.dir || '', trade.result || '', `${Number(trade.r) || 0}R`, trade.followed === 'yes' ? 'Yes' : trade.followed === 'no' ? 'No' : '—', trade.notes || ''];
      values.forEach((value, index) => {
        const cell = document.createElement('td');
        cell.textContent = value;
        if (index === 3) cell.className = trade.result === 'Win' ? 'result-positive' : trade.result === 'Loss' ? 'result-negative' : '';
        row.appendChild(cell);
      });
      const action = document.createElement('td');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'icon-btn ghost';
      remove.textContent = '×';
      remove.setAttribute('aria-label', `Remove ${trade.date || ''} ${trade.setup || ''} trade`);
      remove.addEventListener('click', () => {
        niTrades.splice(originalIndex, 1);
        niSaveTrades();
        niRenderTrades();
      });
      action.appendChild(remove);
      row.appendChild(action);
      body.appendChild(row);
    });
  }
  niRenderJournalStats(trades);
}

function niCsvCell(value) {
  const text = String(value ?? '');
  return `"${text.replaceAll('"', '""')}"`;
}

function niExportTrades() {
  const rows = [['Date', 'Setup', 'Direction', 'Result', 'R', 'Followed plan', 'Notes']];
  niTrades.forEach((trade) => rows.push([trade.date, trade.setup, trade.dir, trade.result, trade.r, trade.followed, trade.notes]));
  const csv = rows.map((row) => row.map(niCsvCell).join(',')).join('\r\n');
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `nasdaqistanintel-journal-${niLocalDateKey()}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function niInitJournal() {
  const form = document.getElementById('journalForm');
  if (!form) return;
  const date = document.getElementById('jDate');
  if (date && !date.value) date.value = niLocalDateKey();
  const scope = document.getElementById('journalScope');
  if (scope) scope.textContent = `Journal owner: ${niUserId()}. Entries stay in this browser until you export or clear site data.`;
  niLoadTrades();
  niRenderTrades();

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const result = document.getElementById('jResult').value;
    const rawR = Math.abs(Number(document.getElementById('jR').value) || 0);
    const r = result === 'Win' ? rawR : result === 'Loss' ? -rawR : 0;
    niTrades.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date: document.getElementById('jDate').value || niLocalDateKey(),
      setup: document.getElementById('jSetup').value,
      dir: document.getElementById('jDir').value,
      result,
      r,
      followed: document.getElementById('jFollowed').value,
      notes: document.getElementById('jNotes').value.trim()
    });
    niSaveTrades();
    document.getElementById('jR').value = '';
    document.getElementById('jNotes').value = '';
    niRenderTrades();
  });

  ['jFilterResult', 'jFilterSetup', 'jFilterSearch'].forEach((id) => {
    document.getElementById(id)?.addEventListener(id === 'jFilterSearch' ? 'input' : 'change', niRenderTrades);
  });
  document.getElementById('btnResetFilters')?.addEventListener('click', () => {
    document.getElementById('jFilterResult').value = 'all';
    document.getElementById('jFilterSetup').value = 'all';
    document.getElementById('jFilterSearch').value = '';
    niRenderTrades();
  });
  document.getElementById('btnExportTrades')?.addEventListener('click', niExportTrades);
}

/* ---------- Daily risk guard ---------- */
function niSaveRiskSettings(settings) {
  niWriteJson(`ni_riskguard_settings_${niUserId()}`, settings);
}

function niSaveRiskDay(day) {
  niWriteJson(niRiskDayKey(), day);
}

function niRenderRiskGuard() {
  const summary = niGetRiskSummary();
  const banner = document.getElementById('rgBanner');
  if (!banner) return;
  if (summary.stopped) {
    banner.style.display = 'block';
    banner.textContent = summary.overLoss
      ? `DAILY LOSS LIMIT REACHED — ${niMoney(summary.net)} against a ${niMoney(summary.settings.maxLoss)} cap. Stop trading for today.`
      : `MAX TRADE COUNT REACHED — ${summary.count} of ${summary.settings.maxTrades}. Stop trading for today.`;
  } else {
    banner.style.display = 'none';
    banner.textContent = '';
  }

  const stats = document.getElementById('rgStats');
  stats.replaceChildren(
    niStatCard('Net today', niMoney(summary.net), summary.net < 0 ? 'warn' : summary.net > 0 ? 'good' : ''),
    niStatCard('Trades', `${summary.count} / ${summary.settings.maxTrades}`),
    niStatCard('Loss buffer', niMoney(summary.buffer), summary.buffer > 0 ? 'good' : 'warn')
  );

  const list = document.getElementById('rgList');
  list.replaceChildren();
  if (!summary.day.entries.length) {
    const empty = document.createElement('span');
    empty.className = 'micro-note';
    empty.textContent = 'No realized results logged yet today.';
    list.appendChild(empty);
  } else {
    summary.day.entries.forEach((entry, index) => {
      const chip = document.createElement('span');
      chip.className = `result-chip ${entry < 0 ? 'result-negative' : 'result-positive'}`;
      const value = document.createElement('span');
      value.textContent = `${entry > 0 ? '+' : ''}${niMoney(entry)}`;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'icon-btn ghost';
      remove.textContent = '×';
      remove.setAttribute('aria-label', `Remove ${niMoney(entry)} result`);
      remove.addEventListener('click', () => {
        const day = niGetRiskDay();
        day.entries.splice(index, 1);
        niSaveRiskDay(day);
        niRenderRiskGuard();
        niNotifyDataChange();
      });
      chip.append(value, remove);
      list.appendChild(chip);
    });
  }
}

function niInitRiskGuard() {
  const maxLoss = document.getElementById('rgMaxLoss');
  if (!maxLoss) return;
  const maxTrades = document.getElementById('rgMaxTrades');
  const settings = niGetRiskSettings();
  maxLoss.value = settings.maxLoss;
  maxTrades.value = settings.maxTrades;

  const saveSettings = () => {
    niSaveRiskSettings({
      maxLoss: Math.max(0, Number(maxLoss.value) || 0),
      maxTrades: Math.max(1, Math.round(Number(maxTrades.value) || 1))
    });
    niRenderRiskGuard();
    niNotifyDataChange();
  };
  maxLoss.addEventListener('change', saveSettings);
  maxTrades.addEventListener('change', saveSettings);

  const addResult = () => {
    const input = document.getElementById('rgAmount');
    if (!input.value.trim()) return;
    const value = Number(input.value);
    if (!Number.isFinite(value)) return;
    const day = niGetRiskDay();
    day.entries.push(value);
    niSaveRiskDay(day);
    input.value = '';
    niRenderRiskGuard();
    niNotifyDataChange();
  };
  document.getElementById('btnRgAdd')?.addEventListener('click', addResult);
  document.getElementById('rgAmount')?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      addResult();
    }
  });
  niRenderRiskGuard();
}

/* ---------- Pre-market checklist ---------- */
function niInitChecklist() {
  const wrap = document.getElementById('checklistWrap');
  if (!wrap) return;
  const state = niGetChecklistState();
  wrap.replaceChildren();

  const update = () => {
    niWriteJson(niChecklistKey(), state);
    const done = state.filter(Boolean).length;
    const progress = document.getElementById('checklistProgress');
    const fill = document.getElementById('checklistFill');
    if (progress) progress.textContent = `${done} of ${NI_CHECKLIST_ITEMS.length} complete · resets with your local calendar day`;
    if (fill) fill.style.width = `${done / NI_CHECKLIST_ITEMS.length * 100}%`;
    niNotifyDataChange();
  };

  NI_CHECKLIST_ITEMS.forEach((label, index) => {
    const item = document.createElement('label');
    item.className = 'checklist-item';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = Boolean(state[index]);
    input.addEventListener('change', () => {
      state[index] = input.checked;
      update();
    });
    const text = document.createElement('span');
    text.textContent = label;
    item.append(input, text);
    wrap.appendChild(item);
  });
  update();
}

/* ---------- Recurring event-time reference ---------- */
const NI_NEWS_EVENTS = [
  { name: 'Initial Jobless Claims', cadence: 'Most Thursdays', etHour: 8.5 },
  { name: 'CPI inflation report', cadence: 'Monthly', etHour: 8.5 },
  { name: 'Nonfarm Payrolls', cadence: 'Usually first Friday', etHour: 8.5 },
  { name: 'Retail Sales', cadence: 'Monthly', etHour: 8.5 },
  { name: 'ISM Manufacturing PMI', cadence: 'Usually first business day', etHour: 10 },
  { name: 'FOMC statement', cadence: 'Scheduled meetings', etHour: 14 }
];

function niEtLabel(hour) {
  const whole = Math.floor(hour);
  const minute = Math.round((hour - whole) * 60);
  const suffix = whole >= 12 ? 'PM' : 'AM';
  const displayHour = whole % 12 || 12;
  return `${displayHour}:${String(minute).padStart(2, '0')} ${suffix} ET`;
}

function niInitNewsRef() {
  const body = document.getElementById('newsRefWrap');
  if (!body) return;
  body.replaceChildren();
  NI_NEWS_EVENTS.forEach((event) => {
    const row = document.createElement('tr');
    [event.name, event.cadence, niEtLabel(event.etHour), niEtHourToLocalLabel(event.etHour)].forEach((value, index) => {
      const cell = document.createElement('td');
      cell.textContent = value;
      if (index === 3) cell.className = 'result-positive';
      row.appendChild(cell);
    });
    body.appendChild(row);
  });
}
