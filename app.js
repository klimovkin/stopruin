(() => {
"use strict";
const { DIRS, PROBLEMS, HERO_TIPS, CORE, DEFAULT_POOL, STEAM64 } = window.CC_DATA;
const API = "https://api.opendota.com/api";
const IMG = n => `https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/heroes/${n}.png`;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
const mmss = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return n + " " + (m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? b : c); };
const actName = id => { const [d, i] = id.split("-").map(Number); return DIRS[d]?.a[i] || id; };

/* ---------- хранилище на устройстве ---------- */
const KEY = "carry-coach-app-v1";
let S = { account: null, mmr: null, pool: DEFAULT_POOL.slice(), done: {}, focus: [], games: [] };
try { const o = JSON.parse(localStorage.getItem(KEY) || "null"); if (o && typeof o === "object") S = Object.assign(S, o); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast("Не удалось сохранить на устройстве"); } };

let toastT;
function toast(t) { const el = $("toast"); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 2600); }

/* ---------- герои (кэшируются) ---------- */
let HEROES = {};
try { HEROES = JSON.parse(localStorage.getItem("cc-heroes") || "{}") || {}; } catch (e) {}
async function loadHeroes() {
  if (Object.keys(HEROES).length > 100) return;
  try {
    const list = await getJSON(API + "/heroes");
    HEROES = {}; list.forEach(h => HEROES[h.id] = { n: h.localized_name, k: h.name.replace("npc_dota_hero_", "") });
    try { localStorage.setItem("cc-heroes", JSON.stringify(HEROES)); } catch (e) {}
  } catch (e) {}
}
const heroName = id => HEROES[id]?.n || "Герой #" + id;
const heroImg = id => HEROES[id] ? `<img src="${IMG(HEROES[id].k)}" alt="" loading="lazy">` : `<img alt="">`;

async function getJSON(url, opts) {
  const r = await fetch(url, opts);
  if (r.status === 429) throw Object.assign(new Error("rate"), { code: "rate" });
  if (r.status === 404) throw Object.assign(new Error("notfound"), { code: "notfound" });
  if (!r.ok) throw Object.assign(new Error("http"), { code: "http" });
  return r.json();
}

/* ---------- разбор ссылок ---------- */
function parseMatchId(s) {
  s = String(s).trim();
  const m = s.match(/matches\/(\d{6,12})/) || s.match(/^(\d{6,12})$/) || s.match(/(\d{9,12})/);
  return m ? m[1] : null;
}
function parseAccount(s) {
  s = String(s).trim();
  let m = s.match(/(7656119\d{10})/);
  if (m) return String(BigInt(m[1]) - STEAM64);
  m = s.match(/players\/(\d{3,11})/) || s.match(/^(\d{3,11})$/);
  return m ? m[1] : null;
}

/* ---------- вкладки ---------- */
const TITLES = { match: "Разбор", games: "Матчи", plan: "План", me: "Профиль" };
function show(tab) {
  document.querySelectorAll(".view").forEach(v => v.hidden = v.id !== "tab-" + tab);
  document.querySelectorAll(".tabs button").forEach(b => { if (b.dataset.tab === tab) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  $("title").textContent = TITLES[tab];
  if (tab === "games") renderGames();
  if (tab === "plan") renderPlan();
  if (tab === "me") renderMe();
  if (tab === "match") { renderHome(); sync(); }
  window.scrollTo(0, 0);
}
document.querySelector(".tabs").addEventListener("click", e => { const b = e.target.closest("button[data-tab]"); if (b) show(b.dataset.tab); });

/* ---------- тип игры ---------- */
const MODES = { 1: "All Pick", 2: "Captains Mode", 3: "Random Draft", 4: "Single Draft", 5: "All Random", 12: "Least Played", 16: "Captains Draft", 18: "Ability Draft", 22: "All Pick", 23: "Турбо" };
const TYPES = { ranked: "Рейтинг", normal: "Обычные", turbo: "Турбо", other: "Другое" };
function gameType(lobby, mode) {
  if (mode == null && lobby == null) return null;
  if (mode === 23) return "turbo";
  if (lobby === 7) return "ranked";
  if (lobby === 0) return "normal";
  return "other";
}
function typeLabel(lobby, mode) {
  const t = gameType(lobby, mode); if (!t) return "";
  if (t === "turbo") return "Турбо";
  const name = { ranked: "Рейтинг", normal: "Обычная", other: "Другое" }[t];
  return MODES[mode] ? `${name} · ${MODES[mode]}` : name;
}
const gType = g => gameType(g.lobby, g.mode);
const byFilter = list => !S.filter || S.filter === "all" ? list : list.filter(g => gType(g) === S.filter);
function filterBar() {
  const have = new Set(S.games.map(gType).filter(Boolean));
  const opts = [["all", "Все"], ...Object.entries(TYPES).filter(([k]) => k !== "other" || have.has("other"))];
  const cur = S.filter || "all";
  return `<div class="filter" role="group" aria-label="Тип игр">${opts.map(([k, n]) => `<button type="button" class="chip" data-f="${k}" aria-pressed="${k === cur}">${esc(n)}</button>`).join("")}</div>`;
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-f]"); if (!b) return;
  S.filter = b.dataset.f; save();
  if (!$("tab-games").hidden) renderGames(); else { viewing = null; renderHome(); }
});

