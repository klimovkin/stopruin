(() => {
"use strict";
const { ROLES, PROBLEMS, HERO_TIPS, CORE, DEFAULT_POOL, STEAM64 } = window.CC_DATA;
const ANALYSIS_V = 8;
const API = "https://api.opendota.com/api";
const IMG = n => `https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/heroes/${n}.png`;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
const mmss = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return n + " " + (m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? b : c); };

/* ---------- хранилище на устройстве ---------- */
const KEY = "carry-coach-app-v1";
const BADGES_ON = false;   // «Достижения» во вкладке «Прогресс» пока скрыты
let S = { account: null, mmr: null, pool: DEFAULT_POOL.slice(), done: {}, focus: [], games: [] };
try { const o = JSON.parse(localStorage.getItem(KEY) || "null"); if (o && typeof o === "object") S = Object.assign(S, o); } catch (e) {}
/* ---------- настройки интерфейса ---------- */
const UI_DEF = { style: "flat", theme: "auto", acc: 43, font: "normal", kpis: null, show: {} };
S.ui = Object.assign({}, UI_DEF, S.ui || {}); S.ui.show = Object.assign({}, S.ui.show || {});
const SHOW = [
  ["timeline", "По минутам", "Разбор матча"], ["verdict", "Итог одной фразой", "Разбор матча"], ["kpis", "Показатели", "Разбор матча"],
  ["problems", "Ошибки", "Разбор матча"], ["tips", "Советы к ошибкам", "Разбор матча"], ["goods", "Что получилось", "Разбор матча"],
  ["goal", "Задача на следующую игру", "Разбор матча"], ["items", "Предметы и тайминги", "Разбор матча"], ["bench", "Сравнение с игроками на герое", "Разбор матча"], ["itemcmp", "Сравнение таймингов", "Разбор матча"],
  ["build", "Популярная сборка", "Разбор матча"], ["herocmp", "Сравнение с прошлыми играми на герое", "Разбор матча"], ["teams", "Составы команд", "Разбор матча"], ["note", "Заметка к игре", "Разбор матча"], ["share", "Кнопка «Поделиться»", "Разбор матча"], ["assistant", "Помощник", "Разбор матча"], ["grade", "Оценка игры (A–F)", "Разбор матча"], ["itemimg", "Картинки предметов", "Разбор матча"], ["more", "Подробнее о матче", "Разбор матча"],
  ["filters", "Фильтры", "Списки игр"], ["l_pos", "Позиция", "Списки игр"], ["l_type", "Тип игры", "Списки игр"], ["l_kda", "KDA", "Списки игр"], ["l_prob", "Главная ошибка", "Списки игр"],
  ["s_summary", "Сводка", "Вкладка «Матчи»"], ["s_repeat", "Повторяющиеся ошибки", "Вкладка «Матчи»"],
  ["focus", "Фокус: главная повторяющаяся ошибка", "Главный экран"], ["tilt", "Предупреждение о тильте", "Главный экран"],
  ["p_profile", "Профиль и ранг", "Вкладка «Прогресс»"], ["p_form", "Форма и главные цифры", "Вкладка «Прогресс»"], ["p_streak", "Серия, сегодня и неделя", "Вкладка «Прогресс»"], ["p_trends", "Тренды", "Вкладка «Прогресс»"],
  ["p_mistakes", "Частые ошибки", "Вкладка «Прогресс»"], ["p_roles", "Роли", "Вкладка «Прогресс»"], ["p_records", "Рекорды", "Вкладка «Прогресс»"], ["p_heroes", "Лучшие герои", "Вкладка «Прогресс»"], ["p_time", "Когда ты играешь лучше", "Вкладка «Прогресс»"], ["p_activity", "Активность (как в GitHub)", "Вкладка «Прогресс»"]
];
const DEF_OFF = new Set(["l_prob", "l_type"]);
const on = k => k in S.ui.show ? S.ui.show[k] !== false : !DEF_OFF.has(k);
const KPIS = { kda: "KDA", lh10: "Добивания к 10:00", lh: "Добивания всего", dn: "Денаи", gpm: "GPM", xpm: "XPM", nw: "Нетворс", hd: "Урон по героям", td: "Урон по вышкам", obs: "Обсерверы", sen: "Сентри", tf: "Участие в драках", stk: "Стаки" };
/* цвет акцента: ползунок 0…440 — чёрный (0) → все оттенки (40…400) → белый (440) */
const OLD_ACCENT = { red: 3, blue: 215, green: 140, purple: 268, orange: 25 };
if (S.ui.accent) S.ui.acc = (OLD_ACCENT[S.ui.accent] ?? 3) + 40;
if (S.ui.hue != null) S.ui.acc = +S.ui.hue + 40;
if (S.ui.acc == null) S.ui.acc = 43;
delete S.ui.accent; delete S.ui.density; delete S.ui.hue;
function accHSL(v, dark) {
  v = Math.max(0, Math.min(440, +v || 0));
  const S0 = dark ? 88 : 68, L0 = dark ? 60 : 43;
  if (v < 40) { const t = v / 40; return [0, S0 * t, (dark ? 18 : 6) + (L0 - (dark ? 18 : 6)) * t]; }
  if (v > 400) { const t = (v - 400) / 40; return [0, S0 * (1 - t), L0 + ((dark ? 97 : 92) - L0) * t]; }
  return [v - 40, S0, L0];
}
function textOn([h, s, l]) {
  s /= 100; l /= 100;
  const f = n => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  const lin = c => c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const Y = 0.2126 * lin(f(0)) + 0.7152 * lin(f(8)) + 0.0722 * lin(f(4));
  return Y > 0.4 ? "#141414" : "#ffffff";
}
const hsl = ([h, s, l]) => `hsl(${h.toFixed(0)} ${s.toFixed(0)}% ${l.toFixed(0)}%)`;
const accName = v => { v = +v; if (v < 12) return "чёрный"; if (v < 40) return "тёмный"; if (v > 428) return "белый"; if (v > 400) return "светлый"; const h = v - 40; return h < 15 || h >= 345 ? "красный" : h < 40 ? "оранжевый" : h < 65 ? "жёлтый" : h < 160 ? "зелёный" : h < 195 ? "бирюзовый" : h < 250 ? "синий" : h < 290 ? "фиолетовый" : "розовый"; };
function setAccent(v) {
  const st = document.documentElement.style, l = accHSL(v, false), d = accHSL(v, true);
  st.setProperty("--acc-l", hsl(l)); st.setProperty("--acc-d", hsl(d));
  st.setProperty("--on-l", textOn(l)); st.setProperty("--on-d", textOn(d));
}
function applyUI() {
  const d = document.documentElement, u = S.ui;
  if (u.theme === "auto") delete d.dataset.theme; else d.dataset.theme = u.theme;
  d.dataset.style = u.style; d.dataset.font = u.font; setAccent(u.acc);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) requestAnimationFrame(() => { meta.content = getComputedStyle(d).backgroundColor || "#050405"; });
}
applyUI();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast("Не удалось сохранить на устройстве"); } if (window.onSave) window.onSave(); };

let toastT;
function toast(t) { const el = $("toast"); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 2600); }

/* ---------- герои (кэшируются) ---------- */
let HEROES = {};
try { HEROES = JSON.parse(localStorage.getItem("cc-heroes") || "{}") || {}; } catch (e) {}
async function loadHeroes() {
  if (Object.keys(HEROES).length > 100 && HEROES[1]?.r && HEROES[1]?.a) return;
  try {
    const list = await getJSON(API + "/heroes");
    HEROES = {}; list.forEach(h => HEROES[h.id] = { n: h.localized_name, k: h.name.replace("npc_dota_hero_", ""), r: Array.isArray(h.roles) ? h.roles : [], a: h.primary_attr || "all" });
    try { localStorage.setItem("cc-heroes", JSON.stringify(HEROES)); } catch (e) {}
  } catch (e) {}
}
const heroName = id => HEROES[id]?.n || "Герой #" + id;
const heroImg = id => HEROES[id] ? `<img src="${IMG(HEROES[id].k)}" alt="" loading="lazy">` : `<img alt="">`;

/* ---------- предметы (справочник кэшируется на 2 недели) ---------- */
let ITEMS = null;
try { ITEMS = JSON.parse(localStorage.getItem("cc-items") || "null"); } catch (e) {}
const NOT_CORE = new Set(["oblivion_staff", "pers", "soul_booster", "ultimate_scepter_2", "kaya", "sange", "yasha"]);
async function loadItems() {
  if (ITEMS && ITEMS._v === 3 && Date.now() - (ITEMS._ts || 0) < 14 * 864e5) return;
  try {
    const raw = await getJSON(API + "/constants/items");
    const out = { _v: 3, _ts: Date.now(), byId: {} };
    for (const [k, it] of Object.entries(raw)) {
      if (!it || typeof it !== "object") continue;
      const c = +it.cost || 0;
      const core = !NOT_CORE.has(k) && ((Array.isArray(it.components) && it.components.length > 0 && c >= 1200) || k === "blink" || k === "aghanims_shard");
      const img = typeof it.img === "string" && it.img.startsWith("/") ? it.img.split("?")[0] : null;
      out[k] = { n: String(it.dname || k), c, core, i: img };
      if (Array.isArray(it.components) && it.components.length) out[k].cp = it.components.filter(x => typeof x === "string");
      if (it.id != null) out.byId[it.id] = k;
    }
    ITEMS = out;
    try { localStorage.setItem("cc-items", JSON.stringify(out)); } catch (e) {}
  } catch (e) {}
}
const itemName = k => (ITEMS && ITEMS[k] && ITEMS[k].n) || CORE[k] || k.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
const ITEM_CDN = "https://cdn.cloudflare.steamstatic.com";
const itemImg = (k, cls) => {
  if (!on("itemimg")) return "";
  const path = (ITEMS && ITEMS[k] && ITEMS[k].i) || `/apps/dota2/images/dota_react/items/${encodeURIComponent(k)}.png`;
  return `<img class="${cls || "iimg"}" src="${ITEM_CDN}${esc(path)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`;
};
const isCore = k => ITEMS && ITEMS[k] && typeof ITEMS[k] === "object" && "core" in ITEMS[k] ? ITEMS[k].core : !!CORE[k];