/* ================= АНАЛИЗ МАТЧА ================= */
function analyze(m, p) {
  const dur = m.duration, mins = dur / 60;
  const win = p.isRadiant === m.radiant_win;
  const turbo = m.game_mode === 23;
  const team = m.players.filter(x => x.isRadiant === p.isRadiant);
  const enemy = m.players.filter(x => x.isRadiant !== p.isRadiant);
  const parsed = Array.isArray(p.lh_t) && p.lh_t.length > 0;
  const B = p.benchmarks || {};
  const pct = k => (B[k] && typeof B[k].pct === "number") ? B[k].pct : null;

  const lh10 = parsed && p.lh_t.length > 10 ? p.lh_t[10] : null;
  const g10 = parsed && p.gold_t?.length > 10 ? p.gold_t[10] : null;
  const laneFoes = enemy.filter(x => x.lane === p.lane && x.gold_t?.length > 10);
  const laneTop = laneFoes.sort((a, b) => b.gold_t[10] - a.gold_t[10])[0];
  const laneDiff = g10 != null && laneTop ? g10 - laneTop.gold_t[10] : null;
  const nwRank = team.slice().sort((a, b) => (b.net_worth || 0) - (a.net_worth || 0)).indexOf(p) + 1;
  const deaths = p.deaths || 0;
  const dlog = Array.isArray(p.deaths_log) ? p.deaths_log : [];
  const earlyDeaths = dlog.filter(d => d.time < 600);
  const lateDeathsNoBB = dlog.filter(d => d.time > 1800).length && !(p.buyback_count > 0) && !win ? dlog.filter(d => d.time > 1800) : [];
  const fpt = p.first_purchase_time || {};
  const bkb = fpt.black_king_bar ?? null;
  const items = Object.entries(fpt).filter(([k]) => CORE[k]).sort((a, b) => a[1] - b[1]).map(([k, t]) => ({ k, n: CORE[k], t }));

  /* провалы в фарме: минуты после 10-й, где золота пришло меньше 45% от среднего темпа */
  let idle = [];
  if (parsed && p.gold_t?.length > 12) {
    const gt = p.gold_t, gains = [];
    for (let i = 11; i < gt.length; i++) gains.push({ min: i, g: gt[i] - gt[i - 1] });
    const avg = gains.reduce((s, x) => s + x.g, 0) / (gains.length || 1);
    let run = null;
    for (const x of gains) {
      const deadThisMin = dlog.some(d => d.time >= (x.min - 1) * 60 && d.time < x.min * 60);
      if (x.g < avg * 0.45 && !deadThisMin) { run = run || { from: x.min - 1, to: x.min }; run.to = x.min; }
      else { if (run && run.to - run.from >= 2) idle.push(run); run = null; }
    }
    if (run && run.to - run.from >= 2) idle.push(run);
  }
  const idleMin = idle.reduce((s, r) => s + (r.to - r.from), 0);
  const tf = typeof p.teamfight_participation === "number" ? p.teamfight_participation : null;

  /* проблемы с весом */
  const probs = [], goods = [];
  const add = (id, w, why) => probs.push({ id, w, t: PROBLEMS[id].t, why, fix: PROBLEMS[id].fix });
  if (lh10 != null) {
    if (lh10 < 40) add("lh", 9 - lh10 / 10, `${plural(lh10, "добивание", "добивания", "добиваний")} к 10:00. Цель для керри — 45+, у хороших игроков 55–70.`);
    else if (lh10 >= 55) goods.push(`${plural(lh10, "добивание", "добивания", "добиваний")} к 10:00 — отличная линия.`);
  }
  if (laneDiff != null && laneDiff < -800) add("lane", 6 + Math.min(3, -laneDiff / 1000), `К 10:00 у тебя на ${Math.abs(laneDiff)} золота меньше, чем у ${heroName(laneTop.hero_id)} на твоей линии.`);
  else if (laneDiff != null && laneDiff > 800) goods.push(`Выиграл линию: +${laneDiff} золота к 10:00 против ${heroName(laneTop.hero_id)}.`);
  if (earlyDeaths.length >= 2) add("early", 6 + earlyDeaths.length, `${plural(earlyDeaths.length, "смерть", "смерти", "смертей")} до 10:00 (${earlyDeaths.map(d => mmss(d.time)).join(", ")}). Каждая — минус ~1 минута фарма и отданное золото.`);
  const dpm = deaths / Math.max(mins, 1);
  if ((deaths >= 8 || dpm > 0.22) && deaths - earlyDeaths.length >= 3) add("deaths", 5 + deaths / 2, `${plural(deaths, "смерть", "смерти", "смертей")} за ${Math.round(mins)} мин. Керри с таким количеством смертей не успевает выйти на свой тайминг.`);
  else if (deaths <= 3 && mins > 25) goods.push(`Всего ${plural(deaths, "смерть", "смерти", "смертей")} за ${Math.round(mins)} мин.`);
  const gp = pct("gold_per_min");
  if (turbo) {}
  else if (gp != null && gp < 0.3) add("gpm", 5 + (0.3 - gp) * 10, `GPM ${p.gold_per_min} — хуже, чем в ${Math.round((1 - gp) * 100)}% игр на этом герое.`);
  else if (gp != null && gp >= 0.7) goods.push(`GPM ${p.gold_per_min} — лучше, чем в ${Math.round(gp * 100)}% игр на этом герое.`);
  if (idleMin >= 3) add("idle", 4 + idleMin / 2, `Провалы в фарме: ${idle.map(r => r.from + "–" + r.to + " мин").join(", ")}. В это время золото почти не шло.`);
  if (nwRank > 1 && mins > 20) add("poor", 3 + nwRank, `По нетворсу ты ${nwRank}-й в команде. Керри обычно должен быть первым.`);
  if (tf != null && mins > 25) {
    if (tf < 0.35) add("fights", 3, `Участие в драках ${Math.round(tf * 100)}%. Возможно, фармил, когда команда дралась без тебя.`);
    else if (tf > 0.8 && gp != null && gp < 0.4) add("chase", 4, `Участие в драках ${Math.round(tf * 100)}%, а фарма мало. Керри не обязан идти в каждую драку.`);
  }
  const hd = pct("hero_damage_per_min");
  if (hd != null && hd < 0.2 && mins > 25) add("damage", 3, "Урон по героям ниже, чем в 80% игр на этом герое.");
  const td = pct("tower_damage");
  if (td != null && td < 0.2 && !win && mins > 25) add("towers", 3, "Урон по вышкам ниже, чем в 80% игр на этом герое. Выигранные драки не превращались в вышки.");
  if (lateDeathsNoBB.length) add("buyback", 4, `Смерти после 30 минуты без байбэка: ${lateDeathsNoBB.map(d => mmss(d.time)).join(", ")}.`);

  probs.sort((a, b) => b.w - a.w);
  const top = probs.slice(0, 3);

  /* цель на следующую игру */
  let goal = null;
  if (top[0]) {
    const id = top[0].id;
    goal = {
      lh: `${Math.max(45, (lh10 || 0) + 10)} добиваний к 10:00`,
      lane: "Ни одной смерти до 10:00 и 45+ добиваний",
      early: "Ни одной смерти до 10:00",
      deaths: `Не больше ${Math.max(3, Math.round(deaths / 2))} смертей за игру`,
      gpm: `GPM выше ${Math.round((p.gold_per_min || 400) * 1.15)}`,
      idle: "Ни одной минуты без дела после 10:00: линия → лес → линия",
      poor: "Быть первым по нетворсу в команде к 20:00",
      fights: "Приходить на драки, когда команда начинает их у Рошана или вышек",
      chase: "Фармить, пока нет главного предмета, и не идти в драки без него",
      damage: "Бить с края драки, но бить: держи атаку по героям",
      towers: "После каждой выигранной драки — вышка",
      buyback: "После 30 минуты всегда держать золото на байбэк"
    }[id];
  }

  const verdict = !parsed ? "Матч без подробных данных, поэтому разбор неполный."
    : !top.length ? "Чистая игра: явных провалов не видно."
    : (win ? "Победа, но есть что подтянуть: " : "Поражение. Главное, что помешало: ") + top[0].t.toLowerCase() + ".";

  return {
    match_id: m.match_id, at: m.start_time, lobby: m.lobby_type, mode: m.game_mode, hero: p.hero_id, win, dur, k: p.kills, d: deaths, a: p.assists,
    lh10, gpm: p.gold_per_min, nw: p.net_worth, laneDiff, bkb, items, parsed, top, goods: goods.slice(0, 3), goal, verdict, idle, tf,
    probIds: probs.map(x => x.id)
  };
}

/* ---------- запуск разбора ---------- */
let lastMatch = null;
$("linkForm").addEventListener("submit", e => { e.preventDefault(); const id = parseMatchId($("link").value); if (!id) { toast("Не нашёл номер матча в ссылке"); return; } openMatch(id); });

async function openMatch(id, forceSlot) {
  const out = $("matchOut");
  out.innerHTML = `<div class="loading">Загружаю матч ${esc(id)}…</div>`;
  $("go").disabled = true;
  try {
    await loadHeroes();
    const m = lastMatch && String(lastMatch.match_id) === String(id) ? lastMatch : await getJSON(API + "/matches/" + id);
    lastMatch = m;
    if (!m.players?.length) throw Object.assign(new Error(), { code: "notfound" });
    let p = forceSlot != null ? m.players.find(x => x.player_slot === forceSlot) : null;
    if (!p && S.account) p = m.players.find(x => String(x.account_id) === String(S.account));
    if (!p) { renderPicker(m); return; }
    if (forceSlot != null && p.account_id && !S.account) { S.account = String(p.account_id); save(); toast("Запомнил твой профиль"); }
    const r = analyze(m, p);
    storeGame(r);
    viewing = r.match_id;
    renderReport(r, m);
    renderHome(true);
    $("link").value = "";
  } catch (err) {
    out.innerHTML = `<div class="notice">${err.code === "notfound" ? "Матч не найден. Проверь ссылку или номер." : err.code === "rate" ? "OpenDota просит подождать минуту: слишком много запросов." : "Не получилось загрузить матч. Проверь интернет и попробуй ещё раз."}</div>`;
  } finally { $("go").disabled = false; }
}