/* типичные тайминги и популярная сборка (кэш на неделю) */
let IC = {};
try { IC = JSON.parse(localStorage.getItem("cc-icache") || "{}") || {}; } catch (e) {}
function icSave() {
  const keys = Object.keys(IC); if (keys.length > 250) keys.sort((a, b) => IC[a].ts - IC[b].ts).slice(0, keys.length - 250).forEach(k => delete IC[k]);
  try { localStorage.setItem("cc-icache", JSON.stringify(IC)); } catch (e) {}
}
async function itemTiming(hero, item) {
  const key = "t" + hero + ":" + item, c = IC[key];
  if (c && Date.now() - c.ts < 7 * 864e5) return c.d;
  const rows = await getJSON(`${API}/scenarios/itemTimings?item=${encodeURIComponent(item)}&hero_id=${hero}`);
  const b = (Array.isArray(rows) ? rows : []).map(r => ({ t: +r.time, g: +r.games, w: +r.wins })).filter(r => r.g > 0 && r.t > 0).sort((x, y) => x.t - y.t);
  const total = b.reduce((s, r) => s + r.g, 0);
  let d = null;
  if (total >= 30) {
    const q = p => { let acc = 0, prev = Math.max(0, b[0].t - 300); for (const r of b) { if (acc + r.g >= p * total) return prev + (r.t - prev) * ((p * total - acc) / r.g); acc += r.g; prev = r.t; } return prev; };
    d = { total, p25: Math.round(q(0.25)), med: Math.round(q(0.5)), b };
  }
  IC[key] = { ts: Date.now(), d }; icSave();
  return d;
}
async function heroBuild(hero) {
  const key = "p" + hero, c = IC[key];
  if (c && Date.now() - c.ts < 7 * 864e5) return c.d;
  const pop = await getJSON(`${API}/heroes/${hero}/itemPopularity`);
  const cnt = {};
  for (const ph of ["early_game_items", "mid_game_items", "late_game_items"]) for (const [id, n] of Object.entries(pop?.[ph] || {})) {
    const k = ITEMS?.byId?.[id]; if (k && isCore(k)) cnt[k] = (cnt[k] || 0) + (+n || 0);
  }
  const d = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k]) => k);
  IC[key] = { ts: Date.now(), d }; icSave();
  return d;
}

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
const TITLES = { match: "Разбор", games: "Матчи", heroes: "Герои", lessons: "Уроки", prog: "Прогресс", me: "Настройки" };
let listScroll = 0, prevTab = "games";
const ORDER = ["games", "heroes", "lessons", "prog"];
function show(tab, opt = {}) {
  const cur = document.querySelector(".view:not([hidden])")?.id?.slice(4);
  if (cur === "games" && tab === "match") listScroll = scrollY;
  if (tab === "me" && cur !== "me") prevTab = cur === "match" ? "games" : (cur || "games");
  document.querySelectorAll(".view").forEach(v => v.hidden = v.id !== "tab-" + tab);
  /* анимация: вперёд по вкладкам — справа, назад — слева, настройки — снизу */
  const ci = ORDER.indexOf(cur === "match" ? "games" : cur), ni = ORDER.indexOf(tab === "match" ? "games" : tab);
  const dir = tab === "me" ? "up" : cur === "me" ? "fade" : tab === "match" ? "l" : cur === "match" ? "r" : ni > ci ? "l" : ni < ci ? "r" : "";
  const el = $("tab-" + tab);
  if (dir && cur && cur !== tab && !opt.noAnim) { el.classList.remove("in-l", "in-r", "in-up", "in-fade"); void el.offsetWidth; el.classList.add("in-" + dir); }
  const navTab = tab === "match" ? "games" : tab;
  document.querySelectorAll(".tabs button").forEach(b => { if (b.dataset.tab === navTab) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  const ti = ORDER.indexOf(navTab), tb = document.querySelector(".tabs"); if (ti >= 0) tb.style.setProperty("--ti", ti); tb.classList.toggle("noind", ti < 0);
  document.querySelector(".brand").hidden = tab === "me" || tab === "match";
  $("gearBtn").classList.toggle("on", tab === "me");
  $("title").textContent = TITLES[tab];
  $("backBtn").hidden = tab !== "match" && tab !== "me";
  $("backBtn").querySelector("span").textContent = tab === "me" ? TITLES[prevTab] : "Матчи";
  $("title").hidden = tab === "match";
  if (tab === "games") { renderList(); sync(); }
  if (tab === "me") renderMe();
  if (tab === "prog") renderProgress();
  if (tab === "heroes") renderHeroes();
  if (tab === "lessons" && window.renderLessons) window.renderLessons();
  if (tab === "match") {
    if (!opt.loading) renderMatchView();
    if (!opt.fromPop) { if (history.state?.v === "match") history.replaceState({ v: "match", id: viewing }, ""); else history.pushState({ v: "match", id: viewing }, ""); }
  }
  window.scrollTo(0, tab === "games" && opt.restore ? listScroll : 0);
}
function goBack() {
  if (!$("tab-me").hidden) { show(prevTab, { restore: prevTab === "games" }); return; }
  if (history.state?.v === "match") history.back(); else show("games", { restore: true });
}
$("gearBtn").addEventListener("click", () => { if ($("tab-me").hidden) { if (history.state?.v === "match") history.replaceState({ v: "list" }, ""); show("me"); } else goBack(); });
/* свайп влево/вправо — соседняя вкладка */
(() => {
  let sx = 0, sy = 0, ok = false;
  const main = document.querySelector("main");
  main.addEventListener("touchstart", e => {
    const t = e.touches[0]; sx = t.clientX; sy = t.clientY;
    const tab = document.querySelector(".view:not([hidden])")?.id?.slice(4);
    ok = ORDER.includes(tab) && !e.target.closest("input,textarea,select,.hz-pool,.hcal,.heat,.tlchart,.qchips,.hue,[data-noswipe]");
  }, { passive: true });
  main.addEventListener("touchend", e => {
    if (!ok) return; ok = false;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
    const tab = document.querySelector(".view:not([hidden])").id.slice(4), i = ORDER.indexOf(tab) + (dx < 0 ? 1 : -1);
    if (i >= 0 && i < ORDER.length) show(ORDER[i]);
  }, { passive: true });
})();
$("backBtn").addEventListener("click", goBack);
addEventListener("popstate", e => {
  if (e.state?.v === "match" && e.state.id) { viewing = e.state.id; show("match", { fromPop: true }); }
  else if (!$("tab-match").hidden) show("games", { fromPop: true, restore: true });
});
document.querySelector(".tabs").addEventListener("click", e => {
  const b = e.target.closest("button[data-tab]"); if (!b) return;
  if (history.state?.v === "match") history.replaceState({ v: "list" }, "");
  show(b.dataset.tab, { restore: b.dataset.tab === "games" && !$("tab-match").hidden });
});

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
const byFilter = list => list.filter(g => (!S.filter || S.filter === "all" || gType(g) === S.filter) && (!S.pos || S.pos === "all" || String(g.pos) === S.pos));
function filterBar() {
  const have = new Set(S.games.map(gType).filter(Boolean));
  const opts = [["all", "Все"], ...Object.entries(TYPES).filter(([k]) => k !== "other" || have.has("other"))];
  const cur = S.filter || "all", cp = S.pos || "all";
  return `<div class="filter" role="group" aria-label="Тип игр">${opts.map(([k, n]) => `<button type="button" class="chip" data-f="${k}" aria-pressed="${k === cur}">${esc(n)}</button>`).join("")}</div>
    <div class="filter pos" role="group" aria-label="Позиция"><span class="hint">Позиция</span>${[["all", "Все"], ...[1, 2, 3, 4, 5].map(n => [String(n), String(n)])].map(([k, n]) => `<button type="button" class="chip" data-p="${k}" aria-pressed="${k === cp}" title="${k === "all" ? "Все позиции" : esc(ROLES[k])}">${esc(n)}</button>`).join("")}</div>`;
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-f],[data-p]"); if (!b) return;
  if (b.dataset.f) S.filter = b.dataset.f; else S.pos = b.dataset.p;
  save();
  if (!$("tab-games").hidden) renderList();
});
function filterFold() {
  const have = new Set(S.games.map(gType).filter(Boolean));
  const opts = [["all", "Все"], ...Object.entries(TYPES).filter(([k]) => k !== "other" || have.has("other"))];
  const popts = [["all", "Все"], ...[1, 2, 3, 4, 5].map(n => [String(n), `${n} · ${ROLES[n]}`])];
  const cur = S.filter || "all", cp = S.pos || "all";
  const sel = (id, name, list, v, shown) => `<label class="ftog${v !== "all" ? " set" : ""}">${name}${v !== "all" ? `:<span>${esc(shown)}</span>` : ""}<i class="chev" aria-hidden="true"></i><select data-fsel="${id}" aria-label="${name}">${list.map(([k, n]) => `<option value="${k}"${k === v ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>`;
  return `<div class="frow"><span class="ft">Фильтр</span>${sel("f", "Тип", opts, cur, TYPES[cur])}${sel("p", "Позиция", popts, cp, cp)}</div>`;
}
document.addEventListener("change", e => {
  const s = e.target.closest?.("[data-fsel]"); if (!s) return;
  if (s.dataset.fsel === "f") S.filter = s.value; else S.pos = s.value;
  save(); renderList();
});
const posTag = g => g.pos ? `Поз. ${g.pos}` : "";

/* ================= АНАЛИЗ МАТЧА ================= */
/* позиция: оценка OpenDota, иначе по линии и добиваниям, иначе по нетворсу */
function detectPos(m, p) {
  if ([1, 2, 3, 4, 5].includes(p.position_est)) return { pos: p.position_est, sure: true };
  const team = m.players.filter(x => x.isRadiant === p.isRadiant);
  if (p.lane_role && team.every(x => x.lane_role)) {
    if (p.lane_role === 2) return { pos: 2, sure: true };
    if (p.lane_role === 1 || p.lane_role === 3) {
      const same = team.filter(x => x.lane_role === p.lane_role).sort((a, b) => (b.last_hits || 0) - (a.last_hits || 0));
      const core = same[0] === p;
      return { pos: p.lane_role === 1 ? (core ? 1 : 5) : (core ? 3 : 4), sure: true };
    }
  }
  const rank = team.slice().sort((a, b) => (b.net_worth || 0) - (a.net_worth || 0)).indexOf(p) + 1;
  return { pos: Math.min(5, Math.max(1, rank)), sure: false };
}
/* пороги по позициям */
const RULES = {
  1: { lh: 40, lhGood: 55, lhGoal: 45, lane: -800, deaths: 8, dpm: 0.22, early: 2, gpm: 0.3, tf: 0.35, nwMax: 1 },
  2: { lh: 35, lhGood: 50, lhGoal: 40, lane: -800, deaths: 8, dpm: 0.22, early: 2, gpm: 0.3, tf: 0.45, nwMax: 2 },
  3: { lh: 15, lhGood: 30, lhGoal: 20, lane: -1200, deaths: 10, dpm: 0.28, early: 2, gpm: 0.25, tf: 0.5 },
  4: { deaths: 12, dpm: 0.32, early: 3, tf: 0.55, sup: true },
  5: { deaths: 12, dpm: 0.32, early: 3, tf: 0.55, sup: true }
};
const dLH = n => plural(n, "добивание", "добивания", "добиваний");
const dDeath = n => plural(n, "смерть", "смерти", "смертей");

function analyze(m, p, forcePos) {
  const dur = m.duration, mins = dur / 60;
  const win = p.isRadiant === m.radiant_win;
  const turbo = m.game_mode === 23;
  const det = forcePos ? { pos: forcePos, sure: true } : detectPos(m, p);
  const pos = det.pos, R = RULES[pos];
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
  const items = Object.entries(fpt).filter(([k, t]) => isCore(k) && t > 0 && t <= dur).sort((a, b) => a[1] - b[1]).map(([k, t]) => ({ k, n: itemName(k), t }));
  const obs = p.obs_placed ?? null, sen = p.sen_placed ?? null;
  const dewards = p.observer_kills ?? null, stacks = p.camps_stacked ?? null;
  const runes = typeof p.rune_pickups === "number" ? p.rune_pickups : null;

  let idle = [];
  if (parsed && p.gold_t?.length > 12 && (pos === 1 || pos === 2)) {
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

  /* по минутам: нетворс, добивания, лучший враг, перевес команды, смерти */
  let tl = null;
  const NW = Array.isArray(p.networth_t) && p.networth_t.length > 1 ? p.networth_t : (parsed && p.gold_t?.length > 1 ? p.gold_t : null);
  if (NW) {
    const len = NW.length, sign = p.isRadiant ? 1 : -1;
    tl = {
      nw: NW.slice(0, len),
      lh: Array.isArray(p.lh_t) ? p.lh_t.slice(0, len) : null,
      en: Array.from({ length: len }, (_, i) => Math.max(0, ...enemy.map(x => ((x.networth_t || x.gold_t || [])[i]) || 0))),
      adv: Array.isArray(m.radiant_gold_adv) ? m.radiant_gold_adv.slice(0, len).map(v => v * sign) : null,
      dt: dlog.map(d => d.time)
    };
  }
  const probs = [], goods = [];
  const add = (id, w, why) => probs.push({ id, w, t: PROBLEMS[id].t, why });

  /* линия и фарм — для коров */
  if (!R.sup && lh10 != null) {
    if (lh10 < R.lh) add("lh", 9 - lh10 / 10, `${dLH(lh10)} к 10:00. Для позиции ${pos} цель — ${R.lhGoal}+.`);
    else if (lh10 >= R.lhGood) goods.push(`${dLH(lh10)} к 10:00 — отличная линия.`);
  }
  if (!R.sup && laneDiff != null && laneDiff < R.lane) add("lane", 6 + Math.min(3, -laneDiff / 1000), `К 10:00 у тебя на ${Math.abs(laneDiff)} золота меньше, чем у ${heroName(laneTop.hero_id)} на твоей линии.`);
  else if (!R.sup && laneDiff != null && laneDiff > 800) goods.push(`Выиграл линию: +${laneDiff} золота к 10:00 против ${heroName(laneTop.hero_id)}.`);

  /* смерти — для всех, с разными порогами */
  if (earlyDeaths.length >= R.early) add("early", 6 + earlyDeaths.length, `${dDeath(earlyDeaths.length)} до 10:00 (${earlyDeaths.map(d => mmss(d.time)).join(", ")}).`);
  const dpm = deaths / Math.max(mins, 1);
  if ((deaths >= R.deaths || dpm > R.dpm) && deaths - earlyDeaths.length >= 3) add("deaths", 5 + deaths / 2, `${dDeath(deaths)} за ${Math.round(mins)} мин. С таким количеством смертей команда играет вчетвером.`);
  else if (deaths <= 3 && mins > 25) goods.push(`Всего ${dDeath(deaths)} за ${Math.round(mins)} мин.`);

  const gp = pct("gold_per_min");
  if (!R.sup && !turbo) {
    if (gp != null && gp < R.gpm) add("gpm", 5 + (R.gpm - gp) * 10, `GPM ${p.gold_per_min} — хуже, чем в ${Math.round((1 - gp) * 100)}% игр на этом герое.`);
    else if (gp != null && gp >= 0.7) goods.push(`GPM ${p.gold_per_min} — лучше, чем в ${Math.round(gp * 100)}% игр на этом герое.`);
  }
  if (idleMin >= 3) add("idle", 4 + idleMin / 2, `Провалы в фарме: ${idle.map(r => r.from + "–" + r.to + " мин").join(", ")}. В это время золото почти не шло.`);
  if (R.nwMax && nwRank > R.nwMax && mins > 20) add("poor", 3 + nwRank, `По нетворсу ты ${nwRank}-й в команде. Для позиции ${pos} нормально быть ${R.nwMax === 1 ? "первым" : "в первой двойке"}.`);
  if (R.sup && nwRank <= 2 && mins > 20) add("farmsup", 5, `По нетворсу ты ${nwRank}-й в команде. Саппорт с таким фармом забирает золото у коров.`);

  /* драки */
  if (tf != null && mins > 20) {
    if (tf < R.tf) add("fights", pos === 1 ? 3 : 5, `Участие в драках ${Math.round(tf * 100)}%. Для позиции ${pos} нормально от ${Math.round(R.tf * 100)}%.`);
    else if (pos === 1 && tf > 0.8 && gp != null && gp < 0.4) add("chase", 4, `Участие в драках ${Math.round(tf * 100)}%, а фарма мало. Керри не обязан идти в каждую драку.`);
    else if (tf >= 0.75 && pos !== 1) goods.push(`Участие в драках ${Math.round(tf * 100)}% — ты был там, где нужно.`);
  }
  const hd = pct("hero_damage_per_min");
  if (!R.sup && hd != null && hd < 0.2 && mins > 25) add("damage", 3, "Урон по героям ниже, чем в 80% игр на этом герое.");
  const td = pct("tower_damage");
  if (!R.sup && td != null && td < 0.2 && !win && mins > 25) add("towers", 3, "Урон по вышкам ниже, чем в 80% игр на этом герое. Выигранные драки не превращались в вышки.");
  if (!R.sup && lateDeathsNoBB.length) add("buyback", 4, `Смерти после 30 минуты без байбэка: ${lateDeathsNoBB.map(d => mmss(d.time)).join(", ")}.`);

  /* мид: руны */
  if (pos === 2 && parsed && !turbo && runes != null && mins > 15 && runes < mins / 5) add("runes", 2, `Подобрано рун: ${runes} за ${Math.round(mins)} мин. Мидер должен контролировать руны.`);

  /* саппорты: обзор, стаки */
  if (R.sup && parsed && mins > 15 && obs != null) {
    const need = pos === 5 ? Math.max(2, Math.floor(mins / 5)) : Math.max(2, Math.floor(mins / 7));
    const got = pos === 5 ? obs : obs + (sen || 0) / 2;
    if (got < need) add("wards", 7, `Поставлено ${obs} обсерверов и ${sen ?? 0} сентри за ${Math.round(mins)} мин. Для позиции ${pos} нормально от ${need} обсерверов.`);
    else if (obs >= need * 1.4) goods.push(`${obs} обсерверов и ${sen ?? 0} сентри — хороший обзор.`);
  }
  if (R.sup && parsed && mins > 25 && dewards === 0) add("deward", 2, "Ни одного снятого вражеского варда за игру.");
  if (R.sup && parsed && mins > 20 && stacks === 0) add("stacks", 2, "Ни одного застаканного лагеря за игру.");
  else if (R.sup && stacks >= 3) goods.push(`Застакано лагерей: ${stacks}.`);

  probs.sort((a, b) => b.w - a.w);
  const top = probs.slice(0, 3);

  let goal = null;
  if (top[0]) goal = {
    lh: `${Math.max(R.lhGoal || 0, (lh10 || 0) + 8)} добиваний к 10:00`,
    lane: "Ни одной смерти до 10:00 и ровная линия по золоту",
    early: "Ни одной смерти до 10:00",
    deaths: `Не больше ${Math.max(3, Math.round(deaths / 2))} смертей за игру`,
    gpm: `GPM выше ${Math.round((p.gold_per_min || 400) * 1.15)}`,
    idle: "Ни одной минуты без дела после 10:00",
    poor: pos === 1 ? "Быть первым по нетворсу в команде к 20:00" : "Быть в первой двойке по нетворсу к 20:00",
    farmsup: "Не забирать волны и лес у коров",
    fights: `Участие в драках от ${Math.round((R.tf || 0.5) * 100)}%`,
    chase: "Фармить, пока нет главного предмета",
    damage: "Использовать все скиллы в каждой драке",
    towers: "После каждой выигранной драки — вышка",
    buyback: "После 30 минуты всегда держать золото на байбэк",
    runes: "Брать каждую руну силы с 6:00",
    wards: `Поставить не меньше ${pos === 5 ? Math.max(3, Math.floor(mins / 5)) : Math.max(2, Math.floor(mins / 7))} обсерверов`,
    deward: "Снять хотя бы 2 вражеских варда",
    stacks: "Застакать 3 лагеря до 15 минуты"
  }[top[0].id];

  const verdict = !parsed ? "Матч без подробных данных, поэтому разбор неполный."
    : !top.length ? "Чистая игра: явных провалов не видно."
    : (win ? "Победа, но есть что подтянуть: " : "Поражение. Главное, что помешало: ") + top[0].t.toLowerCase() + ".";

  return {
    v: ANALYSIS_V, match_id: m.match_id, at: m.start_time, lobby: m.lobby_type, mode: m.game_mode, hero: p.hero_id, slot: p.player_slot,
    pos, posSure: det.sure, posManual: !!forcePos, win, dur, k: p.kills, d: deaths, a: p.assists,
    tl, lh10, gpm: p.gold_per_min, xpm: p.xp_per_min, lh: p.last_hits, dn: p.denies, hd: p.hero_damage, td: p.tower_damage, stk: stacks, nw: p.net_worth, obs, sen, laneDiff, items, parsed, top, goods: goods.slice(0, 3), goal, verdict, idle, tf,
    pl: m.players.map(x => ({ h: x.hero_id, k: x.kills, d: x.deaths, a: x.assists, nw: x.net_worth, rad: !!x.isRadiant, me: x === p })),
    probIds: probs.map(x => x.id), bench: benchOf(p.benchmarks)
  };
}


/* ---------- сравнение с игроками на этом герое (процентили OpenDota) ---------- */
const BENCH = [
  ["gold_per_min", "Золото в минуту", v => Math.round(v)],
  ["xp_per_min", "Опыт в минуту", v => Math.round(v)],
  ["last_hits_per_min", "Добивания в минуту", v => v.toFixed(1)],
  ["hero_damage_per_min", "Урон по героям в минуту", v => Math.round(v)],
  ["tower_damage", "Урон по башням", v => Math.round(v)],
  ["kills_per_min", "Убийства", v => (v * 10).toFixed(1) + " за 10 мин"],
  ["deaths_per_min", "Живучесть", v => (v * 10).toFixed(1) + " смертей за 10 мин"],   // OpenDota уже считает: выше — значит реже умираешь
  ["assists_per_min", "Помощь в убийствах", v => (v * 10).toFixed(1) + " за 10 мин"],
  ["hero_healing_per_min", "Лечение союзников", v => Math.round(v) + " в минуту"],
];
function benchOf(b) {
  if (!b || typeof b !== "object") return null;
  const o = {};
  for (const [k, , , inv] of BENCH) { const x = b[k]; if (x && Number.isFinite(+x.pct)) o[k] = { raw: +x.raw || 0, p: Math.round((inv ? 1 - x.pct : x.pct) * 100) }; }
  if (o.hero_healing_per_min && !o.hero_healing_per_min.raw) delete o.hero_healing_per_min;   // герой не лечит — строка не нужна
  return Object.keys(o).length ? o : null;
}
function benchRows(bench, avg) {
  return `<div class="bench">${BENCH.filter(([k]) => bench[k]).map(([k, t, f]) => { const x = bench[k], cls = x.p >= 60 ? "good" : x.p < 40 ? "bad" : "";
    return `<div class="brow ${cls}"><div class="btop"><span>${esc(t)}</span><b>лучше ${x.p}%</b></div><i class="bbar"><i style="width:${Math.max(2, x.p)}%"></i></i>${avg ? "" : `<small>${esc(String(f(x.raw)))}</small>`}</div>`; }).join("")}</div>`;
}
const benchSum = bench => { const e = Object.entries(bench).map(([k, x]) => [BENCH.find(b => b[0] === k)[1], x.p]).sort((a, b) => b[1] - a[1]); return e.length ? `сильнее всего: ${e[0][0].toLowerCase()}` : ""; };
/* ---------- запуск разбора ---------- */
let lastMatch = null;
$("linkForm").addEventListener("submit", e => { e.preventDefault(); const id = parseMatchId($("link").value); if (!id) { toast("Не нашёл номер матча в ссылке"); return; } openMatch(id); });

async function openMatch(id, forceSlot) {
  if ($("tab-match").hidden) show("match", { loading: true });
  $("ask").innerHTML = "";
  const out = $("matchOut");
  out.innerHTML = `<div class="loading">Загружаю матч ${esc(id)}…</div>`;
  $("go").disabled = true;
  try {
    await loadHeroes(); await loadItems();
    const m = lastMatch && String(lastMatch.match_id) === String(id) ? lastMatch : await getJSON(API + "/matches/" + id);
    lastMatch = m;
    if (!m.players?.length) throw Object.assign(new Error(), { code: "notfound" });
    let p = forceSlot != null ? m.players.find(x => x.player_slot === forceSlot) : null;
    if (!p && S.account) p = m.players.find(x => String(x.account_id) === String(S.account));
    if (!p) { renderPicker(m); return; }
    if (forceSlot != null && p.account_id && !S.account) { S.account = String(p.account_id); save(); toast("Запомнил твой профиль"); }
    const r = analyze(m, p);
    storeGame(r, p.account_id || S.account, !S.account || String(p.account_id) !== String(S.account));
    viewing = r.match_id;
    history.replaceState({ v: "match", id: viewing }, "");
    renderMatchView();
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

function storeGame(r, acc, link) {
  const g = { acc: acc != null ? String(acc) : (S.account || null), link: !!link || undefined, v: r.v, match_id: r.match_id, at: r.at, lobby: r.lobby, mode: r.mode, pos: r.pos, posManual: r.posManual, obs: r.obs, hero: r.hero, win: r.win, dur: r.dur, k: r.k, d: r.d, a: r.a, lh10: r.lh10, gpm: r.gpm, probs: r.probIds, parsed: r.parsed, rep: r };
  S.games = S.games.filter(x => x.match_id !== g.match_id);
  S.games.push(g); S.games.sort((a, b) => a.at - b.at);
  if (S.games.length > 300) S.games = S.games.slice(-300);
  save();
}

function tipsFor(id, pos) { const t = PROBLEMS[id]?.tips || {}; return (t[pos] || t.all || []).slice(0, 2); }
function renderReport(r) {
  const kpi = (v, l, cls) => `<div class="kpi ${cls || ""}"><b>${esc(v)}</b><span>${esc(l)}</span></div>`;
  const tip = HERO_TIPS[r.hero];
  const pos = r.pos || 1, sup = pos >= 4, R = RULES[pos];
  const fmtK = n => n == null ? "—" : n >= 10000 ? (n / 1000).toFixed(1).replace(".0", "") + "k" : String(n);
  const kval = key => ({
    kda: [`${r.k}/${r.d}/${r.a}`, "KDA", r.d >= (R.deaths || 8) ? "bad" : ""],
    lh10: [r.lh10 ?? "—", "доб. к 10:00", r.lh10 == null || sup ? "" : r.lh10 < R.lh ? "bad" : r.lh10 >= R.lhGood ? "good" : ""],
    lh: [r.lh ?? "—", "добиваний"], dn: [r.dn ?? "—", "денаев"], gpm: [r.gpm ?? "—", "GPM"], xpm: [r.xpm ?? "—", "XPM"],
    nw: [fmtK(r.nw), "нетворс"], hd: [fmtK(r.hd), "урон по героям"], td: [fmtK(r.td), "урон по вышкам"],
    obs: [r.obs ?? "—", "обсерверов"], sen: [r.sen ?? "—", "сентри"], tf: [r.tf != null ? Math.round(r.tf * 100) + "%" : "—", "в драках"], stk: [r.stk ?? "—", "стаков"]
  })[key];
  const kList = (S.ui.kpis && S.ui.kpis.length ? S.ui.kpis : (sup ? ["kda", "obs", "tf"] : ["kda", "lh10", "gpm"])).filter(k => KPIS[k]);
  const kCols = kList.length === 4 ? 2 : Math.min(3, kList.length);

  const navList = byFilter(S.games.filter(g => g.rep)), navI = navList.findIndex(g => String(g.match_id) === String(r.match_id));
  const prevG = navI > 0 ? navList[navI - 1] : null, nextG = navI >= 0 && navI < navList.length - 1 ? navList[navI + 1] : null;
  const gNote = S.games.find(g => String(g.match_id) === String(r.match_id))?.note || "";
  const date = new Date(r.at * 1000).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
  const probs = r.top.filter(pb => !PROBLEMS[pb.id]?.hidden);
  const probHTML = pb => { const t = on("tips") ? tipsFor(pb.id, pos) : []; return `<div class="prob"><h3>${esc(pb.t)}</h3><p>${esc(pb.why)}</p>${t.length ? `<ul class="tips">${t.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}</div>`; };
  const hc = on("herocmp") ? heroCmpHTML(r) : "";
  const hcSum = (hc.match(/data-sum="([^"]*)"/) || [])[1] || "";
  const nw10 = r.tl ? r.tl.nw[Math.min(10, r.tl.nw.length - 1)] : null;
  const itemsBody = `<div id="itemBox">${r.items.length ? `<div class="irows">${r.items.slice(0, 8).map((i, n) => `<div class="irow${on("itemimg") ? " withimg" : ""}" data-ik="${esc(i.k)}">${itemImg(i.k)}<span class="iname">${esc(itemName(i.k))}</span><b class="num">${mmss(i.t)}</b><span class="icmp hint">${n < 4 && r.mode !== 23 && on("itemcmp") ? "сравниваю…" : ""}</span></div>`).join("")}</div>` : `<p class="hint">${r.parsed ? "Ключевых предметов не куплено." : "Покупки появятся, когда OpenDota обработает игру."}</p>`}
      ${r.mode === 23 && r.items.length ? `<p class="hint">Турбо: тайминги быстрее обычных, поэтому не сравниваются.</p>` : ""}<div id="buildBox"></div></div>`;
  const itemsSum = r.items.length ? `<span class="minis">${r.items.slice(0, 4).map(i => itemImg(i.k, "simg") || "").join("")}</span>${r.items.length > 4 ? `+${r.items.length - 4}` : ""}` : "нет данных";
  const moreBody = `${r.laneDiff != null ? `<p class="hint">Линия к 10:00: ${r.laneDiff > 0 ? "+" : ""}${r.laneDiff} золота против лучшего врага на линии.</p>` : ""}
      ${r.tf != null ? `<p class="hint">Участие в драках: ${Math.round(r.tf * 100)}%.</p>` : ""}
      ${sup && r.lh10 != null ? `<p class="hint">Добивания к 10:00: ${r.lh10}. GPM: ${r.gpm}.</p>` : ""}
      ${!sup && r.obs ? `<p class="hint">Обсерверов поставлено: ${r.obs}.</p>` : ""}
      ${r.mode === 23 && !sup ? `<p class="hint">Турбо: золота больше, чем в обычной игре, поэтому GPM не сравнивается.</p>` : ""}
      ${tip ? `<p class="hint"><b>${esc(heroName(r.hero))}.</b> Когда брать: ${esc(tip.w)} Пик силы: ${esc(tip.p)} Не брать: ${esc(tip.x)}</p>` : ""}
      <p class="hint"><a href="https://www.opendota.com/matches/${encodeURIComponent(r.match_id)}" target="_blank" rel="noopener" style="color:var(--red)">Открыть матч на OpenDota</a></p>`;
  $("matchOut").innerHTML = `<article class="report">
    ${navI >= 0 || on("share") ? `<div class="rnav">
      ${navI >= 0 ? `<button type="button" class="icon" data-nav="${prevG ? prevG.match_id : ""}" ${prevG ? "" : "disabled"} aria-label="Предыдущая игра">‹</button>
      <span class="hint num">${navList.length - navI} / ${navList.length}</span>
      <button type="button" class="icon" data-nav="${nextG ? nextG.match_id : ""}" ${nextG ? "" : "disabled"} aria-label="Следующая игра">›</button>` : "<span></span>"}
      ${on("share") ? `<button type="button" class="icon share" id="shareBtn" aria-label="Поделиться"><svg viewBox="0 0 24 24"><path d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6"/></svg></button>` : ""}
    </div>` : ""}
    <div class="head">${heroImg(r.hero)}<div><h2>${esc(heroName(r.hero))}</h2>
      <p class="sub num"><b class="${r.win ? "up" : "down"}">${r.win ? "Победа" : "Поражение"}</b> · Поз. ${pos} · ${mmss(r.dur)} · ${esc(date)}</p></div>${on("grade") ? gradeHTML(gradeOf(r), "big") : ""}</div>
    ${on("verdict") ? `<p class="verdict">${esc(r.verdict)}</p>` : ""}
    ${on("kpis") && kList.length ? `<div class="kpis" style="grid-template-columns:repeat(${kCols},1fr)">${kList.map(k => kpi(...kval(k))).join("")}</div>` : ""}
    ${!r.parsed ? `<div class="notice"><span>OpenDota ещё не обработала эту игру, поэтому разбор неполный.</span><button type="button" class="linkbtn" id="reqParse">Запросить полный разбор</button></div>` : ""}
    ${on("problems") && probs[0] ? probHTML(probs[0]) : ""}
    ${on("goal") && r.goal ? `<div class="goal"><small>Задача на следующую игру</small><b>${esc(r.goal)}</b></div>` : ""}
    <div class="folds">
      ${on("problems") && probs.length > 1 ? fold("moreprobs", probs.length === 2 ? "Ещё одна ошибка" : `Ещё ${probs.length - 1} ошибки`, esc(probs.slice(1).map(p => p.t).join(", ")), probs.slice(1).map(probHTML).join("")) : ""}
      ${on("goods") && r.goods.length ? fold("goods", "Что получилось", esc(r.goods[0].replace(/[.:—].*$/, "")), r.goods.map(g => `<p>${esc(g)}</p>`).join("")) : ""}
      ${on("timeline") && r.tl ? fold("timeline", "По минутам", nw10 != null ? `нетворс к 10:00 — ${fmtGold(nw10)}` : "", timelineHTML(r)) : ""}
      ${on("items") ? fold("items", "Предметы", itemsSum, itemsBody) : ""}
      ${on("bench") && r.bench ? fold("bench", "Сравнение с игроками", esc(benchSum(r.bench)), `<p class="hint">Ты против всех игроков на ${esc(heroName(r.hero))} в этом матче: «лучше 60%» — ты сыграл лучше, чем 60% из них.</p>` + benchRows(r.bench)) : ""}
      ${hc ? fold("herocmp", `Твои игры на ${heroName(r.hero)}`, esc(hcSum), hc) : ""}
      ${on("teams") && r.pl ? fold("teams", "Составы", `<span class="minis">${r.pl.filter(x => x.rad !== r.pl.find(y => y.me)?.rad).map(x => heroImg(x.h)).join("")}</span>`, teamsHTML(r)) : ""}
      ${on("note") ? fold("note", "Заметка", gNote ? esc(gNote.slice(0, 40)) + (gNote.length > 40 ? "…" : "") : "добавить", `<textarea id="noteBox" class="notebox" rows="3" placeholder="Что запомнить из этой игры?">${esc(gNote)}</textarea>`) : ""}
      ${on("more") ? fold("more", "Подробнее", "линия, драки, OpenDota", moreBody) : ""}
    </div>
  </article>`;
  const mo = $("matchOut"); if (mo.classList.contains("slide-l") || mo.classList.contains("slide-r")) setTimeout(() => mo.classList.remove("slide-l", "slide-r"), 260);
  fillItems(r);
  const nb = $("noteBox");
  if (nb) { let tm; nb.addEventListener("input", () => { clearTimeout(tm); tm = setTimeout(() => { const g = S.games.find(x => String(x.match_id) === String(r.match_id)); if (g) { g.note = nb.value.slice(0, 1000); save(); } }, 400); }); }
  const sb = $("shareBtn"); if (sb) sb.onclick = () => shareReport(r);
  if (r.tl && $("tlRange")) updateTimeline(r, +$("tlRange").value);
  const rp = $("reqParse");
  if (rp) rp.onclick = async () => {
    rp.disabled = true; rp.textContent = "Запрос отправлен…";
    try { await fetch(API + "/request/" + r.match_id, { method: "POST" }); toast("Обновлю через минуту"); lastMatch = null; setTimeout(() => reanalyze(r.match_id, r.posManual ? r.pos : null), 60000); }
    catch (e) { rp.disabled = false; rp.textContent = "Запросить полный разбор"; toast("Не получилось отправить запрос"); }
  };
}
/* сравнение с прошлыми играми на этом герое */
function heroCmpHTML(r) {
  const prev = S.games.filter(g => g.hero === r.hero && String(g.match_id) !== String(r.match_id) && g.rep);
  if (prev.length < 2) return "";
  const avg = f => { const v = prev.map(f).filter(Number.isFinite); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const wins = prev.filter(g => g.win).length;
  const row = (label, cur, a, better, fmt) => {
    if (cur == null || a == null) return "";
    const d = cur - a, good = better === "up" ? d > 0 : d < 0, same = Math.abs(d) < Math.max(1, Math.abs(a) * 0.05);
    return `<div><span>${esc(label)}</span><b class="num">${fmt(cur)}</b><small class="${same ? "" : good ? "up" : "down"}">${same ? "как обычно" : (d > 0 ? "▲ " : "▼ ") + fmt(Math.abs(d))}</small></div>`;
  };
  const f0 = v => String(Math.round(v)), f1 = v => (Math.round(v * 10) / 10).toString();
  return `<section class="hcmp" data-sum="${prev.length} игр · ${wins} побед"><div class="hcmprow">${row("доб. к 10", r.lh10, avg(g => g.lh10), "up", f0)}${row("смерти", r.d, avg(g => g.d), "down", f1)}${row("GPM", r.gpm, avg(g => g.gpm), "up", f0)}</div></section>`;
}
/* составы команд */
function teamsHTML(r) {
  const side = rad => r.pl.filter(x => x.rad === rad).map(x => `<div class="tm${x.me ? " me" : ""}">${heroImg(x.h)}<span class="num">${x.k}/${x.d}/${x.a}</span><span class="num hint">${x.nw != null ? (x.nw / 1000).toFixed(1) + "k" : ""}</span></div>`).join("");
  const meRad = r.pl.find(x => x.me)?.rad;
  return `<section class="teams"><div class="tcols"><div><small class="hint">Твоя команда</small>${side(meRad)}</div><div><small class="hint">Враги</small>${side(!meRad)}</div></div></section>`;
}
/* поделиться */
async function shareReport(r) {
  const url = location.origin + location.pathname + "?match=" + r.match_id;
  const text = `${heroName(r.hero)} — ${r.win ? "победа" : "поражение"}, ${r.k}/${r.d}/${r.a}. ${r.verdict}${r.goal ? " Задача: " + r.goal + "." : ""} #stopruin`;
  try { if (navigator.share) { await navigator.share({ title: "#stopruin", text, url }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(text + " " + url); toast("Скопировано — вставь в чат"); } catch (e) { toast("Не получилось скопировать"); }
}
$("matchOut").addEventListener("click", e => {
  const b = e.target.closest("[data-nav]"); if (!b || !b.dataset.nav) return;
  openStored(b.dataset.nav);
});

/* оценка игры A–F по найденным ошибкам и удачам */
function gradeOf(r) {
  if (!r || !r.parsed) return null;
  const pen = (r.top || []).filter(pb => !PROBLEMS[pb.id]?.hidden).reduce((s, pb) => s + Math.min(10, pb.w) * 4.5, 0);
  const score = Math.max(0, Math.min(100, 94 - pen + (r.goods || []).length * 3));
  return score >= 85 ? "A" : score >= 70 ? "B" : score >= 55 ? "C" : score >= 40 ? "D" : "F";
}
const gradeHTML = (g, cls) => g ? `<span class="grade g${g} ${cls || ""}" title="Оценка игры">${g}</span>` : "";
/* сворачиваемая строка: заголовок + короткая подпись, раскрытое состояние запоминается */
const fold = (id, title, sum, body) => `<details class="fold" data-fold="${id}"${S.ui.folds && S.ui.folds[id] ? " open" : ""}><summary><span class="ft">${esc(title)}</span><span class="fs">${sum || ""}</span><i class="chev" aria-hidden="true"></i></summary><div class="fb">${body}</div></details>`;
document.addEventListener("toggle", e => {
  const d = e.target; if (!d.matches?.("details.fold")) return;
  S.ui.folds = S.ui.folds || {}; S.ui.folds[d.dataset.fold] = d.open; save();
}, true);

/* свайп влево/вправо по разбору — соседняя игра */
(() => {
  let sx = 0, sy = 0, ok = false;
  $("matchOut").addEventListener("touchstart", e => { const t = e.touches[0]; ok = !e.target.closest("input,textarea,.tlchart,.fold[open] .fb"); sx = t.clientX; sy = t.clientY; }, { passive: true });
  $("matchOut").addEventListener("touchend", e => {
    if (!ok) return; const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    if (sx < 28 && dx > 0) { goBack(); return; }
    const btns = document.querySelectorAll(".rnav [data-nav]"), b = dx < 0 ? btns[1] : btns[0];
    if (b && b.dataset.nav) { $("matchOut").classList.add(dx < 0 ? "slide-l" : "slide-r"); openStored(b.dataset.nav); }
  }, { passive: true });
})();

/* ползунок по минутам */
const fmtGold = n => n == null ? "—" : Math.abs(n) >= 1000 ? (n / 1000).toFixed(1).replace(".0", "") + "k" : String(Math.round(n));
const sgn = n => (n > 0 ? "+" : n < 0 ? "−" : "") + fmtGold(Math.abs(n));
function timelineHTML(r) {
  const t = r.tl, n = t.nw.length, W = 300, H = 84, P = 4;
  const max = Math.max(1, ...t.nw, ...t.en);
  const x = i => P + (W - 2 * P) * i / Math.max(1, n - 1), y = v => H - P - (H - 2 * P) * v / max;
  const line = arr => arr.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const start = Math.min(10, n - 1);
  return `<section class="tl" id="tl" data-mid="${esc(r.match_id)}">
    <div class="tlhead"><span class="hint">минута</span><b class="num" id="tlMin"></b></div>
    <svg class="tlchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Нетворс по минутам: ты и самый богатый враг">
      <polygon points="${x(0)},${H - P} ${line(t.nw)} ${x(n - 1)},${H - P}" class="tlarea"/>
      <polyline points="${line(t.en)}" class="tlen"/>
      <polyline points="${line(t.nw)}" class="tlme"/>
      <line id="tlMark" x1="0" x2="0" y1="${P}" y2="${H - P}" class="tlmark"/>
      <circle id="tlDot" r="3.5" class="tldot"/>
    </svg>
    <div class="tllegend"><span><i class="me"></i>ты</span><span><i class="en"></i>самый богатый враг</span></div>
    <input type="range" id="tlRange" class="tlrange" min="0" max="${n - 1}" step="1" value="${start}" aria-label="Минута игры">
    <div class="tlstats" id="tlStats"></div>
    <div class="tlitems" id="tlItems"></div>
  </section>`;
}
function updateTimeline(r, i) {
  const t = r.tl; if (!t || !$("tl")) return;
  const n = t.nw.length, W = 300, H = 84, P = 4, max = Math.max(1, ...t.nw, ...t.en);
  const cx = P + (W - 2 * P) * i / Math.max(1, n - 1), cy = H - P - (H - 2 * P) * t.nw[i] / max;
  const mk = $("tlMark"), dot = $("tlDot");
  mk.setAttribute("x1", cx); mk.setAttribute("x2", cx); dot.setAttribute("cx", cx); dot.setAttribute("cy", cy);
  $("tlMin").textContent = i + ":00";
  const diff = t.nw[i] - t.en[i], deaths = t.dt.filter(s => s <= i * 60).length;
  const stat = (v, l, cls) => `<div class="${cls || ""}"><b class="num">${esc(v)}</b><span>${esc(l)}</span></div>`;
  $("tlStats").innerHTML =
    stat(fmtGold(t.nw[i]), "нетворс") +
    stat(sgn(diff), "к лучшему врагу", diff >= 0 ? "up" : "down") +
    (t.lh ? stat(t.lh[i] ?? "—", "добиваний") : "") +
    stat(deaths, deaths === 1 ? "смерть" : "смертей") +
    (t.adv && t.adv[i] != null ? stat(sgn(t.adv[i]), "команда по золоту", t.adv[i] >= 0 ? "up" : "down") : "");
  const have = r.items.filter(it => it.t <= i * 60), next = r.items.find(it => it.t > i * 60);
  $("tlItems").innerHTML = (have.length
      ? `<div class="tlhave">${have.map((it, k) => `<span class="${k === have.length - 1 ? "last" : ""}" title="${esc(itemName(it.k))} · ${mmss(it.t)}">${itemImg(it.k, "timg") || `<em>${esc(itemName(it.k))}</em>`}</span>`).join("")}</div>`
      : `<p class="hint">Ключевых предметов ещё нет.</p>`) +
    (next ? `<p class="hint">Дальше: ${esc(itemName(next.k))} на ${mmss(next.t)}</p>` : "");
}
$("matchOut").addEventListener("input", e => {
  if (e.target.id !== "tlRange") return;
  const g = S.games.find(x => String(x.match_id) === String($("tl")?.dataset.mid));
  if (g?.rep) updateTimeline(g.rep, +e.target.value);
});

/* сравнение предметов с другими игроками на этом герое */
async function fillItems(r) {
  const still = () => viewing === r.match_id || viewing == null;
  try {
    await loadItems();
    if (!on("items")) return;
    if (r.mode !== 23 && on("itemcmp")) for (const i of r.items.slice(0, 4)) {
      let d = null;
      try { d = await itemTiming(r.hero, i.k); } catch (e) { if (e.code === "rate") break; }
      if (!still()) return;
      const row = document.querySelector(`#itemBox .irow[data-ik="${CSS.escape(i.k)}"]`); if (!row) continue;
      const cmp = row.querySelector(".icmp");
      if (!d) { cmp.textContent = "мало данных"; continue; }
      const diff = i.t - d.med;
      const cls = i.t <= d.p25 ? "fast" : diff >= Math.max(120, d.med * 0.2) ? "late" : "ok";
      const bucket = d.b.find(x => i.t <= x.t);
      const wr = bucket && bucket.g >= 15 ? Math.round(bucket.w / bucket.g * 100) : null;
      cmp.className = "icmp " + cls;
      cmp.innerHTML = `${cls === "fast" ? "быстрее большинства" : cls === "late" ? `позже на ${Math.max(1, Math.round(diff / 60))} мин` : "как обычно"}<small>обычно ${mmss(d.med)}, быстрые ${mmss(d.p25)}${wr != null ? ` · с таким таймингом ${wr}% побед` : ""}</small>`;
    }
    if (!on("build")) return;
    const build = await heroBuild(r.hero);
    if (!still() || !build?.length) return;
    const mine = new Set(r.items.map(i => i.k));
    const box = $("buildBox"); if (!box) return;
    const top = build.slice(0, 7);
    const haveTop = top.filter(k => mine.has(k)).length;
    const rare = r.items.filter(i => !build.includes(i.k)).map(i => i.k);
    box.innerHTML = `<p class="hint" style="margin-top:10px">Популярная сборка на ${esc(heroName(r.hero))}:</p>
      <div class="items">${top.map(k => `<span class="${mine.has(k) ? "have" : "miss"}">${itemImg(k, "bimg")}${mine.has(k) ? "✓ " : ""}${esc(itemName(k))}</span>`).join("")}</div>
      ${r.parsed && rare.length ? `<p class="hint" style="margin-top:6px">Редко собирают на этом герое: ${rare.map(k => esc(itemName(k))).join(", ")}. Это нормально, если собрано против врага.</p>` : ""}
      ${r.parsed && r.dur > 1500 && haveTop <= 1 ? `<p class="hint">Из популярных предметов не собрано почти ничего. Сравни свою сборку с гайдами на Stratz.</p>` : ""}`;
  } catch (e) {
    document.querySelectorAll("#itemBox .icmp").forEach(el => { if (el.textContent === "сравниваю…") el.textContent = ""; });
  }
}
/* ручная смена позиции */
async function reanalyze(id, pos) {
  const g = S.games.find(x => String(x.match_id) === String(id));
  try {
    await loadItems();
    const m = lastMatch && String(lastMatch.match_id) === String(id) ? lastMatch : await getJSON(API + "/matches/" + id);
    lastMatch = m;
    const slot = g?.rep?.slot;
    const p = (slot != null && m.players.find(x => x.player_slot === slot)) || (S.account && m.players.find(x => String(x.account_id) === String(S.account)));
    if (!p) { openMatch(id); return; }
    const r = analyze(m, p, pos || null);
    storeGame(r); viewing = r.match_id; renderMatchView();
  } catch (err) { toast(err.code === "rate" ? "OpenDota просит подождать минуту" : "Не получилось обновить разбор"); }
}
$("matchOut").addEventListener("click", e => {
  const b = e.target.closest("[data-setpos]"); if (!b || b.getAttribute("aria-pressed") === "true") return;
  b.closest(".posrow").querySelectorAll("button").forEach(x => x.disabled = true);
  reanalyze(viewing, +b.dataset.setpos).then(() => toast(`Пересчитал разбор для позиции ${b.dataset.setpos}`));
});

/* ---------- привязка аккаунта: у каждого аккаунта свой список игр ---------- */
function switchGames(newId) {
  const old = S.account; newId = newId ? String(newId) : null;
  if (old === newId) return;
  S.gamesBy = S.gamesBy || {};
  if (old) S.gamesBy[old] = S.games.slice(-200);
  S.games = newId ? (S.gamesBy[newId] || []) : [];
  if (newId) delete S.gamesBy[newId];
  S.focus = []; S.done = {}; lastSync = 0;
}
function linkAccount(id, name) {
  switchGames(id);
  S.account = String(id); S.nick = name || null; save();
  if (S.notif && S.notif.on) notifPush(Object.assign({}, S.notif));
  toast(name ? `Привязал: ${name}` : "Аккаунт привязан");
  renderList(); sync(true);
}
async function findPlayers(raw, out, onDirect) {
  const direct = parseAccount(raw);
  if (direct) { out.innerHTML = ""; onDirect(direct); return; }
  const vanity = raw.match(/steamcommunity\.com\/id\/([^/?#]+)/);
  const q = vanity ? vanity[1] : raw;
  out.innerHTML = `<div class="loading">Ищу «${esc(q)}»…</div>`;
  try {
    const list = (await getJSON(`${API}/search?q=${encodeURIComponent(q)}`)).filter(x => x.account_id).slice(0, 8);
    if (!list.length) { out.innerHTML = `<div class="notice">Никого не нашёл. Попробуй точный ник из Steam или ссылку на профиль Dotabuff.</div>`; return; }
    out.innerHTML = `<p class="hint">Выбери себя:</p>` + list.map(x => {
      const last = x.last_match_time ? "последняя игра " + new Date(x.last_match_time).toLocaleDateString("ru-RU", { day: "numeric", month: "short" }) : "игр не видно";
      const av = typeof x.avatarfull === "string" && x.avatarfull.startsWith("https://") ? `<img src="${esc(x.avatarfull)}" alt="" loading="lazy" style="width:40px;height:40px;border-radius:50%">` : `<img alt="" style="width:40px;height:40px;border-radius:50%">`;
      return `<button type="button" class="item" data-acc="${esc(x.account_id)}" data-name="${esc(x.personaname)}">${av}<div><b>${esc(x.personaname)}</b><small>${esc(last)} · ID ${esc(x.account_id)}</small></div><span class="hint">›</span></button>`;
    }).join("");
  } catch (err) { out.innerHTML = `<div class="notice">${err.code === "rate" ? "OpenDota просит подождать минуту." : "Поиск не сработал. Проверь интернет."}</div>`; }
}
$("findForm").addEventListener("submit", e => {
  e.preventDefault();
  const raw = $("findInput").value.trim(); if (raw) findPlayers(raw, $("findOut"), id => linkAccount(id));
});
$("findOut").addEventListener("click", e => { const b = e.target.closest("[data-acc]"); if (b) { $("findOut").innerHTML = ""; $("findInput").value = ""; linkAccount(b.dataset.acc, b.dataset.name); } });

/* ---------- главный экран и автоматический разбор ---------- */
let viewing = null, syncing = false, lastSync = 0, tiltDismissed = false;
const setSync = t => { $("syncText").textContent = t; };
function renderList() {
  const linked = !!S.account;
  $("onboard").hidden = linked; $("syncBar").hidden = !linked;
  const tb = $("tiltBox");
  if (tb) {
    let streak = 0; for (let i = S.games.length - 1; i >= 0 && !S.games[i].win; i--) streak++;
    const last = S.games[S.games.length - 1], recent = last && Date.now() / 1000 - (last.at + (last.dur || 0)) < 3 * 3600;
    tb.hidden = !(on("tilt") && linked && streak >= 2 && recent && !tiltDismissed);
    if (!tb.hidden) tb.querySelector("b").textContent = `${streak} ${streak < 5 ? "поражения" : "поражений"} подряд.`;
  }
  const fb = $("focusBox");
  if (fb) {
    const last10 = S.games.filter(g => g.rep).slice(-10), cnt = {};
    last10.forEach(g => (g.probs || []).filter(p => PROBLEMS[p] && !PROBLEMS[p].hidden).forEach(p => cnt[p] = (cnt[p] || 0) + 1));
    const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
    fb.hidden = !(on("focus") && top && top[1] >= 3 && last10.length >= 5);
    if (!fb.hidden) fb.innerHTML = `<small>Фокус</small><b>${esc(PROBLEMS[top[0]].t)}</b><span class="hint">в ${top[1]} из ${last10.length} последних игр${tipsFor(top[0], mainPos())[0] ? " · " + esc(tipsFor(top[0], mainPos())[0]) : ""}</span>`;
  }
  renderGames();
}
function mainPos() {
  const c = {}; S.games.slice(-10).forEach(g => g.pos && (c[g.pos] = (c[g.pos] || 0) + 1));
  return +(Object.entries(c).sort((a, b) => b[1] - a[1])[0] || [1])[0];
}
function renderMatchView() {
  const g = S.games.find(x => String(x.match_id) === String(viewing));
  if (g?.rep) { renderReport(g.rep); renderAsk(g.rep); }
  else { $("matchOut").innerHTML = `<div class="empty"><span>Выбери игру в списке матчей.</span></div>`; renderAsk(null); }
}
function metaLine(x, withDate) {
  const parts = [];
  if (on("l_pos") && posTag(x)) parts.push(posTag(x));
  if (on("l_type") && gType(x)) parts.push(TYPES[gType(x)]);
  if (withDate) parts.push(new Date(x.at * 1000).toLocaleDateString("ru-RU", { day: "numeric", month: "short" }));
  if (on("l_kda")) parts.push(`${x.k}/${x.d}/${x.a}`);
  if (on("l_prob")) parts.push(firstProb(x) ? PROBLEMS[firstProb(x)].t.toLowerCase() : "без явных ошибок");
  return parts.map(esc).join(" · ");
}
function firstProb(g) { return (g.probs || []).find(p => PROBLEMS[p] && !PROBLEMS[p].hidden); }
function openStored(id) {
  const g = S.games.find(x => String(x.match_id) === String(id));
  if (!g?.rep) { openMatch(id); return; }
  viewing = g.match_id;
  if ($("tab-match").hidden) show("match");
  else { history.replaceState({ v: "match", id: viewing }, ""); renderMatchView(); window.scrollTo(0, 0); }
}
$("syncBtn").addEventListener("click", () => sync(true));

/* сверка: в списке только игры этого аккаунта (по полному списку его матчей в OpenDota) и матчи, разобранные по ссылке */
let verifiedAt = 0, verifiedAcc = null;
async function untangle() {
  if (!S.account || (verifiedAcc === S.account && Date.now() - verifiedAt < 10 * 60e3)) return;
  const acc = S.account;
  try {
    const mine = new Set((await getJSON(`${API}/players/${acc}/matches?limit=2000&project=start_time`)).map(x => x.match_id));
    if (!mine.size || S.account !== acc) return;
    verifiedAt = Date.now(); verifiedAcc = acc;
    const other = [];
    S.games = S.games.filter(g => { if (g.link || mine.has(g.match_id)) { if (!g.link) g.acc = acc; return true; } other.push(g); return false; });
    if (other.length) { S.gamesBy = S.gamesBy || {}; S.gamesBy._other = (S.gamesBy._other || []).concat(other).slice(-120); save(); refreshList(); toast(`Убрал из списка чужие игры: ${other.length}`); }
    else save();
  } catch (e) {}
}
async function sync(force) {
  if (!S.account || syncing) return;
  await untangle();
  if (!force && Date.now() - lastSync < 90000) return;
  syncing = true; $("syncBtn").disabled = true; setSync("Проверяю новые игры…");
  const acc = S.account;   // если аккаунт сменят во время разбора — останавливаемся
  try {
    await loadHeroes(); await loadItems();
    const list = await getJSON(`${API}/players/${acc}/recentMatches`);
    if (S.account !== acc) return;
    if (!list.length) { setSync("Игр не видно. Включи в Dota «Публичные данные матчей» и сыграй матч."); return; }
    const now = Date.now() / 1000;
    let patched = false;
    for (const x of list) { const g = S.games.find(y => y.match_id === x.match_id); if (g && g.mode == null) { g.lobby = x.lobby_type; g.mode = x.game_mode; if (g.rep) { g.rep.lobby = x.lobby_type; g.rep.mode = x.game_mode; } patched = true; } }
    if (patched) { save(); refreshList(); }
    const todo = list.filter(x => { const g = S.games.find(y => y.match_id === x.match_id); return !g || !g.rep || g.v !== ANALYSIS_V || (!g.parsed && now - x.start_time < 2 * 86400); }).slice(0, 10);
    let n = 0, fresh = 0;
    for (const x of todo) {
      n++; setSync(`Разбираю игры: ${n} из ${todo.length}…`);
      try {
        const m = await getJSON(API + "/matches/" + x.match_id);
        if (S.account !== acc) break;
        const p = m.players?.find(pp => String(pp.account_id) === String(acc)) || m.players?.find(pp => pp.player_slot === x.player_slot);
        if (p) {
          const old = S.games.find(g => g.match_id === x.match_id && g.rep);
          const had = !!old;
          const r = analyze(m, p, old?.posManual ? old.pos : null); storeGame(r, acc); if (!had) fresh++;
          if (n === 1) refreshList();
          S.requested = S.requested || [];
          if (!r.parsed && now - x.start_time < 2 * 86400 && !S.requested.includes(x.match_id)) { S.requested = S.requested.concat(x.match_id).slice(-60); save(); fetch(API + "/request/" + x.match_id, { method: "POST" }).catch(() => {}); }
        }
      } catch (err) { if (err.code === "rate") { setSync("OpenDota просит подождать минуту, остальное разберу позже."); break; } }
      if (n < todo.length) await new Promise(res => setTimeout(res, 1600));
    }
    /* тихая дозагрузка: по 5 старых игр за раз переразбираем новой версией анализа */
    if (todo.length < 10 && !$("syncText").textContent.startsWith("OpenDota")) {
      const old = S.games.filter(g => g.rep && g.v !== ANALYSIS_V && !g.link && g.rep.slot != null && !todo.some(x => x.match_id === g.match_id)).slice(-5);
      for (const g of old) {
        if (S.account !== acc) break;
        await new Promise(res => setTimeout(res, 1600));
        try {
          const m = await getJSON(API + "/matches/" + g.match_id);
          const p = m.players?.find(pp => String(pp.account_id) === String(acc)) || m.players?.find(pp => pp.player_slot === g.rep.slot);
          if (p && S.account === acc) storeGame(analyze(m, p, g.posManual ? g.pos : null), acc);
        } catch (err) { break; }
      }
    }
    lastSync = Date.now();
    const waiting = S.games.filter(g => !g.parsed && now - g.at < 2 * 86400).length;
    if (!$("syncText").textContent.startsWith("OpenDota"))
      setSync((fresh ? `Новых игр разобрано: ${fresh}.` : "Новых игр нет.") + (waiting ? ` ${waiting} ждут подробных данных — обновлю позже.` : " Всё разобрано."));
    refreshList();
    if (todo.length === 10 && list.length > 10) setTimeout(() => sync(true), 20000);
  } catch (err) {
    setSync(err.code === "rate" ? "OpenDota просит подождать минуту." : err.code === "notfound" ? "Профиль не найден. Проверь привязку в «Профиле»." : "Не получилось проверить игры. Проверь интернет.");
  } finally { syncing = false; $("syncBtn").disabled = false; if (S.account && S.account !== acc) setTimeout(() => sync(true), 0); }
}
const refreshList = () => { if (!$("tab-games").hidden) renderList(); };
document.addEventListener("visibilitychange", () => { if (!document.hidden && !$("tab-games").hidden) sync(); });

$("tiltX").addEventListener("click", () => { tiltDismissed = true; $("tiltBox").hidden = true; });

/* ---------- прогресс ---------- */
const MEDALS = ["", "Рекрут", "Страж", "Рыцарь", "Герой", "Легенда", "Властелин", "Божество", "Титан"];
async function cached(key, ttl, fn) {
  const c = IC[key]; if (c && Date.now() - c.ts < ttl) return c.d;
  const d = await fn(); IC[key] = { ts: Date.now(), d }; icSave(); return d;
}
function spark(vals, opts = {}) {
  const v = vals.filter(Number.isFinite); if (v.length < 2) return "";
  const W = 120, H = 34, P = 3, lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  const pts = v.map((x, i) => `${(P + (W - 2 * P) * i / (v.length - 1)).toFixed(1)},${(H - P - (H - 2 * P) * (x - lo) / span).toFixed(1)}`);
  const [lx, ly] = pts[pts.length - 1].split(",");
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" aria-hidden="true"><polyline points="${pts.join(" ")}"/><circle cx="${lx}" cy="${ly}" r="2.6"/></svg>`;
}
let progToken = 0;
/* активность по месяцам: календарь одного месяца, листается стрелками */
let heatMonth = 0, heatData = [];
function heatMonthHTML(M, off) {
  const now = new Date(), first = new Date(now.getFullYear(), now.getMonth() + off, 1), days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const byDay = {}; M.forEach(m => { const d = new Date(m.t * 1000); d.setHours(0, 0, 0, 0); const k = d.getTime(); const c = byDay[k] || (byDay[k] = { n: 0, w: 0 }); c.n++; if (m.w) c.w++; });
  const oldest = M.length ? Math.min(...M.map(m => m.t)) * 1000 : Date.now();
  const canPrev = first.getTime() > oldest, canNext = off < 0;
  const lead = (first.getDay() + 6) % 7, cells = [];
  for (let i = 0; i < lead; i++) cells.push(`<i class="hc off"></i>`);
  let total = 0, wins = 0, active = 0;
  for (let d = 1; d <= days; d++) {
    const day = new Date(first.getFullYear(), first.getMonth(), d);
    if (day > today) { cells.push(`<i class="hc fut"><span>${d}</span></i>`); continue; }
    const c = byDay[day.getTime()] || { n: 0, w: 0 }; total += c.n; wins += c.w; if (c.n) active++;
    const lvl = c.n === 0 ? 0 : c.n === 1 ? 1 : c.n <= 3 ? 2 : c.n <= 5 ? 3 : 4;
    cells.push(`<button type="button" class="hc v${lvl}${c.n && c.w * 2 < c.n ? " neg" : ""}${day.getTime() === today.getTime() ? " today" : ""}" data-day="${day.getTime()}" data-n="${c.n}" data-w="${c.w}" aria-label="${d}: ${c.n} игр"><span>${d}</span></button>`);
  }
  const title = first.toLocaleDateString("ru-RU", { month: "long", year: first.getFullYear() === now.getFullYear() ? undefined : "numeric" });
  return `<div class="pheathead"><small class="sect-t">Активность</small>
      <div class="hmonth"><button type="button" class="icon" data-hm="-1" ${canPrev ? "" : "disabled"} aria-label="Предыдущий месяц">‹</button><b>${esc(title)}</b><button type="button" class="icon" data-hm="1" ${canNext ? "" : "disabled"} aria-label="Следующий месяц">›</button></div></div>
    <div class="hcal"><div class="hwd hint"><span>Пн</span><span>Вт</span><span>Ср</span><span>Чт</span><span>Пт</span><span>Сб</span><span>Вс</span></div><div class="hcells">${cells.join("")}</div></div>
    <div class="hfoot"><span class="hint" id="heatInfo">${total ? `${plural(total, "игра", "игры", "игр")} · <b class="${wins * 2 < total ? "down" : "up"}">${wins}–${total - wins}</b> · ${plural(active, "день", "дня", "дней")}` : "В этом месяце игр нет"}</span><span class="hlegend hint"><i class="hc v3"></i>в плюс<i class="hc v3 neg"></i>в минус</span></div>`;
}
async function renderProgress() {
  const out = $("progOut"), tok = ++progToken;
  const G = S.games.filter(g => g.rep), last = G.slice(-20), mp = mainPos();
  const sec = (title, body, sum) => fold("p-" + title, title, sum || "", body);
  const gnum = g => { const x = gradeOf(g.rep); return x ? GN[x] : null; }, gl = v => ["F", "D", "C", "B", "A"][Math.max(0, Math.min(4, Math.round(v)))];
  const f0 = v => String(Math.round(v)), f1 = v => (Math.round(v * 10) / 10).toString().replace(".", ",");
  const parts = {};
  const ORDER = ["profile", "form", "heat", "stats", "week", "trends", "mistakes", "roles", "heroes", "records", "badges", "time"];
  const draw = () => {
    if (tok !== progToken) return;
    const top = ["profile", "form", "heat", "stats", "week"].map(k => parts[k] || "").join("");
    const folds = ORDER.slice(5).map(k => parts[k] || "").join("");
    out.innerHTML = (top + (folds ? `<div class="folds pfolds">${folds}</div>` : "")) || `<div class="empty"><b>Пока нечего показать</b><span>Привяжи аккаунт во вкладке «Матчи» — здесь появятся твоя форма, тренды, рекорды и достижения.</span></div>`;
  };

  /* форма: оценка по последним 20 играм (формула не показывается) */
  const formScore = list => {
    if (list.length < 3) return null;
    const wsum = list.reduce((a, _, i) => a + (i + 1), 0), w = (f) => list.reduce((a, g, i) => a + f(g) * (i + 1), 0) / wsum;
    const win = w(g => g.win ? 1 : 0), grade = w(g => { const v = gnum(g); return v == null ? 2 : v; }) / 4;
    const kda = Math.min(6, w(g => (g.k + g.a) / Math.max(1, g.d))) / 6, alive = 1 - Math.min(12, w(g => g.d)) / 12;
    const last5 = list.slice(-5), hot = last5.filter(g => g.win).length / last5.length;
    return 0.34 * win + 0.3 * grade + 0.14 * kda + 0.1 * alive + 0.12 * hot;
  };
  const scoreLetter = v => v >= 0.72 ? "A" : v >= 0.6 ? "B" : v >= 0.48 ? "C" : v >= 0.36 ? "D" : "F";
  if (on("p_form") && last.length >= 3) {
    const now = formScore(last), prevList = G.slice(-30, -10), prev = prevList.length >= 8 ? formScore(prevList) : null;
    const L = scoreLetter(now);
    const trend = prev == null ? "" : now - prev > 0.04 ? `<span class="up">↑ лучше, чем раньше</span>` : now - prev < -0.04 ? `<span class="down">↓ хуже, чем раньше</span>` : `<span class="hint">стабильно</span>`;
    parts.form = `<section class="pform"><small class="sect-t">Форма</small><div class="pformg">${gradeHTML(L, "huge")}<div><b>${({ A: "Отличная", B: "Хорошая", C: "Средняя", D: "Слабая", F: "Плохая" })[L]}</b>${trend}<small class="hint">по последним ${last.length} играм</small></div></div></section>`;
  }
  /* главные цифры */
  if (on("p_form") && last.length >= 3) {
    const wr = Math.round(last.filter(g => g.win).length / last.length * 100);
    const kda = avgOf(last, g => (g.k + g.a) / Math.max(1, g.d));
    const sup = mp >= 4, third = sup ? avgOf(last.filter(g => g.pos >= 4), g => g.obs) : avgOf(last.filter(g => g.pos <= 3), g => g.lh10);
    parts.stats = `<section class="pstats"><div><b class="num">${wr}%</b><span>побед</span></div><div><b class="num">${kda == null ? "—" : f1(kda)}</b><span>KDA</span></div><div><b class="num">${third == null ? "—" : sup ? f1(third) : f0(third)}</b><span>${sup ? "обсерверов" : "доб. к 10:00"}</span></div><div><b class="num">${f1(avgOf(last, g => g.d) || 0)}</b><span>смертей</span></div></section>`;
  }
  /* тренды */
  if (on("p_trends") && G.length >= 4) {
    const roll = last.map((g, i) => { const w = last.slice(Math.max(0, i - 4), i + 1); return Math.round(w.filter(x => x.win).length / w.length * 100); });
    const half = (vals, better) => {
      const v = vals.filter(Number.isFinite); if (v.length < 4) return null;
      const n = Math.floor(v.length / 2), av = x => x.reduce((p, c) => p + c, 0) / x.length, A = av(v.slice(0, n)), Bv = av(v.slice(-n)), d = Bv - A;
      return { now: Bv, cls: Math.abs(d) < Math.max(0.5, Math.abs(A) * 0.05) ? "" : (better === "up" ? d > 0 : d < 0) ? "up" : "down" };
    };
    const tr = (label, vals, better, fmt) => { const h = half(vals, better); if (!h) return ""; return `<div class="trow"><div><span>${esc(label)}</span><b class="num">${fmt(h.now)}</b><small class="${h.cls}">${h.cls ? (h.cls === "up" ? "лучше" : "хуже") + ", чем раньше" : "без изменений"}</small></div>${spark(vals)}</div>`; };
    const body = tr("винрейт, %", roll, "up", f0) + tr("оценка", last.map(gnum), "up", gl) + tr("добивания к 10:00", last.map(g => g.lh10), "up", f0) + tr("смерти за игру", last.map(g => g.d), "down", f1) + tr("GPM", last.map(g => g.gpm), "up", f0);
    const ups = (body.match(/class="up"/g) || []).length, downs = (body.match(/class="down"/g) || []).length;
    parts.trends = sec("Тренды", body, ups > downs ? `<span class="up">растёшь</span>` : downs > ups ? `<span class="down">просел</span>` : "ровно");
  }
  /* частые ошибки */
  if (on("p_mistakes") && last.length >= 5) {
    const cnt = {}; last.forEach(g => (g.probs || []).filter(p => PROBLEMS[p] && !PROBLEMS[p].hidden).forEach(p => cnt[p] = (cnt[p] || 0) + 1));
    const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 5);
    if (top.length) parts.mistakes = sec("Частые ошибки", top.map(([id, c]) => `<div class="mrow"><div class="mtop"><span>${esc(PROBLEMS[id].t)}</span><b class="num">${c} из ${last.length}</b></div><i class="mbar" style="--w:${Math.round(c / last.length * 100)}%"></i>${tipsFor(id, mp)[0] ? `<small class="hint">${esc(tipsFor(id, mp)[0])}</small>` : ""}</div>`).join(""), esc(PROBLEMS[top[0][0]].t.toLowerCase()));
  }
  /* роли */
  if (on("p_roles") && G.length >= 4) {
    const by = {}; G.forEach(g => { if (!g.pos) return; const p = by[g.pos] || (by[g.pos] = { n: 0, w: 0, gr: [] }); p.n++; if (g.win) p.w++; const v = gnum(g); if (v != null) p.gr.push(v); });
    const tot = Object.values(by).reduce((a, b) => a + b.n, 0);
    if (tot) {
      const rows = [1, 2, 3, 4, 5].map(p => { const v = by[p]; if (!v) return `<div class="rrow off"><span class="rpos">${p}</span><span>${esc(ROLES[p])}</span><i class="rbar"><i style="--w:0%"></i></i><small class="hint">—</small></div>`;
        const ga = v.gr.length ? gl(v.gr.reduce((a, b) => a + b, 0) / v.gr.length) : null;
        return `<div class="rrow"><span class="rpos">${p}</span><span>${esc(ROLES[p])}</span><i class="rbar"><i style="--w:${Math.round(v.n / tot * 100)}%"></i></i><small class="num">${v.w}–${v.n - v.w}${ga ? " " + gradeHTML(ga) : ""}</small></div>`; }).join("");
      const fav = Object.entries(by).sort((a, b) => b[1].n - a[1].n)[0];
      parts.roles = sec("Роли", rows, `чаще всего — ${ROLES[fav[0]].toLowerCase()}`);
    }
  }
  /* рекорды */
  if (on("p_records") && G.length >= 3) {
    const best = f => G.reduce((b, g) => { const v = f(g); return v == null || !Number.isFinite(v) ? b : !b || v > b.v ? { g, v } : b; }, null);
    const kda = best(g => (g.k + g.a) / Math.max(1, g.d)), lh = best(g => g.lh10), gpm = best(g => g.gpm), nw = best(g => g.rep?.nw), kills = best(g => g.k), hd = best(g => g.rep?.hd);
    const rec = (label, b, fmt) => b ? `<button type="button" class="rec" data-open="${b.g.match_id}">${heroImg(b.g.hero)}<span><small>${esc(label)}</small><b class="num">${fmt(b.v)}</b></span></button>` : "";
    parts.records = sec("Рекорды", `<div class="recs">${rec("лучший KDA", kda, v => f1(v))}${rec("убийств", kills, f0)}${rec("доб. к 10:00", lh, f0)}${rec("GPM", gpm, f0)}${rec("нетворс", nw, v => (v / 1000).toFixed(1) + "k")}${rec("урон по героям", hd, v => (v / 1000).toFixed(1) + "k")}</div>`, kda ? `KDA ${f1(kda.v)}` : "");
  }
  /* достижения */
  if (BADGES_ON && on("p_badges") && G.length >= 1) {
    const cnt = f => G.filter(f).length;
    let bestStreak = 0, cur = 0; G.forEach(g => { cur = g.win ? cur + 1 : 0; bestStreak = Math.max(bestStreak, cur); });
    const B = [
      ["0", "Чистая линия", "ни одной смерти до 10:00", cnt(g => g.rep?.tl && g.rep.tl.dt.filter(t => t < 600).length === 0 && g.rep.parsed), [1, 5, 15]],
      ["60", "Фермер", "60+ добиваний к 10:00", cnt(g => g.lh10 >= 60), [1, 5, 15]],
      ["A", "Отличник", "игра с оценкой A", cnt(g => gradeOf(g.rep) === "A"), [1, 5, 15]],
      ["≤2", "Неубиваемый", "не больше 2 смертей в игре дольше 25 минут", cnt(g => g.d <= 2 && g.dur > 1500), [1, 5, 15]],
      ["3W", "На волне", "победы подряд (лучшая серия)", bestStreak, [3, 5, 8]],
      ["15", "Глаза команды", "15+ обсерверов за игру", cnt(g => g.obs >= 15), [1, 3, 10]],
      ["5k", "Камбэк", "победа после отставания команды на 5000+ золота", cnt(g => g.win && g.rep?.tl?.adv && Math.min(...g.rep.tl.adv) <= -5000), [1, 3, 5]],
      ["10", "Машина", "10+ убийств и не больше 3 смертей", cnt(g => g.k >= 10 && g.d <= 3), [1, 3, 10]]
    ];
    const got = B.filter(b => b[3] >= b[4][0]).length;
    parts.badges = sec("Достижения", `<div class="badges">${B.map(([ic, name, desc, n, tiers]) => {
      const lvl = tiers.filter(t => n >= t).length, next = tiers.find(t => n < t);
      return `<div class="badge${lvl ? " got l" + lvl : ""}"><i>${esc(ic)}</i><b>${esc(name)}</b><small>${esc(desc)}</small><span class="hint num">${next ? `${n} / ${next}` : `${n} · максимум`}</span></div>`;
    }).join("")}</div>`, `${got} из ${B.length}`);
  }
  const heatHTML = M => { heatData = M; return `<section class="pheat" id="pheat">${heatMonthHTML(M, heatMonth)}</section>`; };
  if (on("p_activity") && G.length) parts.heat = heatHTML(G.map(g => ({ t: g.at, w: g.win })));
  draw();
  if (!S.account) return;

  try {
    await loadHeroes();
    const id = S.account;
    const [prof, wl, heroes, matches] = await Promise.all([
      on("p_profile") ? cached("pr" + id, 6 * 3600e3, () => getJSON(`${API}/players/${id}`)) : null,
      on("p_profile") ? cached("wl" + id, 6 * 3600e3, () => getJSON(`${API}/players/${id}/wl`)) : null,
      on("p_heroes") ? cached("ph" + id, 6 * 3600e3, () => getJSON(`${API}/players/${id}/heroes`).then(l => (l || []).slice(0, 8))) : null,
      (on("p_streak") || on("p_time") || on("p_activity")) ? cached("pm2" + id, 20 * 60e3, () => getJSON(`${API}/players/${id}/matches?limit=500`).then(l => (l || []).map(x => ({ t: x.start_time, w: (x.player_slot < 128) === x.radiant_win, h: x.hero_id })))) : null
    ]);
    if (tok !== progToken) return;
    if (prof) {
      const rt = prof.rank_tier, tier = rt ? Math.floor(rt / 10) : 0, star = rt ? rt % 10 : 0;
      const medal = rt ? MEDALS[tier] + (star && tier < 8 ? " " + star : "") : "Без ранга";
      const RI = "https://www.opendota.com/assets/images/dota2/rank_icons/";
      const medalImg = tier ? `<span class="medal"><img src="${RI}rank_icon_${tier}.png" alt="" onerror="this.parentNode.remove()">${star && tier < 8 ? `<img src="${RI}rank_star_${star}.png" alt="">` : ""}</span>` : "";
      const av = typeof prof.profile?.avatarfull === "string" && prof.profile.avatarfull.startsWith("https://") ? `<img class="ava" src="${esc(prof.profile.avatarfull)}" alt="">` : "";
      const tot = wl ? wl.win + wl.lose : 0;
      parts.profile = `<section class="pprof">${av}<div><b>${esc(prof.profile?.personaname || S.nick || "Игрок")}</b><span class="hint">${esc(medal)}${tot ? ` · ${tot} игр · ${Math.round(wl.win / tot * 100)}%` : ""}</span></div>${medalImg}</section>`;
    }
    if (matches?.length) {
      const now = Date.now() / 1000;
      if (on("p_streak")) {
        let n = 0; const first = matches[0].w; for (const m of matches) { if (m.w === first) n++; else break; }
        const today = matches.filter(m => new Date(m.t * 1000).toDateString() === new Date().toDateString()), tw = today.filter(m => m.w).length;
        const week = matches.filter(m => now - m.t < 7 * 86400), ww = week.filter(m => m.w).length;
        const pweek = matches.filter(m => now - m.t >= 7 * 86400 && now - m.t < 14 * 86400), pw = pweek.filter(m => m.w).length;
        const wrNow = week.length ? ww / week.length : null, wrPrev = pweek.length ? pw / pweek.length : null;
        const arrow = wrNow == null || wrPrev == null ? "" : wrNow - wrPrev > 0.05 ? ` <small class="up">↑</small>` : wrNow - wrPrev < -0.05 ? ` <small class="down">↓</small>` : "";
        parts.week = `<section class="pstreak"><div><b class="num ${first ? "up" : "down"}">${n}</b><span>${first ? (n === 1 ? "победа" : "побед") : (n === 1 ? "поражение" : "поражений")} подряд</span></div><div><b class="num">${tw}–${today.length - tw}</b><span>сегодня</span></div><div><b class="num">${ww}–${week.length - ww}${arrow}</b><span>за неделю</span></div></section>`;
      }
      if (on("p_time")) {
        const p4 = [["Утро", 6, 12], ["День", 12, 18], ["Вечер", 18, 24], ["Ночь", 0, 6]].map(([n, a, b]) => { const l = matches.filter(m => { const h = new Date(m.t * 1000).getHours(); return h >= a && h < b; }); return { n, g: l.length, wr: l.length ? Math.round(l.filter(m => m.w).length / l.length * 100) : null }; });
        const bestP = p4.filter(x => x.g >= 5).sort((a, b) => b.wr - a.wr)[0];
        const sorted = matches.slice().sort((a, b) => a.t - b.t); let idx = 0; const e2 = [], l3 = [];
        sorted.forEach((m, i) => { idx = i && m.t - sorted[i - 1].t < 5400 ? idx + 1 : 1; (idx <= 2 ? e2 : l3).push(m); });
        const sess = l3.length >= 8 ? `<p class="hint">Первые 2 игры за вечер: ${Math.round(e2.filter(m => m.w).length / e2.length * 100)}% побед. Третья и дальше: <b>${Math.round(l3.filter(m => m.w).length / l3.length * 100)}%</b>.</p>` : "";
        parts.time = sec("Когда ты играешь лучше", `<div class="tparts">${p4.map(x => `<div class="${bestP && x.n === bestP.n ? "best" : ""}"><span>${x.n}</span><b class="num">${x.wr == null ? "—" : x.wr + "%"}</b><small class="hint">${x.g} игр</small><i style="--w:${x.wr || 0}%"></i></div>`).join("")}</div>${sess}`, bestP ? `${bestP.n.toLowerCase()} · ${bestP.wr}%` : "");
      }
      if (on("p_activity")) parts.heat = heatHTML(matches);
    }
    if (heroes?.length) {
      parts.heroes = sec("Лучшие герои", `<div class="hlist">${heroes.map(h => { const wr = h.games ? Math.round(h.win / h.games * 100) : 0; return `<div class="hrow">${heroImg(h.hero_id)}<span>${esc(heroName(h.hero_id))}</span><small class="hint num">${h.games}</small><b class="num ${wr >= 52 ? "up" : wr < 48 ? "down" : ""}">${wr}%</b><i class="hwr" style="--w:${wr}%"></i></div>`; }).join("")}</div>`, `<span class="minis">${heroes.slice(0, 3).map(h => heroImg(h.hero_id)).join("")}</span>`);
    }
    draw();
  } catch (e) {
    if (tok === progToken) { draw(); if (e.code === "rate") toast("OpenDota просит подождать минуту"); }
  }
}
$("progOut").addEventListener("click", e => {
  const hm = e.target.closest("[data-hm]");
  if (hm) { heatMonth = Math.min(0, heatMonth + +hm.dataset.hm); const box = $("pheat"); if (box) box.innerHTML = heatMonthHTML(heatData, heatMonth); return; }
  const h = e.target.closest("[data-day]");
  if (h) {
    document.querySelectorAll("#progOut .hc.sel").forEach(x => x.classList.remove("sel")); h.classList.add("sel");
    const n = +h.dataset.n, w = +h.dataset.w, d = new Date(+h.dataset.day).toLocaleDateString("ru-RU", { day: "numeric", month: "long", weekday: "short" });
    $("heatInfo").innerHTML = n ? `${esc(d)}: ${plural(n, "игра", "игры", "игр")}, <b class="${w * 2 < n ? "down" : "up"}">${w}–${n - w}</b>` : `${esc(d)}: без игр`;
    return;
  }
  const b = e.target.closest("[data-open]"); if (b) openStored(b.dataset.open);
});

/* ---------- матчи ---------- */
function renderGames() {
  const g = byFilter(S.games).slice().reverse();
  $("gamesFilter").innerHTML = S.games.length && on("filters") ? filterFold() : "";
  if (S.games.length && !g.length) { $("summary").innerHTML = ""; $("games").innerHTML = `<div class="empty"><span>Игр с такими фильтрами пока нет.</span></div>`; return; }
  if (!g.length) { $("summary").innerHTML = ""; $("games").innerHTML = `<div class="empty"><b>Пока пусто</b><span>Привяжи аккаунт выше или разбери матч по ссылке внизу.</span></div>`; return; }
  const last = byFilter(S.games).slice(-20);
  const avg = f => { const v = last.map(f).filter(Number.isFinite); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const wr = Math.round(last.filter(x => x.win).length / last.length * 100);
  const supView = S.pos === "4" || S.pos === "5";
  const lh = avg(x => x.lh10), d = avg(x => x.d), ob = avg(x => x.obs);
  const cnt = {}; last.forEach(x => (x.probs || []).filter(p => PROBLEMS[p] && !PROBLEMS[p].hidden).forEach(p => cnt[p] = (cnt[p] || 0) + 1));
  const rep = Object.entries(cnt).filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3);
  $("summary").innerHTML = !on("s_summary") ? "" : fold("summary", "Сводка", `${wr}% побед · ${plural(last.length, "игра", "игры", "игр")}`, `
    <div class="sumgrid">
      <div class="kpi"><b>${wr}%</b><span>побед</span></div>
      ${supView ? `<div class="kpi"><b>${ob == null ? "—" : ob.toFixed(1)}</b><span>обсерверов</span></div>` : `<div class="kpi"><b>${lh == null ? "—" : Math.round(lh)}</b><span>доб. к 10:00</span></div>`}
      <div class="kpi ${d != null && d > 7 ? "bad" : ""}"><b>${d == null ? "—" : d.toFixed(1)}</b><span>смертей</span></div>
    </div>
    ${on("s_repeat") && rep.length ? `<div class="prob"><h3>Повторяется</h3>${rep.map(([id, c]) => `<p>${esc(PROBLEMS[id].t)} — в ${c} из ${last.length} игр</p>`).join("")}</div>` : ""}`);
  $("games").innerHTML = g.map(x => `<button type="button" class="item" data-mid="${x.match_id}">${heroImg(x.hero)}<div><b>${esc(heroName(x.hero))}</b><small class="num">${metaLine(x, true)}</small></div><span class="lr">${on("grade") ? gradeHTML(gradeOf(x.rep)) : ""}<i class="wlr ${x.win ? "w" : "l"}" title="${x.win ? "Победа" : "Поражение"}">${x.win ? "W" : "L"}</i></span></button>`).join("");
}
$("games").addEventListener("click", e => { const b = e.target.closest("[data-mid]"); if (b) openStored(b.dataset.mid); });

/* ================= ПОМОЩНИК =================
   Отвечает по твоим же играм, без нейросети: распознаёт тему вопроса и считает ответ по данным. */
const GN = { A: 4, B: 3, C: 2, D: 1, F: 0 };
let askReport = null;
function askChips(r) {
  const c = [];
  if (r) c.push(r.win ? "Почему я выиграл эту игру?" : "Почему я проиграл эту игру?", "Что делать в следующей игре?");
  if (r && r.items?.length) c.push("Нормально ли я собрал предметы?");
  c.push("Почему я проигрываю?", "Какого героя мне брать?", "Как поднять добивания?", "Почему я часто умираю?", "Во сколько мне лучше играть?", "Что изменилось за неделю?");
  return c;
}
function renderAsk(r) {
  const box = $("ask"); askReport = r;
  if (!on("assistant")) { box.innerHTML = ""; return; }
  box.innerHTML = `<div class="sect-t">Помощник</div>
    <div class="chat" id="chatLog"><div class="msg bot">Выбери вопрос — я отвечу по твоим играм.</div></div>
    <div class="qchips" id="qchips">${askChips(r).map(q => `<button type="button" class="qchip" data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div>`;
}
$("ask").addEventListener("click", e => { const b = e.target.closest("[data-q]"); if (!b || b.disabled) return; b.disabled = true; b.classList.add("used"); askQ(b.dataset.q); });
function askQ(q) {
  const log = $("chatLog"); if (!log) return;
  log.insertAdjacentHTML("beforeend", `<div class="msg me">${esc(q)}</div><div class="msg bot typing"><i></i><i></i><i></i></div>`);
  log.lastElementChild.scrollIntoView({ block: "nearest", behavior: "smooth" });
  setTimeout(() => {
    let html; try { html = answer(q, askReport); } catch (e) { html = "Не получилось посчитать ответ. Попробуй другой вопрос."; }
    const t = log.querySelector(".typing"); if (t) { t.classList.remove("typing"); t.innerHTML = html; t.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  }, 450);
}
const avgOf = (arr, f) => { const v = arr.map(f).filter(Number.isFinite); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const r1 = v => (Math.round(v * 10) / 10).toString().replace(".", ",");
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const B = s => `<b>${esc(s)}</b>`;
function answer(q, r) {
  q = q.toLowerCase().replace(/ё/g, "е");
  const G = S.games.filter(g => g.rep), last = G.slice(-20), mp = mainPos();
  const need = n => G.length < n ? `Мне нужно хотя бы ${n} разобранные игры, а пока их ${G.length}. Привяжи аккаунт или разбери ещё пару матчей.` : null;
  const heroHit = Object.entries(HEROES).find(([, h]) => h.n.length > 3 && q.includes(h.n.toLowerCase()));
  if (/^(привет|здаров|хай|hello|hi)\b/.test(q)) return "Привет! Я считаю ответы по твоим играм. Спроси, например, почему ты проигрываешь или какого героя брать.";
  if (heroHit) return heroAns(+heroHit[0], G);
  if (r && /(эт(у|ой|а|от) (игр|матч|катк))|почему (я )?(проиграл|выиграл|слил)\b/.test(q)) return thisGameAns(r, G);
  if (/следующ|что делать|как (мне )?(улучш|стать лучше|расти|апнуть)|совет/.test(q)) return nextAns(r, G);
  if (/предмет|сборк|айтем|тайминг|bkb|бкб|закуп/.test(q)) return itemsAns(r);
  if (/проигр|слива|не расту|не апа|луз|минус/.test(q)) return need(5) || loseAns(last);
  if (/добив|ласт|фарм|gpm|золот|крип/.test(q)) return need(3) || lhAns(G, mp);
  if (/умира|смерт|фид|умер|дохн/.test(q)) return need(3) || deathAns(G);
  if (/вард|обзор|сентри|деварж|дьюард/.test(q)) return need(3) || wardAns(G);
  if (/геро|кого брать|кем игра|пик|пул/.test(q)) return need(3) || heroPickAns(G);
  if (/врем|когда|во сколько|ноч|утр|вечер|сесси|подряд игр/.test(q)) return timeAns(G);
  if (/недел|измени|прогресс|тренд|лучше стал|хуже стал|динамик/.test(q)) return need(6) || trendAns(last);
  if (/тильт|перерыв|сколько игр|остановит|устал/.test(q)) return tiltAns();
  if (/позици|роль|мид|керри|оффлейн|офлейн|саппорт|сапорт/.test(q)) return need(4) || posAns(G);
  if (/ммр|mmr|ранг|звани|медал/.test(q)) return rankAns();
  return `Пока я понимаю вопросы о твоих играх: ${B("героях")}, ${B("добиваниях")}, ${B("смертях")}, ${B("предметах")}, ${B("вардах")}, ${B("времени игры")}, ${B("позициях")} и ${B("прогрессе")}. Можно назвать героя по-английски — например, «как я играю на Riki?». Или нажми вопрос ниже.`;
}
function thisGameAns(r, G) {
  const probs = (r.top || []).filter(p => !PROBLEMS[p.id]?.hidden);
  let t = `${r.win ? "Ты выиграл" : "Ты проиграл"} на ${B(heroName(r.hero))} (поз. ${r.pos}), оценка — ${B(gradeOf(r) || "—")}. `;
  if (!probs.length) t += r.win ? "Явных ошибок я не нашёл — хорошая игра." : "Явных личных ошибок нет: похоже, игру решила команда или драфт.";
  else t += `Главное: ${B(probs[0].t.toLowerCase())} — ${esc(probs[0].why)}`;
  if (probs.length > 1) t += `<br>Ещё: ${probs.slice(1).map(p => esc(p.t.toLowerCase())).join(", ")}.`;
  if (r.goods?.length) t += `<br>Хорошо было: ${esc(r.goods[0])}`;
  const same = G.filter(g => g.hero === r.hero && g.match_id !== r.match_id);
  if (same.length >= 2) { const d = avgOf(same, g => g.d); if (d != null && r.d > d + 2) t += `<br>Смертей больше, чем обычно у тебя на этом герое (${r.d} против ${r1(d)}).`; }
  return t;
}
function nextAns(r, G) {
  const parts = [];
  let streak = 0; for (let i = S.games.length - 1; i >= 0 && !S.games[i].win; i--) streak++;
  if (streak >= 2) parts.push(`Сначала перерыв: у тебя ${streak} поражения подряд.`);
  if (r?.goal) parts.push(`Задача из этой игры: ${B(r.goal)}.`);
  const cnt = {}; G.slice(-10).forEach(g => (g.probs || []).filter(p => PROBLEMS[p] && !PROBLEMS[p].hidden).forEach(p => cnt[p] = (cnt[p] || 0) + 1));
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
  if (top && top[1] >= 2) { const tip = tipsFor(top[0], mainPos())[0]; parts.push(`Чаще всего повторяется ${B(PROBLEMS[top[0]].t.toLowerCase())} — в ${top[1]} из ${Math.min(10, G.length)} игр.${tip ? " " + esc(tip) + "." : ""}`); }
  return parts.join("<br>") || "Пока мало данных. Разбери ещё пару игр — и я подскажу, на чём сосредоточиться.";
}
function itemsAns(r) {
  if (!r) return "Открой разбор конкретной игры — я сравню твои тайминги с другими игроками на этом герое.";
  if (!r.items?.length) return "В этой игре нет данных о покупках: OpenDota ещё не обработала запись.";
  const late = [], fast = [];
  r.items.slice(0, 4).forEach(i => { const d = IC["t" + r.hero + ":" + i.k]?.d; if (!d) return; if (i.t <= d.p25) fast.push(i); else if (i.t - d.med >= Math.max(120, d.med * 0.2)) late.push({ i, d }); });
  let t = "";
  if (late.length) t += `Позже обычного: ${late.map(x => `${B(itemName(x.i.k))} на ${mmss(x.i.t)} (обычно ${mmss(x.d.med)})`).join(", ")}. `;
  if (fast.length) t += `Быстрее большинства: ${fast.map(i => B(itemName(i.k))).join(", ")}. `;
  const pop = IC["p" + r.hero]?.d;
  if (pop?.length) { const mine = new Set(r.items.map(i => i.k)), miss = pop.slice(0, 5).filter(k => !mine.has(k)); if (miss.length && r.dur > 1500) t += `Из популярного на этом герое не было: ${miss.slice(0, 3).map(k => esc(itemName(k))).join(", ")}.`; }
  return t || "Открой строку «Предметы» в разборе — я загружу сравнение, и потом смогу ответить подробнее.";
}
function loseAns(last) {
  const L = last.filter(g => !g.win), W = last.filter(g => g.win);
  if (L.length < 2) return `В последних ${last.length} играх у тебя всего ${L.length} поражение — проигрывать ты почти перестал.`;
  const cnt = {}; L.forEach(g => (g.probs || []).filter(p => PROBLEMS[p] && !PROBLEMS[p].hidden).forEach(p => cnt[p] = (cnt[p] || 0) + 1));
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 2);
  let t = `Из последних ${last.length} игр проиграно ${L.length}. `;
  if (top.length) t += `В поражениях чаще всего: ${top.map(([id, c]) => `${B(PROBLEMS[id].t.toLowerCase())} (${c} из ${L.length})`).join(" и ")}. `;
  const dl = avgOf(L, g => g.d), dw = avgOf(W, g => g.d);
  if (dl != null && dw != null && dl - dw >= 1.5) t += `<br>В проигрышах ты умираешь заметно чаще: ${r1(dl)} против ${r1(dw)} в победах.`;
  const ll = avgOf(L, g => g.lh10), lw = avgOf(W, g => g.lh10);
  if (ll != null && lw != null && lw - ll >= 5) t += `<br>И фармишь хуже на линии: ${Math.round(ll)} добиваний к 10:00 против ${Math.round(lw)}.`;
  return t;
}
function lhAns(G, mp) {
  const C = G.filter(g => g.pos && g.pos <= 3 && Number.isFinite(g.lh10));
  if (C.length < 3) return "Добивания считаю по играм на коре (позиции 1–3), а таких пока мало.";
  const l10 = C.slice(-10), avg = avgOf(l10, g => g.lh10), best = C.reduce((b, g) => g.lh10 > b.lh10 ? g : b);
  const goal = (RULES[mp] && RULES[mp].lhGoal) || 45, tip = (PROBLEMS.lh.tips[mp] || PROBLEMS.lh.tips[1])[0];
  return `В среднем у тебя ${B(Math.round(avg) + " добиваний")} к 10:00 за последние ${l10.length} игр на коре. Для позиции ${mp} цель — ${goal}+. Лучшая игра — ${best.lh10} на ${esc(heroName(best.hero))}.<br>${esc(tip)}.`;
}
function deathAns(G) {
  const l10 = G.slice(-10), avg = avgOf(l10, g => g.d);
  const early = l10.filter(g => (g.probs || []).includes("early")).length;
  const low = G.filter(g => g.d <= 4), high = G.filter(g => g.d > 6);
  let t = `За последние ${l10.length} игр в среднем ${B(r1(avg) + " смертей")}. `;
  if (early) t += `В ${early} из них ты умирал на линии больше нормы. `;
  if (low.length >= 3 && high.length >= 3) t += `<br>Когда ты умираешь 4 раза или меньше, ты выигрываешь ${B(pct(low.filter(g => g.win).length, low.length) + "%")}, а когда больше 6 — ${pct(high.filter(g => g.win).length, high.length)}%.`;
  return t + `<br>${esc((PROBLEMS.deaths.tips[mainPos()] || PROBLEMS.deaths.tips.all)[0])}.`;
}
function wardAns(G) {
  const sup = G.filter(g => g.pos >= 4 && Number.isFinite(g.obs));
  if (sup.length < 2) return "Варды я оцениваю в играх на саппорте (позиции 4–5), а таких у тебя в последних играх почти нет.";
  const a = avgOf(sup.slice(-10), g => g.obs), dur = avgOf(sup.slice(-10), g => g.dur / 60);
  return `На саппорте ты ставишь в среднем ${B(r1(a) + " обсерверов")} за игру (~${Math.round(dur)} мин). Нормально — примерно 1 обсервер на 5 минут, то есть около ${Math.round(dur / 5)}. ${a < dur / 6 ? "Ставь чаще: " + esc(PROBLEMS.wards.tips[5][0]).toLowerCase() + "." : "С обзором у тебя всё в порядке."}`;
}
function heroStats(G) {
  const by = {}; G.forEach(g => { const h = by[g.hero] || (by[g.hero] = { h: g.hero, n: 0, w: 0, gr: 0, gc: 0 }); h.n++; if (g.win) h.w++; const gr = gradeOf(g.rep); if (gr) { h.gr += GN[gr]; h.gc++; } });
  return Object.values(by);
}
function heroPickAns(G) {
  const hs = heroStats(G).filter(h => h.n >= 2).sort((a, b) => (b.w / b.n + (b.gc ? b.gr / b.gc / 10 : 0)) - (a.w / a.n + (a.gc ? a.gr / a.gc / 10 : 0)));
  const all = IC["ph" + S.account]?.d;
  let t = "";
  if (hs.length) {
    t += `В последних играх лучше всего идёт ${hs.slice(0, 2).map(h => `${B(heroName(h.h))} (${h.w} из ${h.n})`).join(" и ")}.`;
    const worst = hs[hs.length - 1]; if (hs.length >= 3 && worst.w / worst.n < 0.4) t += ` А на ${B(heroName(worst.h))} — ${worst.w} из ${worst.n}, его лучше пока отложить.`;
  }
  if (all?.length) { const good = all.filter(h => h.games >= 20).sort((a, b) => b.win / b.games - a.win / a.games)[0]; if (good) t += `<br>За всё время самый успешный — ${B(heroName(good.hero_id))}: ${pct(good.win, good.games)}% побед за ${good.games} игр.`; }
  return t || "Пока мало повторов героев. Сыграй по 2–3 игры на своих героях — и я сравню их.";
}
function heroAns(id, G) {
  const L = G.filter(g => g.hero === id), all = (IC["ph" + S.account]?.d || []).find(h => h.hero_id === id);
  if (!L.length && !all) return `На ${B(heroName(id))} у меня пока нет твоих разобранных игр.`;
  let t = `${B(heroName(id))}: `;
  if (L.length) {
    const grades = L.map(g => gradeOf(g.rep)).filter(Boolean), gAvg = grades.length ? grades.reduce((s, g) => s + GN[g], 0) / grades.length : null;
    const gl = gAvg == null ? "" : ["F", "D", "C", "B", "A"][Math.round(gAvg)];
    t += `в разобранных играх ${plural(L.filter(g => g.win).length, "победа", "победы", "побед")} из ${L.length}${gl ? `, средняя оценка ${B(gl)}` : ""}. `;
    const cnt = {}; L.forEach(g => (g.probs || []).filter(p => PROBLEMS[p] && !PROBLEMS[p].hidden).forEach(p => cnt[p] = (cnt[p] || 0) + 1));
    const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] >= 2) t += `Чаще всего на нём: ${esc(PROBLEMS[top[0]].t.toLowerCase())}. `;
  }
  if (all) t += `За всё время — ${pct(all.win, all.games)}% побед за ${all.games} игр.`;
  const tip = HERO_TIPS[id]; if (tip) t += `<br>Пик силы: ${esc(tip.p)}`;
  return t;
}
function timeAns(G) {
  const M = IC["pm2" + S.account]?.d || G.map(g => ({ t: g.at, w: g.win }));
  if (M.length < 10) return "Мне нужно больше игр. Открой вкладку «Прогресс» — я загружу историю и потом отвечу.";
  const parts = [["утром", 6, 12], ["днём", 12, 18], ["вечером", 18, 24], ["ночью", 0, 6]].map(([n, a, b]) => { const l = M.filter(m => { const h = new Date(m.t * 1000).getHours(); return h >= a && h < b; }); return { n, g: l.length, wr: pct(l.filter(m => m.w).length, l.length) }; }).filter(x => x.g >= 5).sort((a, b) => b.wr - a.wr);
  let t = parts.length ? `Лучше всего ты играешь ${B(parts[0].n)} — ${parts[0].wr}% побед.` + (parts.length > 1 ? ` Хуже всего ${parts[parts.length - 1].n} — ${parts[parts.length - 1].wr}%.` : "") : "";
  const sorted = M.slice().sort((a, b) => a.t - b.t); let idx = 0; const byIdx = { early: [], late: [] };
  sorted.forEach((m, i) => { idx = i && m.t - sorted[i - 1].t < 5400 ? idx + 1 : 1; (idx <= 2 ? byIdx.early : byIdx.late).push(m); });
  if (byIdx.late.length >= 8) t += `<br>Первые 2 игры за вечер ты выигрываешь в ${pct(byIdx.early.filter(m => m.w).length, byIdx.early.length)}% случаев, а третью и дальше — в ${B(pct(byIdx.late.filter(m => m.w).length, byIdx.late.length) + "%")}.`;
  return t || "Пока не вижу разницы по времени — данных мало.";
}
function trendAns(last) {
  const n = Math.min(5, Math.floor(last.length / 2)), a = last.slice(-2 * n, -n), b = last.slice(-n);
  const row = (label, f, better, fmt) => { const x = avgOf(a, f), y = avgOf(b, f); if (x == null || y == null) return ""; const d = y - x, good = better === "up" ? d > 0 : d < 0; return `${label}: ${fmt(x)} → ${B(fmt(y))} ${Math.abs(d) < 0.05 * Math.abs(x || 1) ? "(без изменений)" : good ? "↑ лучше" : "↓ хуже"}`; };
  const gr = g => { const x = gradeOf(g.rep); return x ? GN[x] : NaN; }, gl = v => ["F", "D", "C", "B", "A"][Math.round(v)];
  return `Сравниваю последние ${n} игр с ${n} перед ними:<br>` + [row("победы", g => g.win ? 100 : 0, "up", v => Math.round(v) + "%"), row("оценка", gr, "up", gl), row("добивания к 10", g => g.lh10, "up", v => String(Math.round(v))), row("смерти", g => g.d, "down", r1)].filter(Boolean).join("<br>");
}
function tiltAns() {
  let streak = 0; for (let i = S.games.length - 1; i >= 0 && !S.games[i].win; i--) streak++;
  const today = S.games.filter(g => new Date(g.at * 1000).toDateString() === new Date().toDateString()), tw = today.filter(g => g.win).length;
  let t = today.length ? `Сегодня ${tw}–${today.length - tw}. ` : "Сегодня разобранных игр пока нет. ";
  if (streak >= 2) t += `${B(streak + " поражения подряд")} — самое время для перерыва на 15–20 минут.`;
  else if (today.length >= 4) t += "Ты сыграл уже 4+ игры — дальше качество решений обычно падает.";
  else t += "Признаков тильта не вижу. Играй, но держи правило: стоп после двух поражений подряд.";
  return t;
}
function posAns(G) {
  const by = {}; G.forEach(g => { if (!g.pos) return; const p = by[g.pos] || (by[g.pos] = { n: 0, w: 0 }); p.n++; if (g.win) p.w++; });
  const rows = Object.entries(by).filter(([, v]) => v.n >= 2).sort((a, b) => b[1].w / b[1].n - a[1].w / a[1].n);
  if (!rows.length) return "Пока мало игр на разных позициях, чтобы сравнить.";
  return `По разобранным играм: ${rows.map(([p, v]) => `${B("поз. " + p)} (${ROLES[p].toLowerCase()}) — ${v.w} из ${v.n}`).join(", ")}. Лучше всего у тебя получается ${B(ROLES[rows[0][0]].toLowerCase())}.`;
}
function rankAns() {
  const pr = IC["pr" + S.account]?.d;
  if (!pr) return "Открой вкладку «Прогресс» — я загружу твой ранг и потом отвечу.";
  const rt = pr.rank_tier;
  return rt ? `Твой ранг — ${B(MEDALS[Math.floor(rt / 10)] + (rt % 10 ? " " + rt % 10 : ""))}. Точный MMR Valve не показывает, поэтому я ориентируюсь на медаль.` : "Ранг не виден: возможно, у тебя мало рейтинговых игр в этом сезоне.";
}

/* ---------- профиль ---------- */
const openSecs = new Set();
const sec = (id, title, sum, body) => `<details class="block sect" data-sec="${id}"${openSecs.has(id) ? " open" : ""}><summary><span class="st">${esc(title)}</span><small class="ss">${esc(sum)}</small><span class="chev" aria-hidden="true"></span></summary><div class="secbody">${body}</div></details>`;
/* ---------- уведомления от бота (только в Telegram) ---------- */
const BOT_API = "https://stopruin-bot.stopruin.workers.dev";
const NOTIF_DEF = { on: false, mode: "all", daily: true };
let notifLoaded = false, notifBusy = false;
function notifSec() {
  const n = S.notif = Object.assign({}, NOTIF_DEF, S.notif || {});
  const T = window.TGA;
  let body, sum;
  if (!T) {
    sum = "Только в Telegram";
    body = `<p class="hint">Бот пишет результат сразу после матча. Работает, когда приложение открыто через Telegram: <a href="https://t.me/stopruin_bot?startapp" target="_blank" rel="noopener">@stopruin_bot</a></p>`;
  } else if (!S.account) {
    sum = "Нужен аккаунт";
    body = `<p class="hint">Сначала привяжи аккаунт Dota в «Профиле» — бот будет следить за его играми.</p>`;
  } else {
    sum = !n.on ? "Выключены" : [n.mode === "win" ? "после побед" : n.mode === "none" ? null : "после каждой игры", n.daily ? "итог дня" : null].filter(Boolean).join(" · ") || "Включены";
    body = `<div class="toggles"><label class="tg"><span>Сообщения от бота</span><input type="checkbox" data-notif="on" ${n.on ? "checked" : ""} ${notifBusy ? "disabled" : ""}><i aria-hidden="true"></i></label></div>` +
      (n.on ? `<div class="f"><span>Когда писать</span><div class="seg" role="group">${[["all", "После каждой игры"], ["win", "После побед"], ["none", "Не писать"]].map(([v, t]) => `<button type="button" data-nmode="${v}" aria-pressed="${n.mode === v}">${t}</button>`).join("")}</div></div>
        <div class="toggles"><label class="tg"><span>Итог дня в 23:00</span><input type="checkbox" data-notif="daily" ${n.daily ? "checked" : ""}><i aria-hidden="true"></i></label></div>
        <p class="hint">Сообщение приходит через 2–10 минут после матча — когда игра появится в OpenDota.</p>` : `<p class="hint">Победа или поражение, KDA и главный совет — прямо в чат, через несколько минут после игры.</p>`);
  }
  return sec("notif", "Уведомления", sum, body);
}
async function notifPush(prev) {
  const T = window.TGA; if (!T) return;
  notifBusy = true;
  try {
    const n = S.notif;
    if (n.on && !(prev && prev.on)) {
      const ok = await new Promise(res => { const t = setTimeout(() => res(true), 15000); try { T.requestWriteAccess && T.isVersionAtLeast("6.9") ? T.requestWriteAccess(g => { clearTimeout(t); res(g); }) : res(true); } catch (e) { res(true); } });
      if (!ok) throw new Error("denied");
    }
    const r = await fetch(BOT_API + "/api/set", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ initData: T.initData, on: n.on, acc: S.account, mode: n.mode, daily: n.daily, tz: new Date().getTimezoneOffset() }) });
    if (!r.ok) throw new Error("http");
    toast(n.on ? (prev && prev.on ? "Сохранено" : "Уведомления включены") : "Уведомления выключены");
  } catch (e) {
    if (prev) S.notif = prev;
    toast(e.message === "denied" ? "Без разрешения бот не сможет писать" : "Не получилось связаться с ботом");
  }
  notifBusy = false; save(); renderSettings();
}
async function notifLoad() {
  const T = window.TGA; if (!T || notifLoaded || !S.account) return;
  notifLoaded = true;
  try {
    const r = await (await fetch(BOT_API + "/api/get", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ initData: T.initData }) })).json();
    if (r && typeof r.on === "boolean") { S.notif = Object.assign({}, NOTIF_DEF, S.notif, r.on ? { on: true, mode: r.mode, daily: r.daily } : { on: false }); save(); if (!$("tab-me").hidden) renderSettings(); }
  } catch (e) {}
}
$("settings").addEventListener("change", e => {
  const c = e.target.closest("[data-notif]"); if (!c) return;
  const prev = Object.assign({}, S.notif); S.notif[c.dataset.notif] = c.checked; save(); renderSettings(); notifPush(prev);
});
$("settings").addEventListener("click", e => {
  const b = e.target.closest("[data-nmode]"); if (!b || S.notif.mode === b.dataset.nmode) return;
  const prev = Object.assign({}, S.notif); S.notif.mode = b.dataset.nmode; save(); renderSettings(); notifPush(prev);
});

function renderSettings() {
  document.querySelectorAll("#settings details.sect").forEach(d => d.open ? openSecs.add(d.dataset.sec) : openSecs.delete(d.dataset.sec));
  const u = S.ui;
  const seg = (key, opts) => `<div class="seg" role="group" data-set="${key}">${Object.entries(opts).map(([v, n]) => `<button type="button" data-v="${v}" aria-pressed="${u[key] === v}">${esc(n)}</button>`).join("")}</div>`;
  const groups = {}; SHOW.forEach(([k, n, g]) => (groups[g] = groups[g] || []).push([k, n]));
  const kCustom = !!(u.kpis && u.kpis.length);
  const THEMES = { auto: "Как в системе", dark: "Тёмная", light: "Светлая" };
  const lookSum = [u.style === "glass" ? "Liquid Glass" : null, THEMES[u.theme], accName(u.acc), u.font !== "normal" ? ({ small: "мелкий текст", large: "крупный текст" })[u.font] : null].filter(Boolean).join(" · ");
  const kSum = kCustom ? u.kpis.map(k => KPIS[k]).join(", ") : "Авто по позиции";
  const gid = { "Разбор матча": "rep", "Списки игр": "lists", "Вкладка «Матчи»": "games", "Главный экран": "home", "Вкладка «Прогресс»": "prog" };
  $("settings").innerHTML = notifSec() +
    sec("look", "Внешний вид", lookSum, `
      <div class="f"><span>Стиль</span>${seg("style", { flat: "Обычный", glass: "Liquid Glass" })}</div>
      <div class="f"><span>Тема</span>${seg("theme", THEMES)}</div>
      <div class="f"><span>Цвет акцента</span><div class="huebox">
        <div class="huerow"><span class="huedot" aria-hidden="true"></span><input type="range" class="hue" id="hueRange" min="0" max="440" step="1" value="${+u.acc}" aria-label="Цвет акцента: от чёрного через все цвета к белому"></div>
      </div></div>
      <div class="f"><span>Размер текста</span>${seg("font", { small: "Мелкий", normal: "Обычный", large: "Крупный" })}</div>`) +
    sec("kpi", "Показатели в разборе", kSum, `
      ${seg("kpimode", { auto: "Авто по позиции", custom: "Свои" }).replace(/aria-pressed="(true|false)"/g, "").replace('data-v="auto"', `data-v="auto" aria-pressed="${!kCustom}"`).replace('data-v="custom"', `data-v="custom" aria-pressed="${kCustom}"`)}
      ${kCustom ? `<p class="hint">Выбери до 6. Порядок — как нажимаешь.</p><div class="kpick">${Object.entries(KPIS).map(([k, n]) => { const i = u.kpis.indexOf(k); return `<button type="button" class="chip" data-kpi="${k}" aria-pressed="${i >= 0}">${i >= 0 ? (i + 1) + ". " : ""}${esc(n)}</button>`; }).join("")}</div>` : `<p class="hint">Керри, мид, оффлейн: KDA, добивания к 10:00, GPM. Саппорты: KDA, обсерверы, участие в драках.</p>`}`) +
    Object.entries(groups).map(([g, list]) => {
      const onN = list.filter(([k]) => on(k)).length;
      return sec(gid[g] || g, g, onN === list.length ? "Всё показывается" : `Показано ${onN} из ${list.length}`,
        `<div class="toggles">${list.map(([k, n]) => `<label class="tg"><span>${esc(n)}</span><input type="checkbox" data-show="${k}" ${on(k) ? "checked" : ""}><i aria-hidden="true"></i></label>`).join("")}</div>`);
    }).join("") +
    `<button type="button" id="uiReset" class="ghostbtn">Вернуть настройки по умолчанию</button>`;
}
document.getElementById("tab-me").addEventListener("toggle", e => {
  const d = e.target; if (!d.matches?.("details.sect")) return;
  if (d.open) openSecs.add(d.dataset.sec); else openSecs.delete(d.dataset.sec);
}, true);
$("settings").addEventListener("click", e => {
  const b = e.target.closest("[data-v]");
  if (b) {
    const key = b.closest("[data-set]").dataset.set, v = b.dataset.v;
    if (key === "kpimode") S.ui.kpis = v === "custom" ? (S.ui.kpis?.length ? S.ui.kpis : ["kda", "lh10", "gpm"]) : null;
    else S.ui[key] = v;
    save(); applyUI(); renderSettings(); return;
  }
  const k = e.target.closest("[data-kpi]");
  if (k) {
    const list = S.ui.kpis || [], key = k.dataset.kpi, i = list.indexOf(key);
    if (i >= 0) { if (list.length > 1) list.splice(i, 1); } else { if (list.length >= 6) { toast("Не больше 6 показателей"); return; } list.push(key); }
    S.ui.kpis = list; save(); renderSettings(); return;
  }
  if (e.target.closest("#uiReset")) { S.ui = JSON.parse(JSON.stringify(UI_DEF)); save(); applyUI(); renderSettings(); toast("Настройки сброшены"); }
});
$("settings").addEventListener("input", e => {
  if (e.target.id !== "hueRange") return;
  S.ui.acc = +e.target.value; setAccent(S.ui.acc);
  const sm = e.target.closest("details.sect")?.querySelector(".ss");
  if (sm) sm.textContent = [S.ui.style === "glass" ? "Liquid Glass" : null, { auto: "Как в системе", dark: "Тёмная", light: "Светлая" }[S.ui.theme], accName(S.ui.acc), S.ui.font !== "normal" ? ({ small: "мелкий текст", large: "крупный текст" })[S.ui.font] : null].filter(Boolean).join(" · ");
});
$("settings").addEventListener("change", e => {
  if (e.target.id === "hueRange") { save(); applyUI(); return; }
  const c = e.target.closest("[data-show]"); if (!c) return;
  S.ui.show[c.dataset.show] = c.checked; save();
  const d = c.closest("details.sect"); const sm = d?.querySelector(".ss");
  if (sm) { const all = d.querySelectorAll("[data-show]"), n = [...all].filter(x => x.checked).length; sm.textContent = n === all.length ? "Всё показывается" : `Показано ${n} из ${all.length}`; }
});
function renderMe() {
  renderSettings(); notifLoad();
  $("accSum").textContent = S.account ? (S.nick || "ID " + S.account) : "Не привязан"; $("acc").value = ""; $("meFind").innerHTML = ""; $("logoutBtn").hidden = !S.account; $("accName").innerHTML = S.account ? `Вошёл как <b>${esc(S.nick || "ID " + S.account)}</b>` : "Аккаунт не привязан"; $("mmr").value = S.mmr || ""; $("meMsg").textContent = ""; }
function setMeAccount(id, name) {
  if (String(id) !== S.account) { switchGames(id); S.account = String(id); S.nick = name || null; lastSync = 0; save(); renderList(); sync(true); if (S.notif && S.notif.on) notifPush(Object.assign({}, S.notif)); }
  else if (name) { S.nick = name; save(); }
  renderMe(); toast(`Вошёл: ${name || "ID " + id}`);
}
$("meForm").addEventListener("submit", e => {
  e.preventDefault();
  const raw = $("acc").value.trim();
  if (raw) findPlayers(raw, $("meFind"), id => setMeAccount(id));
  const mm = parseInt($("mmr").value, 10), nm = Number.isFinite(mm) ? mm : null;
  if (nm !== S.mmr) { S.mmr = nm; save(); if (!raw) toast("Сохранено"); }
});
$("meFind").addEventListener("click", e => { const b = e.target.closest("[data-acc]"); if (b) setMeAccount(b.dataset.acc, b.dataset.name); });
$("logoutBtn").onclick = () => { if (!confirm("Отвязать аккаунт? Разобранные игры останутся на устройстве.")) return; const wasOn = S.notif && S.notif.on; switchGames(null); S.account = null; S.nick = null; if (wasOn) { const prev = Object.assign({}, S.notif); S.notif.on = false; notifPush(prev); } save(); renderMe(); renderList(); toast("Аккаунт отвязан"); };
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
    S.ui = Object.assign({}, UI_DEF, S.ui || {}); S.ui.show = Object.assign({}, S.ui.show || {}); applyUI();
    save(); $("importApply").hidden = true; $("ioText").hidden = true; renderMe(); toast("Данные загружены");
  } catch (e) { toast("Код не подошёл. Скопируй его заново"); }
};


/* ================= ГЕРОИ: популярная сборка с таймингами + ситуативные предметы ================= */
const BOOTS = ["power_treads", "phase_boots", "arcane_boots", "tranquil_boots", "boots_of_bearing", "guardian_greaves", "travel_boots", "travel_boots_2"];
const SIT_TIPS = {
  black_king_bar: "Против сильного контроля и магического урона",
  abyssal_blade: "Нужен свой контроль на ловкую цель, которая убегает",
  skadi: "Против лечения и регенерации, замедляет ловких героев",
  monkey_king_bar: "Против уклонения: Бабочка, Фантом Ассасин, Windranger",
  sphere: "Против оглушений и заклинаний в одну цель",
  silver_edge: "Отключает пассивки: Бристлбек, Фантом Ассасин, Хускар",
  nullifier: "Снимает Гоуст Скипетр, Эфириал, Глиммер, Форс Стафф",
  bloodthorn: "Против героев, которые убегают на заклинаниях",
  orchid: "Не дать герою колдовать: Шторм, Квопа, Пак",
  satanic: "Если в драке долго бьют тебя — лечение и стойкость",
  heart: "Когда нужно много здоровья против взрыва урона",
  butterfly: "Против физического урона с руки",
  assault: "Против физического урона, усиливает команду рядом",
  shivas_guard: "Против ловких героев и иллюзий",
  blade_mail: "Против героев, которые фокусят тебя первым",
  lotus_orb: "Против заклинаний в цель: Лион, Лина, Дум",
  pipe: "Против магического урона по всей команде",
  crimson_guard: "Против физического урона от многих врагов",
  eternal_shroud: "Против магического урона",
  ghost: "Если тебя сразу сносят с руки — спасает несколько секунд",
  force_staff: "Выбежать из ловушки или догнать",
  hurricane_pike: "Отбросить ближнего героя от себя",
  aeon_disk: "Если тебя убивают первым за пару секунд",
  manta: "Развеять замедления и безмолвие, больше иллюзий",
  diffusal_blade: "Против героев с маной, замедляет цель",
  sange_and_yasha: "Устойчивость к замедлениям и скорость",
  mjollnir: "Против иллюзий и призывов, быстрый фарм",
  radiance: "Против иллюзий и уклонения, быстрый фарм",
  heavens_halberd: "Против одного сильного физического кора",
  rod_of_atos: "Удержать подвижную цель на месте",
  gungir: "Свой контроль по области",
  harpoon: "Догнать цель и начать драку",
  blink: "Начать драку или прыгнуть на цель",
  overwhelming_blink: "Начать драку и пережить её",
  swift_blink: "Прыгнуть на цель и сразу добить",
  travel_boots: "Быстро пушить и успевать на защиту",
  refresher: "Двойной ульт в долгих играх",
  ultimate_scepter: "Усиливает способности героя",
  aghanims_shard: "Дешёвое усиление способности",
  mage_slayer: "Против магов, которые взрывают тебя",
  octarine_core: "Чаще колдовать",
  echo_sabre: "Сильнее бить в начале драки",
  maelstrom: "Быстрее фармить волны и лес",
  desolator: "Быстрее ломать башни и броню",
  daedalus: "Больше урона с руки, когда фарм уже есть",
  greater_crit: "Больше урона с руки, когда фарм уже есть",
  bfury: "Быстрый фарм леса и волн",
  armlet: "Дёшево много урона и брони для драк",
  vanguard: "Пережить линию против агрессивных героев",
  disperser: "Против героев с маной, снимает эффекты, ускоряет союзника",
  skull_basher: "Дешёвый контроль до Abyssal Blade",
  kaya_and_sange: "Больше урона заклинаний и живучесть",
  yasha_and_kaya: "Больше урона заклинаний и скорость",
  phylactery: "Добавляет урон к заклинаниям в цель",
  khanda: "Сильный урон заклинанием в цель",
  parasma: "Против героев с маной: урон по мане и замедление",
  revenants_brooch: "Бить магией с руки — против уклонения и брони",
  bloodstone: "Живучесть и лечение от заклинаний",
  dagon_5: "Добить цель заклинанием на расстоянии",
  basher: "Дешёвый контроль до Abyssal Blade",
  wind_waker: "Спасти себя или союзника",
};
const heroPop = async hero => {
  const key = "pp" + hero, c = IC[key];
  if (c && Date.now() - c.ts < 7 * 864e5) return c.d;
  const d = await getJSON(`${API}/heroes/${hero}/itemPopularity`);
  IC[key] = { ts: Date.now(), d }; icSave();
  return d;
};
let heroSel = null, heroQuery = "", heroReq = 0;
function heroPool() {
  const cnt = {};
  S.games.forEach(g => { const h = g.hero || g.rep?.hero; if (h) cnt[h] = (cnt[h] || 0) + 1; });
  const mine = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([h]) => +h);
  return mine.length ? mine : DEFAULT_POOL.slice();
}
function myHeroStats(hero) {
  const G = S.games.filter(g => (g.hero || g.rep?.hero) == hero);
  const pc = {}; G.forEach(g => g.pos && (pc[g.pos] = (pc[g.pos] || 0) + 1));
  const pos = Object.entries(pc).sort((a, b) => b[1] - a[1])[0]?.[0];
  const t = {};   /* мои тайминги: среднее по играм без турбо */
  G.filter(g => g.rep && g.rep.mode !== 23).forEach(g => (g.rep.items || []).forEach(i => (t[i.k] = t[i.k] || []).push(i.t)));
  const my = {}; for (const [k, a] of Object.entries(t)) my[k] = Math.round(a.reduce((x, y) => x + y, 0) / a.length);
  return { n: G.length, w: G.filter(g => g.win).length, pos, pc, my };
}
const TR = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "c", ч: "ch", ш: "sh", щ: "sh", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya" };
const heroMatch = (name, q) => {
  const n = name.toLowerCase(), flat = n.replace(/[^a-z]/g, ""), ini = n.split(/[\s-]+/).map(w => w[0]).join("");
  const t = q.replace(/дж/g, "j").replace(/кс/g, "x").replace(/[а-яё]/g, c => TR[c] ?? c).replace(/[^a-z]/g, "");
  const vars = [t, t.replace(/f/g, "ph"), t.replace(/ks/g, "x"), t.replace(/i/g, "y"), t.replace(/y/g, "i"), t.replace(/e/g, "a"), t.replace(/a/g, "u"), t.replace(/a/g, "e")];
  return n.includes(q) || (t.length >= 2 && (ini === t || vars.some(v => flat.includes(v))));
};
function heroPoolHTML() {
  const ql = heroQuery.trim().toLowerCase();
  const list = ql ? Object.entries(HEROES).filter(([, h]) => heroMatch(h.n, ql)).slice(0, 8).map(([id]) => +id) : heroPool();
  return (list.map(id => `<button type="button" data-hero="${id}" class="${id == heroSel ? "on" : ""}" title="${esc(heroName(id))}">${heroImg(id)}${ql ? `<span>${esc(heroName(id))}</span>` : ""}</button>`).join("") || `<p class="hint">Никого не нашёл</p>`)
    + (ql ? "" : `<button type="button" class="hz-all" id="allHeroesBtn"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/></svg><span>Все герои</span></button>`);
}
async function renderHeroes() {
  const out = $("heroesOut");
  await loadHeroes();
  const pool = heroPool();
  if (!heroSel) heroSel = S.ui.hero && HEROES[S.ui.hero] ? S.ui.hero : pool[0];
  const st = myHeroStats(heroSel);
  out.innerHTML = `
    <div class="hz-search"><input id="heroQ" type="search" autocomplete="off" placeholder="Найти героя…" value="${esc(heroQuery)}"></div>
    <div class="hz-pool${heroQuery ? " q" : ""}" id="heroPool">${heroPoolHTML()}</div>
    <div class="hz-hero">${heroImg(heroSel)}<div><b>${esc(heroName(heroSel))}</b><small>${st.n ? `Твои игры: ${st.n} · ${Math.round(st.w / st.n * 100)}% побед` : "Ты ещё не играл на этом герое"}</small></div></div>
    <div id="heroBuild"><div class="loading">Собираю сборку…</div></div>`;
  fillHeroBuild(heroSel, st);
}
/* позиции героя по общей статистике OpenDota (на какой линии его играют), без учёта твоих игр */
async function heroPositions(hero) {
  const key = "lr" + hero, c = IC[key];
  let lanes = c && Date.now() - c.ts < 7 * 864e5 ? c.d : null;
  if (!lanes) {
    const rows = await getJSON(`${API}/scenarios/laneRoles?hero_id=${hero}`);
    lanes = {}; (Array.isArray(rows) ? rows : []).forEach(r => { lanes[r.lane_role] = (lanes[r.lane_role] || 0) + (+r.games || 0); });
    IC[key] = { ts: Date.now(), d: lanes }; icSave();
  }
  return posFromLanes(hero, lanes, 8);
}
function posFromLanes(hero, lanes, minPct) {
  const r = HEROES[hero]?.r || [], iC = r.indexOf("Carry"), iS = r.indexOf("Support");
  /* герои, которых обычно играют саппортами, хотя в ролях OpenDota они числятся корами */
  const SUP_KEYS = ["mirana", "earth_spirit", "tusk", "spirit_breaker", "nyx_assassin", "bounty_hunter", "hoodwink", "snapfire", "marci", "dark_willow", "rubick", "earthshaker", "phoenix", "techies", "skywrath_mage", "shadow_demon", "pugna"];
  const sup = SUP_KEYS.includes(HEROES[hero]?.k) || (iS >= 0 && (iC < 0 || iS < iC));   // по главной роли: саппорт или кор
  const map = { 1: sup ? 5 : 1, 2: 2, 3: sup ? 4 : 3 };
  const tot = [1, 2, 3].reduce((x, l) => x + ((lanes || {})[l] || 0), 0);
  if (!tot) return [];
  return [1, 2, 3].map(l => ({ pos: map[l], pct: Math.round((lanes[l] || 0) / tot * 100) })).filter(x => x.pct >= minPct).sort((a, b) => b.pct - a.pct);
}
/* линии сразу всех героев — 3 запроса, кэш на неделю */
async function allLanes() {
  const c = IC.lrall; if (c && Date.now() - c.ts < 7 * 864e5) return c.d;
  const d = {};
  for (const l of [1, 2, 3]) {
    const rows = await getJSON(`${API}/scenarios/laneRoles?lane_role=${l}`);
    (Array.isArray(rows) ? rows : []).forEach(r => { const h = d[r.hero_id] || (d[r.hero_id] = {}); h[l] = (h[l] || 0) + (+r.games || 0); });
  }
  IC.lrall = { ts: Date.now(), d }; icSave();
  return d;
}
async function fillHeroBuild(hero, st) {
  const req = ++heroReq, box = () => req === heroReq ? $("heroBuild") : null;
  try {
    await loadItems();
    const pop = await heroPop(hero);
    const cnt = {}, phase = {}, early = {};
    ["early_game_items", "mid_game_items", "late_game_items"].forEach((ph, pi) => {
      for (const [id, n] of Object.entries(pop?.[ph] || {})) {
        const k = ITEMS?.byId?.[id]; if (!k) continue;
        if (pi === 0) early[k] = (early[k] || 0) + (+n || 0);
        if (!isCore(k) && !BOOTS.includes(k)) continue;
        cnt[k] = (cnt[k] || 0) + (+n || 0);
        if (!phase[k] || (+n || 0) > phase[k].n) phase[k] = { pi, n: +n || 0 };
      }
    });
    const boot = BOOTS.filter(k => cnt[k]).sort((a, b) => (early[b] || cnt[b]) - (early[a] || cnt[a]))[0];
    let ranked = Object.entries(cnt).filter(([k]) => !BOOTS.includes(k)).sort((a, b) => b[1] - a[1]).map(([k]) => k).slice(0, 18);
    const partOf = new Set(); ranked.forEach(k => (ITEMS?.[k]?.cp || []).forEach(c => partOf.add(c)));
    ranked = ranked.filter(k => !partOf.has(k));   // Orchid не нужен, если в списке Bloodthorn
    /* ключевые — по порядку покупки: ботинки, затем середина игры, затем поздняя */
    const core = (boot ? [boot] : []).concat(ranked.slice(0, 5).sort((a, b) => phase[a].pi - phase[b].pi || cnt[b] - cnt[a]));
    const extra = ranked.slice(5, 11);
    let b = box(); if (!b) return;
    if (!core.length) { b.innerHTML = `<p class="hint">OpenDota пока не знает сборок на этого героя.</p>`; return; }
    const POSN = { 1: "Керри", 2: "Мид", 3: "Оффлейн", 4: "Саппорт 4", 5: "Саппорт 5" };
    let pos = []; try { pos = await heroPositions(hero); } catch (e) {}
    if (!box()) return;
    const BG = S.games.filter(g => (g.hero || g.rep?.hero) == hero && g.rep?.bench && g.mode !== 23);
    let benchAvg = null;
    if (BG.length) { benchAvg = {}; for (const [k] of BENCH) { const v = BG.map(g => g.rep.bench[k]?.p).filter(x => x != null); if (v.length) benchAvg[k] = { p: Math.round(v.reduce((x, y) => x + y, 0) / v.length) }; } }
    b.innerHTML = `
      ${benchAvg ? `<h2 class="hz-h2">Ты против всех на герое</h2><div class="hz-card">${benchRows(benchAvg, true)}<p class="hint" style="margin:10px 0 0">Среднее по ${plural(BG.length, "твоей игре", "твоим играм", "твоим играм")} на герое (без турбо). «Лучше 60%» — ты играешь лучше 60% игроков на ${esc(heroName(hero))}.</p></div>` : st.n ? `<p class="hint">Сравнение с другими игроками появится после следующих разобранных игр на этом герое.</p>` : ""}
      <h2 class="hz-h2">Позиции</h2>
      ${pos.length ? `<div class="hz-pos">${pos.map((x, i) => `<span class="${i ? "" : "me"}"><b>${x.pos}</b>${POSN[x.pos]}<small>${x.pct}%</small></span>`).join("")}</div>` : `<p class="hint">Нет данных о позициях.</p>`}
      <h2 class="hz-h2">Ключевые предметы</h2>
      <div class="hz-card hz-core">${core.map((k, i) => `${i ? `<i class="hz-arrow" aria-hidden="true">›</i>` : ""}<div class="hz-ci">${itemImg(k, "hz-cimg") || ""}<span>${esc(itemName(k))}</span></div>`).join("")}</div>
      ${extra.length ? `<h2 class="hz-h2">Дополнительные предметы</h2>
      <div class="hz-card hz-sits">${extra.map(k => `<div class="hz-sit">${itemImg(k, "hz-simg")}<div><b>${esc(itemName(k))}</b><small>${esc(SIT_TIPS[k] || "Собирают по ситуации")}</small></div></div>`).join("")}</div>` : ""}
      <h2 class="hz-h2">Контрпики</h2>
      <div class="hz-card hz-cps" id="heroCounters"><div class="loading">Считаю по свежим матчам…</div></div>
      <p class="hint center">Позиции и сборка — по свежим играм всех игроков из OpenDota.</p>`;
    fillCounters(hero);
  } catch (e) {
    const b = box(); if (b) b.innerHTML = `<div class="notice">${e.code === "rate" ? "OpenDota просит подождать минуту." : "Не получилось загрузить сборку. Проверь интернет."}</div>`;
  }
}
$("heroesOut").addEventListener("click", e => {
  if (e.target.closest("#allHeroesBtn")) { openAllHeroes(); return; }
  const b = e.target.closest("[data-hero]"); if (!b) return;
  heroSel = +b.dataset.hero; S.ui.hero = heroSel; heroQuery = ""; save(); renderHeroes(); window.scrollTo(0, 0);
});
$("heroesOut").addEventListener("input", e => { if (e.target.id !== "heroQ") return; heroQuery = e.target.value; const p = $("heroPool"); p.innerHTML = heroPoolHTML(); p.classList.toggle("q", !!heroQuery.trim()); });


/* окно «Все герои»: по алфавиту, фильтр по атрибуту и позиции */
const ATTRS = { str: "Сила", agi: "Ловкость", int: "Интеллект", uni: "Универсал" };
const ATTR_IMG = { str: "strength", agi: "agility", int: "intelligence", uni: "universal" };
const attrIcon = a => `<img class="attr-ic" src="https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/icons/hero_${ATTR_IMG[a]}.png" alt="">`;
const POS_NAMES = { 1: "Керри", 2: "Мид", 3: "Оффлейн", 4: "Саппорт 4", 5: "Саппорт 5" };
/* значок позиции: мини-карта, подсвечена линия; у саппортов линия пунктиром и вард */
function posIcon(n) {
  const top = "M4.5 17V6.5Q4.5 4.5 6.5 4.5H17", bot = "M7 19.5H17.5Q19.5 19.5 19.5 17.5V7", mid = "M7.5 16.5L16.5 7.5";
  const hl = { 1: bot, 2: mid, 3: top, 4: top, 5: bot }[n], sup = n >= 4;
  return `<svg class="pos-ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="5" class="pi-bg"/>
    <path d="${top}" class="pi-l"/><path d="${mid}" class="pi-l"/><path d="${bot}" class="pi-l"/>
    <path d="${hl}" class="pi-h${sup ? " sup" : ""}"/>${sup ? `<circle cx="${n === 4 ? 9.5 : 14.5}" cy="${n === 4 ? 9.5 : 14.5}" r="2" class="pi-w"/>` : ""}</svg>`;
}
let heroAttr = "", heroPosF = 0, heroFOpen = false, LANES = null;
function openAllHeroes() {
  let m = $("heroModal");
  if (!m) {
    m = document.createElement("div"); m.id = "heroModal"; m.className = "hmodal";
    m.innerHTML = `<div class="hm-back" data-close></div><div class="hm-sheet" role="dialog" aria-modal="true" aria-label="Все герои">
      <div class="hm-top"><div class="hm-head"><b>Все герои</b><button type="button" class="icon" data-close aria-label="Закрыть">✕</button></div>
      <div class="hm-bar"></div></div><div class="hm-fpanel" hidden></div>
      <div class="hm-grid"></div></div>`;
    document.body.appendChild(m);
    m.addEventListener("click", e => {
      if (e.target.closest("[data-close]")) { closeAllHeroes(); return; }
      if (e.target.closest("[data-ftoggle]")) { heroFOpen = !heroFOpen; fillAllHeroes(); return; }
      if (e.target.closest("[data-freset]")) { heroAttr = ""; heroPosF = 0; fillAllHeroes(); return; }
      const a = e.target.closest("[data-fa]"); if (a) { heroAttr = heroAttr === a.dataset.fa ? "" : a.dataset.fa; fillAllHeroes(); return; }
      const p = e.target.closest("[data-fp]"); if (p) { heroPosF = heroPosF === +p.dataset.fp ? 0 : +p.dataset.fp; fillAllHeroes(); return; }
      const h = e.target.closest("[data-pick]"); if (h) { heroSel = +h.dataset.pick; S.ui.hero = heroSel; heroQuery = ""; save(); closeAllHeroes(); renderHeroes(); window.scrollTo(0, 0); }
    });
  }
  fillAllHeroes();
  m.hidden = false; document.documentElement.classList.add("modal-open");
  requestAnimationFrame(() => m.classList.add("open"));
}
function closeAllHeroes() {
  const m = $("heroModal"); if (!m) return;
  m.classList.remove("open"); document.documentElement.classList.remove("modal-open");
  setTimeout(() => { if (!m.classList.contains("open")) m.hidden = true; }, 250);
}
async function fillAllHeroes() {
  const m = $("heroModal"), n = (heroAttr ? 1 : 0) + (heroPosF ? 1 : 0);
  m.querySelector(".hm-bar").innerHTML = `<button type="button" class="hm-fbtn${heroFOpen ? " open" : ""}${n ? " set" : ""}" data-ftoggle aria-expanded="${heroFOpen}"><svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4"/></svg>Фильтр${n ? `<em>${n}</em>` : ""}</button>
    ${heroAttr ? `<button type="button" class="hm-chip" data-fa="${heroAttr}">${attrIcon(heroAttr)}${ATTRS[heroAttr]} ✕</button>` : ""}
    ${heroPosF ? `<button type="button" class="hm-chip" data-fp="${heroPosF}">${posIcon(heroPosF)}${POS_NAMES[heroPosF]} ✕</button>` : ""}`;
  const fp = m.querySelector(".hm-fpanel"); fp.hidden = !heroFOpen;
  fp.innerHTML = `<div class="hm-fg"><small>Атрибут</small><div class="hm-opts a4">${Object.entries(ATTRS).map(([k, t]) => `<button type="button" data-fa="${k}" aria-pressed="${heroAttr === k}">${attrIcon(k)}<span>${t}</span></button>`).join("")}</div></div>
    <div class="hm-fg"><small>Позиция</small><div class="hm-opts p5">${[1, 2, 3, 4, 5].map(k => `<button type="button" data-fp="${k}" aria-pressed="${heroPosF === k}">${posIcon(k)}<span>${k}</span></button>`).join("")}</div></div>
    ${n ? `<button type="button" class="hm-reset" data-freset>Сбросить фильтр</button>` : ""}`;
  const grid = m.querySelector(".hm-grid");
  if (heroPosF && !LANES) {
    grid.innerHTML = `<div class="loading" style="grid-column:1/-1">Загружаю позиции героев…</div>`;
    try { LANES = await allLanes(); } catch (e) { grid.innerHTML = `<div class="notice" style="grid-column:1/-1">Не получилось загрузить позиции. Попробуй ещё раз.</div>`; return; }
  }
  const list = Object.entries(HEROES).map(([id, h]) => ({ id: +id, n: h.n, a: h.a === "all" ? "uni" : h.a }))
    .filter(h => !heroAttr || h.a === heroAttr)
    .filter(h => !heroPosF || posFromLanes(h.id, LANES?.[h.id], 15).some(x => x.pos === heroPosF))
    .sort((x, y) => x.n.localeCompare(y.n));
  grid.innerHTML = list.map(h => `<button type="button" data-pick="${h.id}" class="hm-tile${h.id == heroSel ? " on" : ""}"><img src="${HEROES[h.id] ? IMG(HEROES[h.id].k) : ""}" width="256" height="144" alt=""><span>${esc(h.n)}</span></button>`).join("") || `<p class="hint" style="grid-column:1/-1">Таких героев нет.</p>`;
  m.querySelector(".hm-sheet").scrollTop = 0;
}
document.addEventListener("keydown", e => { if (e.key === "Escape" && $("heroModal") && !$("heroModal").hidden) closeAllHeroes(); });

/* ---------- контрпики: свежие публичные матчи текущего патча (OpenDota Explorer, последние 2 дня) ---------- */
const THREAT = {
  aoe: ["бьёт по площади — задевает сразу тебя, иллюзии и призывы", "не стой кучей с союзниками и заходи в драку после его главных способностей"],
  stun: ["надёжный контроль — ловит и держит на месте", "держись в тумане, бери BKB или Linken's, не фарми без обзора"],
  silence: ["безмолвие — не даёт применять способности", "держи дистанцию, Manta или Lotus снимают безмолвие, BKB защищает"],
  burst: ["быстрый магический урон — убивает раньше, чем успеешь среагировать", "больше здоровья, Pipe или BKB, не ходи один"],
  evasion: ["уклонение — твои удары промахиваются", "Monkey King Bar или Bloodthorn"],
  brk: ["отключает пассивные способности", "не полагайся на пассивки в драке с ним, держи дистанцию"],
  mana: ["сжигает ману — без неё ты беспомощен", "дерись, пока мана есть, бери предметы на ману"],
  heal: ["лечится быстрее, чем ты наносишь урон", "Skadi, Spirit Vessel или Shiva's режут лечение"],
  tank: ["очень живучий — его долго бить", "не трать на него время в драке, бей тех, кто слабее; против брони — Desolator"],
  phys: ["сильный физический урон с руки", "Ghost Scepter, Butterfly, Shiva's или Blade Mail"],
  invis: ["невидимость — нападает внезапно", "носи дасты и сентри, не фарми один у края карты"],
  chase: ["быстро догоняет и не даёт уйти", "Force Staff, не уходи далеко без обзора"],
  push: ["быстро ломает башни и давит линии", "вовремя защищай башни, держи телепорт"],
  slow: ["сильные замедления — не даёт убежать", "Manta или Eul's снимают, держись ближе к своим"],
  lane: ["сильный на линии — мешает фармить с первых минут", "фарми лес и стаки, проси сапорта о помощи на линии"],
  illkill: ["особенно хорошо убивает иллюзии и призывы", "не отправляй иллюзии в лоб, дерись из тумана"],
};
/* 1–2 главные угрозы героя (ключ — имя героя в OpenDota) */
const HERO_THREAT = {
  antimage:"mana chase", axe:"illkill stun", bane:"stun", bloodseeker:"chase", crystal_maiden:"aoe slow", drow_ranger:"phys", earthshaker:"aoe stun",
  juggernaut:"phys heal", mirana:"stun", morphling:"phys", nevermore:"aoe phys", phantom_lancer:"phys", puck:"silence aoe", pudge:"stun tank", razor:"phys",
  sand_king:"aoe stun", storm_spirit:"burst chase", sven:"aoe stun", tiny:"burst stun", vengefulspirit:"stun", windrunner:"stun evasion", zuus:"burst aoe",
  kunkka:"aoe stun", lina:"burst stun", lion:"stun burst", shadow_shaman:"stun push", slardar:"stun phys", tidehunter:"aoe stun", witch_doctor:"aoe stun",
  lich:"aoe slow", riki:"invis silence", enigma:"aoe stun", tinker:"burst push", sniper:"phys", necrolyte:"heal burst", warlock:"aoe stun", beastmaster:"stun push",
  queenofpain:"burst aoe", venomancer:"slow aoe", faceless_void:"stun phys", skeleton_king:"tank stun", death_prophet:"push silence", phantom_assassin:"phys evasion",
  pugna:"burst push", templar_assassin:"phys burst", viper:"brk slow", luna:"aoe phys", dragon_knight:"tank stun", dazzle:"heal", rattletrap:"stun chase",
  leshrac:"aoe burst", furion:"push", life_stealer:"heal phys", dark_seer:"aoe illkill", clinkz:"invis phys", omniknight:"heal", enchantress:"heal slow",
  huskar:"phys heal", night_stalker:"silence chase", broodmother:"push", bounty_hunter:"invis", weaver:"invis phys", jakiro:"aoe push", batrider:"stun chase",
  chen:"heal push", spectre:"chase tank", ancient_apparition:"heal aoe", doom_bringer:"silence tank", ursa:"phys", spirit_breaker:"stun chase", gyrocopter:"aoe phys",
  alchemist:"stun tank", invoker:"burst stun", silencer:"silence", obsidian_destroyer:"mana burst", lycan:"push phys", brewmaster:"stun tank", shadow_demon:"burst",
  lone_druid:"push phys", chaos_knight:"stun phys", meepo:"burst chase", treant:"stun heal", ogre_magi:"stun burst", undying:"aoe slow", rubick:"stun",
  disruptor:"silence stun", nyx_assassin:"mana stun", naga_siren:"illkill push", keeper_of_the_light:"mana push", wisp:"heal", visage:"burst push", slark:"chase phys",
  medusa:"tank phys", troll_warlord:"phys", centaur:"aoe stun", magnataur:"aoe stun", shredder:"burst tank", bristleback:"tank", tusk:"stun", skywrath_mage:"silence burst",
  abaddon:"tank heal", elder_titan:"aoe brk", legion_commander:"stun", techies:"burst", ember_spirit:"aoe chase", earth_spirit:"stun silence", abyssal_underlord:"aoe tank",
  terrorblade:"phys push", phoenix:"aoe heal", oracle:"heal", winter_wyvern:"stun heal", arc_warden:"push", monkey_king:"aoe phys", dark_willow:"stun burst",
  pangolier:"stun chase", grimstroke:"silence stun", hoodwink:"stun", void_spirit:"burst chase", snapfire:"aoe stun", mars:"aoe stun", ringmaster:"stun",
  dawnbreaker:"aoe heal", marci:"stun chase", primal_beast:"aoe stun", muerta:"phys", kez:"phys chase", largo:"aoe stun",
};
/* ключевые способности героя — чтобы объяснение было конкретным */
const HERO_KEYS = {
  antimage:"Mana Break и Mana Void", axe:"Berserker's Call и Counter Helix", bane:"Fiend's Grip", bloodseeker:"Rupture и Thirst", crystal_maiden:"Freezing Field", drow_ranger:"Marksmanship",
  earthshaker:"Echo Slam", juggernaut:"Blade Fury и Omnislash", mirana:"Sacred Arrow", morphling:"Waveform и Adaptive Strike", nevermore:"Shadowraze и Requiem", phantom_lancer:"иллюзии",
  puck:"Dream Coil и Waning Rift", pudge:"Meat Hook и Dismember", razor:"Static Link", sand_king:"Epicenter и Sand Storm", storm_spirit:"Ball Lightning", sven:"Storm Hammer и Great Cleave",
  tiny:"Avalanche и Toss", vengefulspirit:"Magic Missile", windrunner:"Shackleshot и Windrun", zuus:"Thundergod's Wrath", kunkka:"Torrent и Ghostship", lina:"Laguna Blade", lion:"Hex и Finger of Death",
  shadow_shaman:"Shackles и Hex", slardar:"Slithereen Crush и Corrosive Haze", tidehunter:"Ravage и Anchor Smash", witch_doctor:"Maledict и Death Ward", lich:"Chain Frost", riki:"Smoke Screen и невидимость",
  enigma:"Black Hole и Midnight Pulse", tinker:"Laser и Rearm", sniper:"Assassinate и Shrapnel", necrolyte:"Heartstopper Aura и Reaper's Scythe", warlock:"Chaotic Offering и Upheaval", beastmaster:"Primal Roar",
  queenofpain:"Scream of Pain и Sonic Wave", venomancer:"Poison Nova и Plague Wards", faceless_void:"Chronosphere", skeleton_king:"Reincarnation", death_prophet:"Exorcism и Silence", phantom_assassin:"Coup de Grace и Blur",
  pugna:"Nether Ward и Life Drain", templar_assassin:"Refraction и Meld", viper:"Nethertoxin и Viper Strike", luna:"Eclipse и Moon Glaives", dragon_knight:"Dragon Tail и Elder Dragon Form", dazzle:"Shallow Grave",
  rattletrap:"Hookshot и Power Cogs", leshrac:"Pulse Nova и Diabolic Edict", furion:"Teleportation и Treants", life_stealer:"Feast и Rage", dark_seer:"Vacuum и Wall of Replica", clinkz:"Skeleton Walk",
  omniknight:"Guardian Angel и Purification", enchantress:"Untouchable", huskar:"Burning Spear и Life Break", night_stalker:"Crippling Fear и Hunter in the Night", broodmother:"пауки и паутина",
  bounty_hunter:"Track и Shadow Walk", weaver:"Shukuchi и Time Lapse", jakiro:"Macropyre и Ice Path", batrider:"Flaming Lasso", chen:"армия крипов", spectre:"Haunt и Dispersion",
  ancient_apparition:"Ice Blast", doom_bringer:"Doom", ursa:"Fury Swipes", spirit_breaker:"Charge of Darkness", gyrocopter:"Flak Cannon и Call Down", alchemist:"Unstable Concoction",
  invoker:"комбо заклинаний", silencer:"Global Silence", obsidian_destroyer:"Arcane Orb и Sanity's Eclipse", lycan:"Shapeshift и волки", brewmaster:"Primal Split", shadow_demon:"Disruption и Demonic Purge",
  lone_druid:"медведь", chaos_knight:"Chaos Bolt и Phantasm", meepo:"Poof и Earthbind", treant:"Overgrowth", ogre_magi:"Fireblast и Multicast", undying:"Tombstone и Flesh Golem",
  rubick:"Telekinesis и Spell Steal", disruptor:"Static Storm и Kinetic Field", nyx_assassin:"Impale и Mana Burn", naga_siren:"Song of the Siren и иллюзии", keeper_of_the_light:"Illuminate и Mana Leak",
  wisp:"Tether и Relocate", visage:"Familiars", slark:"Pounce и Shadow Dance", medusa:"Mana Shield и Split Shot", troll_warlord:"Battle Trance", centaur:"Hoof Stomp и Stampede",
  magnataur:"Reverse Polarity и Empower", shredder:"Whirling Death и Chakram", bristleback:"Quill Spray и Bristleback", tusk:"Snowball и Walrus Punch", skywrath_mage:"Ancient Seal и Mystic Flare",
  abaddon:"Aphotic Shield и Borrowed Time", elder_titan:"Echo Stomp и Natural Order", legion_commander:"Duel", techies:"мины", ember_spirit:"Sleight of Fist и Searing Chains",
  earth_spirit:"Boulder Smash и Magnetize", abyssal_underlord:"Firestorm и Pit of Malice", terrorblade:"Sunder и Metamorphosis", phoenix:"Supernova и Sun Ray", oracle:"False Promise",
  winter_wyvern:"Winter's Curse и Cold Embrace", arc_warden:"Tempest Double", monkey_king:"Wukong's Command", dark_willow:"Cursed Crown и Bedlam", pangolier:"Rolling Thunder",
  grimstroke:"Soulbind и Ink Swell", hoodwink:"Bushwhack", void_spirit:"Astral Step и Resonant Pulse", snapfire:"Mortimer Kisses", mars:"Arena of Blood", ringmaster:"Tame the Beasts",
  dawnbreaker:"Solar Guardian и Celestial Hammer", marci:"Unleash и Dispose", primal_beast:"Onslaught и Pulverize", muerta:"Pierce the Veil и Dead Shot", kez:"Raptor Dance",
};
const ILLUSION_HEROES = ["phantom_lancer", "naga_siren", "chaos_knight", "terrorblade", "meepo", "arc_warden", "lone_druid", "broodmother", "manta"];
function counterWhy(hero, enemy) {
  const tags = (HERO_THREAT[HEROES[enemy]?.k] || "stun").split(" "), me = HEROES[hero]?.k;
  let t = tags[0];
  if (ILLUSION_HEROES.includes(me)) t = tags.find(x => x === "aoe" || x === "illkill") || t;
  if (["medusa", "obsidian_destroyer", "storm_spirit", "zuus", "lina"].includes(me)) t = tags.find(x => x === "mana" || x === "silence") || t;
  if (["phantom_assassin", "windrunner", "brewmaster"].includes(me)) t = tags.find(x => x === "evasion" || x === "brk") || t;
  return THREAT[t] || THREAT.stun;
}
async function heroCounters(hero) {
  const key = "cp" + hero, c = IC[key];
  if (c && Date.now() - c.ts < 2 * 864e5) return c.d;
  const from = Math.floor(Date.now() / 1000) - 2 * 86400;
  const sql = `SELECT e AS h, count(*) AS g, sum(CASE WHEN (${hero} = ANY(radiant_team)) = radiant_win THEN 1 ELSE 0 END) AS w FROM public_matches, unnest(CASE WHEN ${hero} = ANY(radiant_team) THEN dire_team ELSE radiant_team END) e WHERE start_time > ${from} AND (${hero} = ANY(radiant_team) OR ${hero} = ANY(dire_team)) GROUP BY e`;
  const [res, stats] = await Promise.all([getJSON(`${API}/explorer?sql=${encodeURIComponent(sql)}`), IC.hstats && Date.now() - IC.hstats.ts < 2 * 864e5 ? IC.hstats.d : getJSON(`${API}/heroStats`).then(d => { const o = {}; d.forEach(x => { if (x.pub_pick) o[x.id] = x.pub_win / x.pub_pick; }); IC.hstats = { ts: Date.now(), d: o }; return o; })]);
  const rows = (res?.rows || []).filter(r => +r.g >= 150);
  /* насколько враг выигрывает против этого героя чаще, чем в среднем */
  const d = rows.map(r => ({ h: +r.h, g: +r.g, wr: Math.round((1 - r.w / r.g) * 1000) / 10, adv: Math.round(((1 - r.w / r.g) - (stats[r.h] ?? 0.5)) * 1000) / 10 }))
    .filter(x => x.adv > 0).sort((a, b) => b.adv - a.adv).slice(0, 5);
  IC[key] = { ts: Date.now(), d }; icSave();
  return d;
}
async function fillCounters(hero) {
  const box = $("heroCounters"); if (!box) return;
  try {
    const list = await heroCounters(hero);
    if ($("heroCounters") !== box || heroSel != hero) return;
    box.innerHTML = list.length ? list.map(x => { const [why, what] = counterWhy(hero, x.h);
      const ab = HERO_KEYS[HEROES[x.h]?.k];
      return `<div class="cp-row">${heroImg(x.h)}<div class="cp-b"><div class="cp-top"><b>${esc(heroName(x.h))}</b><span class="cp-wr">+${x.adv}%</span></div><p><span>Почему:</span> ${ab ? `<b class="cp-ab">${esc(ab)}</b> — ` : ""}${esc(why)}.</p><p><span>Что делать:</span> ${esc(what)}.</p></div></div>`; }).join("")
      + `<p class="hint" style="margin:8px 0 0">По публичным матчам последних 2 дней (патч ${esc(PATCH || "текущий")}). «+3%» — этот герой выигрывает против ${esc(heroName(hero))} на 3% чаще, чем обычно.</p>`
      : `<p class="hint">Явных контрпиков в свежих матчах не видно.</p>`;
  } catch (e) { box.innerHTML = `<p class="hint">${e.code === "rate" ? "OpenDota просит подождать минуту." : "Не получилось загрузить контрпики. Попробуй позже."}</p>`; }
}
let PATCH = "";
getJSON(`${API}/constants/patch`).then(p => { PATCH = Array.isArray(p) && p.length ? p[p.length - 1].name : ""; }).catch(() => {});
/* ---------- старт ---------- */
const startId = new URLSearchParams(location.search).get("match");
history.replaceState({ v: "list" }, "");
show("games");
loadHeroes().then(() => { if (!$("tab-games").hidden) renderList(); });
if (startId) { $("link").value = startId; $("linkBox").open = true; openMatch(parseMatchId(startId)); }
const sp = new URLSearchParams(location.search);
if (/^\d+$/.test(sp.get("m") || "")) openStored(sp.get("m"));
else if (sp.get("tab") === "prog") show("prog");

/* для tg.js */
window.SR = { get S() { return S; }, save, goBack, show, renderMe, renderList, renderSettings };

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
})();