function renderPicker(m) {
  const side = (rad, label) => `<div class="sep">${label}</div>` + m.players.filter(x => x.isRadiant === rad).map(x =>
    `<button type="button" data-slot="${x.player_slot}">${heroImg(x.hero_id)}<span>${esc(heroName(x.hero_id))}</span></button>`).join("");
  $("matchOut").innerHTML = `<div class="block"><h2>Кем ты играл?</h2><p class="hint">Нажми на своего героя. Если профиль открыт, я запомню тебя и дальше буду находить сам.</p>
    <div class="heroPick">${side(true, "Свет")}${side(false, "Тьма")}</div></div>`;
  $("matchOut").querySelector(".heroPick").addEventListener("click", e => { const b = e.target.closest("[data-slot]"); if (b) openMatch(m.match_id, +b.dataset.slot); });
}

function storeGame(r) {
  const g = { match_id: r.match_id, at: r.at, lobby: r.lobby, mode: r.mode, hero: r.hero, win: r.win, dur: r.dur, k: r.k, d: r.d, a: r.a, lh10: r.lh10, gpm: r.gpm, probs: r.probIds, parsed: r.parsed, rep: r };
  S.games = S.games.filter(x => x.match_id !== g.match_id);
  S.games.push(g); S.games.sort((a, b) => a.at - b.at);
  if (S.games.length > 300) S.games = S.games.slice(-300);
  save();
}

function renderReport(r, m) {
  const kpi = (v, l, cls) => `<div class="kpi ${cls || ""}"><b>${esc(v)}</b><span>${esc(l)}</span></div>`;
  const tip = HERO_TIPS[r.hero];
  const focusBtn = id => { const on = S.focus.includes(id); return `<button type="button" data-focus="${id}" aria-pressed="${on}"><span>${esc(actName(id))}</span><span>${on ? "★ в фокусе" : "+ в фокус"}</span></button>`; };
  $("matchOut").innerHTML = `<article class="block report">
    <div class="head">${heroImg(r.hero)}<div><h2>${esc(heroName(r.hero))} <span class="wl ${r.win ? "w" : "l"}">${r.win ? "Победа" : "Поражение"}</span></h2>
      <p class="hint num">${typeLabel(r.lobby, r.mode) ? `<span class="type">${esc(typeLabel(r.lobby, r.mode))}</span> ` : ""}${new Date(r.at * 1000).toLocaleDateString("ru-RU", { day: "numeric", month: "long" })} · ${mmss(r.dur)}</p></div></div>
    <p class="verdict">${esc(r.verdict)}</p>
    <div class="kpis">
      ${kpi(`${r.k}/${r.d}/${r.a}`, "KDA", r.d >= 8 ? "bad" : "")}
      ${kpi(r.lh10 ?? "—", "доб. к 10:00", r.lh10 == null ? "" : r.lh10 < 40 ? "bad" : r.lh10 >= 55 ? "good" : "")}
      ${kpi(r.gpm ?? "—", "GPM")}
    </div>
    ${r.mode === 23 ? `<p class="hint">Турбо: золота больше, чем в обычной игре, поэтому GPM здесь не сравнивается.</p>` : ""}
    ${!r.parsed ? `<div class="notice"><span>OpenDota ещё не обработала запись этой игры, поэтому нет добиваний по минутам и линии. Обработка обычно занимает 1–3 минуты.</span><button type="button" id="reqParse">Запросить полный разбор</button></div>` : ""}
    ${r.top.filter(pb => pb.id !== "bkb").map(pb => `<div class="prob"><h3>${esc(pb.t)}</h3><p>${esc(pb.why)}</p><div class="todo">${pb.fix.slice(0, 2).map(focusBtn).join("")}</div></div>`).join("")}
    ${r.goods.length ? `<div class="prob good"><h3>Что получилось</h3>${r.goods.map(g => `<p>${esc(g)}</p>`).join("")}</div>` : ""}
    ${r.goal ? `<div class="goal"><small>Задача на следующую игру</small><b>${esc(r.goal)}</b></div>` : ""}
    <details class="more"><summary>Подробнее о матче</summary>
      <p class="hint" style="margin-top:6px">Тайминги предметов:</p>
      <div class="items">${r.items.length ? r.items.map(i => `<span class="num">${esc(i.n)} ${mmss(i.t)}</span>`).join("") : "<span>нет данных</span>"}</div>
      ${r.laneDiff != null ? `<p class="hint" style="margin-top:8px">Линия к 10:00: ${r.laneDiff > 0 ? "+" : ""}${r.laneDiff} золота против лучшего врага на линии.</p>` : ""}
      ${r.tf != null ? `<p class="hint">Участие в драках: ${Math.round(r.tf * 100)}%.</p>` : ""}
      ${tip ? `<p class="hint" style="margin-top:8px"><b>${esc(heroName(r.hero))}.</b> Когда брать: ${esc(tip.w)} Пик силы: ${esc(tip.p)} Не брать: ${esc(tip.x)}</p>` : ""}
      <p class="hint" style="margin-top:8px"><a href="https://www.opendota.com/matches/${encodeURIComponent(r.match_id)}" target="_blank" rel="noopener" style="color:var(--red)">Открыть матч на OpenDota</a></p>
    </details>
  </article>`;
  const rp = $("reqParse");
  if (rp) rp.onclick = async () => {
    rp.disabled = true; rp.textContent = "Запрос отправлен…";
    try { await fetch(API + "/request/" + r.match_id, { method: "POST" }); toast("Обновлю через минуту"); lastMatch = null; setTimeout(() => openMatch(r.match_id), 60000); }
    catch (e) { rp.disabled = false; rp.textContent = "Запросить полный разбор"; toast("Не получилось отправить запрос"); }
  };
}
$("matchOut").addEventListener("click", e => {
  const b = e.target.closest("[data-focus]"); if (!b) return;
  toggleFocus(b.dataset.focus);
  const on = S.focus.includes(b.dataset.focus);
  b.setAttribute("aria-pressed", on); b.lastElementChild.textContent = on ? "★ в фокусе" : "+ в фокус";
});
function toggleFocus(id) {
  if (S.focus.includes(id)) S.focus = S.focus.filter(x => x !== id);
  else { if (S.focus.length >= 3) { toast("В фокусе уже 3 пункта. Убери один во вкладке «План»"); return; } S.focus.push(id); toast("Добавил в фокус недели"); }
  save();
}

/* ---------- привязка аккаунта ---------- */
function linkAccount(id, name) {
  S.account = String(id); S.nick = name || null; save();
  toast(name ? `Привязал: ${name}` : "Аккаунт привязан");
  renderHome(); sync(true);
}
$("findForm").addEventListener("submit", async e => {
  e.preventDefault();
  const raw = $("findInput").value.trim(); if (!raw) return;
  const direct = parseAccount(raw);
  if (direct) { linkAccount(direct); return; }
  const vanity = raw.match(/steamcommunity\.com\/id\/([^/?#]+)/);
  const q = vanity ? vanity[1] : raw;
  const out = $("findOut"); out.innerHTML = `<div class="loading">Ищу «${esc(q)}»…</div>`;
  try {
    const list = (await getJSON(`${API}/search?q=${encodeURIComponent(q)}`)).filter(x => x.account_id).slice(0, 8);
    if (!list.length) { out.innerHTML = `<div class="notice">Никого не нашёл. Попробуй точный ник из Steam или ссылку на профиль Dotabuff.</div>`; return; }
    out.innerHTML = `<p class="hint">Выбери себя:</p>` + list.map(x => {
      const last = x.last_match_time ? "последняя игра " + new Date(x.last_match_time).toLocaleDateString("ru-RU", { day: "numeric", month: "short" }) : "игр не видно";
      const av = typeof x.avatarfull === "string" && x.avatarfull.startsWith("https://") ? `<img src="${esc(x.avatarfull)}" alt="" loading="lazy" style="width:40px;height:40px;border-radius:50%">` : `<img alt="" style="width:40px;height:40px;border-radius:50%">`;
      return `<button type="button" class="item" data-acc="${esc(x.account_id)}" data-name="${esc(x.personaname)}">${av}<div><b>${esc(x.personaname)}</b><small>${esc(last)} · ID ${esc(x.account_id)}</small></div><span class="hint">›</span></button>`;
    }).join("");
  } catch (err) { out.innerHTML = `<div class="notice">${err.code === "rate" ? "OpenDota просит подождать минуту." : "Поиск не сработал. Проверь интернет."}</div>`; }
});
$("findOut").addEventListener("click", e => { const b = e.target.closest("[data-acc]"); if (b) { $("findOut").innerHTML = ""; $("findInput").value = ""; linkAccount(b.dataset.acc, b.dataset.name); } });

/* ---------- главный экран и автоматический разбор ---------- */
let viewing = null, syncing = false, lastSync = 0;
const setSync = t => { $("syncText").textContent = t; };
function renderHome(keepReport) {
  const linked = !!S.account;
  $("onboard").hidden = linked; $("syncBar").hidden = !linked;
  const withRep = byFilter(S.games.filter(g => g.rep));
  if (!keepReport) {
    const g = (viewing && withRep.find(x => x.match_id === viewing)) || withRep[withRep.length - 1];
    if (g) { viewing = g.match_id; renderReport(g.rep); }
    else $("matchOut").innerHTML = linked ? "" : `<div class="empty"><span>Или вставь ссылку на один матч в блоке «Разобрать матч по ссылке» ниже.</span></div>`;
  }
  const list = withRep.slice(-12).reverse();
  $("recentBox").hidden = !S.games.some(g => g.rep);
  $("homeFilter").innerHTML = filterBar();
  $("recent").innerHTML = list.map(x => `<button type="button" class="item${x.match_id === viewing ? " cur" : ""}" data-mid="${x.match_id}">${heroImg(x.hero)}<div><b>${esc(heroName(x.hero))}</b><small class="num">${gType(x) ? esc(TYPES[gType(x)]) + " · " : ""}${x.k}/${x.d}/${x.a}${x.probs?.filter(p => p !== "bkb")[0] ? " · " + esc(PROBLEMS[x.probs[0]].t.toLowerCase()) : " · без явных ошибок"}</small></div><span class="wl ${x.win ? "w" : "l"}">${x.win ? "W" : "L"}</span></button>`).join("") || `<p class="hint">Игр такого типа пока нет.</p>`;
}
function openStored(id) {
  const g = S.games.find(x => String(x.match_id) === String(id));
  if (g?.rep) { viewing = g.match_id; renderReport(g.rep); renderHome(true); window.scrollTo(0, 0); }
  else openMatch(id);
}
$("recent").addEventListener("click", e => { const b = e.target.closest("[data-mid]"); if (b) openStored(b.dataset.mid); });
$("syncBtn").addEventListener("click", () => sync(true));

async function sync(force) {
  if (!S.account || syncing) return;
  if (!force && Date.now() - lastSync < 90000) return;
  syncing = true; $("syncBtn").disabled = true; setSync("Проверяю новые игры…");
  try {
    await loadHeroes();
    const list = await getJSON(`${API}/players/${S.account}/recentMatches`);
    if (!list.length) { setSync("Игр не видно. Включи в Dota «Публичные данные матчей» и сыграй матч."); return; }
    const now = Date.now() / 1000;
    let patched = false;
    for (const x of list) { const g = S.games.find(y => y.match_id === x.match_id); if (g && g.mode == null) { g.lobby = x.lobby_type; g.mode = x.game_mode; if (g.rep) { g.rep.lobby = x.lobby_type; g.rep.mode = x.game_mode; } patched = true; } }
    if (patched) { save(); renderHome(true); }
    const todo = list.filter(x => { const g = S.games.find(y => y.match_id === x.match_id); return !g || !g.rep || (!g.parsed && now - x.start_time < 2 * 86400); }).slice(0, 10);
    let n = 0, fresh = 0;
    for (const x of todo) {
      n++; setSync(`Разбираю игры: ${n} из ${todo.length}…`);
      try {
        const m = await getJSON(API + "/matches/" + x.match_id);
        const p = m.players?.find(pp => String(pp.account_id) === String(S.account)) || m.players?.find(pp => pp.player_slot === x.player_slot);
        if (p) {
          const had = S.games.some(g => g.match_id === x.match_id && g.rep);
          const r = analyze(m, p); storeGame(r); if (!had) fresh++;
          if (n === 1) { viewing = null; renderHome(); }
          S.requested = S.requested || [];
          if (!r.parsed && now - x.start_time < 2 * 86400 && !S.requested.includes(x.match_id)) { S.requested = S.requested.concat(x.match_id).slice(-60); save(); fetch(API + "/request/" + x.match_id, { method: "POST" }).catch(() => {}); }
        }
      } catch (err) { if (err.code === "rate") { setSync("OpenDota просит подождать минуту, остальное разберу позже."); break; } }
      if (n < todo.length) await new Promise(res => setTimeout(res, 1600));
    }
    lastSync = Date.now();
    const waiting = S.games.filter(g => !g.parsed && now - g.at < 2 * 86400).length;
    if (!$("syncText").textContent.startsWith("OpenDota"))
      setSync((fresh ? `Новых игр разобрано: ${fresh}.` : "Новых игр нет.") + (waiting ? ` ${waiting} ждут подробных данных — обновлю позже.` : " Всё разобрано."));
    if (fresh) viewing = null;
    renderHome();
    if (todo.length === 10 && list.length > 10) setTimeout(() => sync(true), 20000);
  } catch (err) {
    setSync(err.code === "rate" ? "OpenDota просит подождать минуту." : err.code === "notfound" ? "Профиль не найден. Проверь привязку в «Профиле»." : "Не получилось проверить игры. Проверь интернет.");
  } finally { syncing = false; $("syncBtn").disabled = false; }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && !$("tab-match").hidden) sync(); });

/* ---------- матчи ---------- */
function renderGames() {
  const g = byFilter(S.games).slice().reverse();
  $("gamesFilter").innerHTML = S.games.length ? filterBar() : "";
  if (S.games.length && !g.length) { $("summary").innerHTML = ""; $("games").innerHTML = `<div class="empty"><span>Игр такого типа пока нет.</span></div>`; return; }
  if (!g.length) { $("summary").innerHTML = ""; $("games").innerHTML = `<div class="empty"><b>Пока пусто</b><span>Разбери первый матч во вкладке «Разбор», и он появится здесь.</span></div>`; return; }
  const last = byFilter(S.games).slice(-20);
  const avg = f => { const v = last.map(f).filter(Number.isFinite); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const wr = Math.round(last.filter(x => x.win).length / last.length * 100);
  const lh = avg(x => x.lh10), d = avg(x => x.d);
  const cnt = {}; last.forEach(x => (x.probs || []).filter(p => p !== "bkb").forEach(p => cnt[p] = (cnt[p] || 0) + 1));
  const rep = Object.entries(cnt).filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3);
  $("summary").innerHTML = `<div class="block"><h2>Сводка: ${plural(last.length, "игра", "игры", "игр")}</h2>
    <div class="sumgrid">
      <div class="kpi"><b>${wr}%</b><span>побед</span></div>
      <div class="kpi ${lh != null && lh < 40 ? "bad" : ""}"><b>${lh == null ? "—" : Math.round(lh)}</b><span>доб. к 10:00</span></div>
      <div class="kpi ${d != null && d > 7 ? "bad" : ""}"><b>${d == null ? "—" : d.toFixed(1)}</b><span>смертей</span></div>
    </div>
    ${rep.length ? `<div class="prob"><h3>Повторяется</h3>${rep.map(([id, c]) => `<p>${esc(PROBLEMS[id].t)} — в ${c} из ${last.length} игр</p>`).join("")}</div>` : ""}
  </div>`;
  $("games").innerHTML = g.map(x => `<button type="button" class="item" data-mid="${x.match_id}">${heroImg(x.hero)}<div><b>${esc(heroName(x.hero))}</b><small class="num">${gType(x) ? esc(TYPES[gType(x)]) + " · " : ""}${new Date(x.at * 1000).toLocaleDateString("ru-RU", { day: "numeric", month: "short" })} · ${x.k}/${x.d}/${x.a}${x.lh10 != null ? " · " + x.lh10 + " доб." : ""}${x.probs?.filter(p => p !== "bkb")[0] ? " · " + esc(PROBLEMS[x.probs[0]].t.toLowerCase()) : ""}</small></div><span class="wl ${x.win ? "w" : "l"}">${x.win ? "W" : "L"}</span></button>`).join("");
}
$("games").addEventListener("click", e => { const b = e.target.closest("[data-mid]"); if (b) { viewing = +b.dataset.mid; show("match"); } });

/* ---------- план ---------- */
function renderPlan() {
  $("focus").innerHTML = S.focus.length ? S.focus.map(id => `<div class="item" style="grid-template-columns:1fr auto auto"><div><b style="font-weight:600">${esc(actName(id))}</b><small>${esc(DIRS[+id.split("-")[0]].t)}</small></div>
      <button type="button" class="small" data-master="${id}">Освоил</button><button type="button" class="small" data-unfocus="${id}" aria-label="Убрать">✕</button></div>`).join("")
    : `<div class="empty"><span>Пусто. Разбери матч и добавь в фокус то, что советует разбор, или отметь ★ ниже.</span></div>`;
  const n = Object.values(S.done).filter(Boolean).length;
  $("doneCount").textContent = `освоено ${n} из 64`;
  const open = [...document.querySelectorAll("#dirs details[open]")].map(d => d.dataset.d);
  $("dirs").innerHTML = DIRS.map((d, k) => {
    let c = 0; d.a.forEach((_, i) => S.done[k + "-" + i] && c++);
    return `<details class="dir" data-d="${k}" ${open.includes(String(k)) ? "open" : ""}><summary>${esc(d.t)}<span>${c}/8</span></summary>
      ${d.a.map((a, i) => { const id = k + "-" + i, on = !!S.done[id], fx = S.focus.includes(id);
        return `<label class="check ${on ? "done" : ""}"><input type="checkbox" data-done="${id}" ${on ? "checked" : ""}><span>${esc(a)}</span><button type="button" class="star" data-star="${id}" aria-pressed="${fx}" aria-label="В фокус">★</button></label>`; }).join("")}
    </details>`;
  }).join("");
}
document.getElementById("tab-plan").addEventListener("click", e => {
  const m = e.target.closest("[data-master]"), u = e.target.closest("[data-unfocus]"), s = e.target.closest("[data-star]");
  if (m) { S.done[m.dataset.master] = true; S.focus = S.focus.filter(x => x !== m.dataset.master); save(); renderPlan(); toast("Отлично, привычка освоена"); }
  else if (u) { S.focus = S.focus.filter(x => x !== u.dataset.unfocus); save(); renderPlan(); }
  else if (s) { e.preventDefault(); toggleFocus(s.dataset.star); renderPlan(); }
});
document.getElementById("tab-plan").addEventListener("change", e => {
  const c = e.target.closest("[data-done]"); if (!c) return;
  S.done[c.dataset.done] = c.checked; if (c.checked) S.focus = S.focus.filter(x => x !== c.dataset.done);
  save(); renderPlan();
});

/* ---------- профиль ---------- */
function renderMe() { $("acc").value = S.account || ""; $("accName").textContent = S.account ? (S.nick ? `Привязан: ${S.nick}` : `Привязан ID ${S.account}`) : "Не привязан"; $("mmr").value = S.mmr || ""; $("meMsg").textContent = ""; }
$("meForm").addEventListener("submit", e => {
  e.preventDefault();
  const raw = $("acc").value.trim();
  if (raw) { const id = parseAccount(raw); if (!id) { $("meMsg").textContent = "Не понял ссылку. Вставь ссылку на профиль Dotabuff или OpenDota, или Friend ID из игры."; return; } if (id !== S.account) S.nick = null; S.account = id; }
  else { S.account = null; S.nick = null; }
  const mm = parseInt($("mmr").value, 10); S.mmr = Number.isFinite(mm) ? mm : null;
  save(); lastSync = 0; $("meMsg").textContent = S.account ? `Сохранено. Твой ID: ${S.account}` : "Сохранено"; toast("Сохранено");
});
$("exportBtn").onclick = async () => {
  const code = btoa(unescape(encodeURIComponent(JSON.stringify(S))));
  const ta = $("ioText"); ta.hidden = false; ta.value = code;
  try { await navigator.clipboard.writeText(code); toast("Код скопирован"); } catch (e) { ta.select(); toast("Выдели и скопируй код"); }
};
$("importBtn").onclick = () => { const ta = $("ioText"); ta.hidden = false; ta.value = ""; ta.focus(); $("importApply").hidden = false; };
$("importApply").onclick = () => {
  try {
    const o = JSON.parse(decodeURIComponent(escape(atob($("ioText").value.trim()))));
    if (!o || !Array.isArray(o.games)) throw 0;
    S = Object.assign({ account: null, mmr: null, pool: DEFAULT_POOL.slice(), done: {}, focus: [], games: [] }, o);
    save(); $("importApply").hidden = true; $("ioText").hidden = true; renderMe(); toast("Данные загружены");
  } catch (e) { toast("Код не подошёл. Скопируй его заново"); }
};

/* ---------- старт ---------- */
const startId = new URLSearchParams(location.search).get("match");
show("match");
loadHeroes().then(() => { if (!$("tab-match").hidden && !startId) renderHome(); });
if (startId) { $("link").value = startId; $("linkBox").open = true; openMatch(parseMatchId(startId)); }

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
})();
