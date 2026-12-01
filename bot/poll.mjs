/* Запускается GitHub Actions каждые 5 минут: проверяет новые игры подписчиков в OpenDota
   и передаёт их серверу бота. С адресов GitHub OpenDota пускает бесплатно (лимит 60 в минуту). */
const WORKER = "https://stopruin-bot.stopruin.workers.dev";
const OD = "https://api.opendota.com/api";
const KEY = process.env.POLL_KEY;
if (!KEY) { console.error("POLL_KEY не задан"); process.exit(1); }

const sleep = ms => new Promise(r => setTimeout(r, ms));
const now = Math.floor(Date.now() / 1000);
const slot = Math.floor(now / 300);          // номер пятиминутки
const ACTIVE_FOR = 3 * 3600;                 // после игры 3 часа — каждый запуск, иначе раз в 15 минут

async function getJSON(url, opt) {
  const r = await fetch(url, opt);
  if (!r.ok) throw new Error(`${r.status} ${url.replace(KEY, "***")}`);
  return r.json();
}

const subs = await getJSON(`${WORKER}/int/subs`, { headers: { "X-Poll-Key": KEY } });
let heroes = null, checked = 0, reported = 0;
for (const s of subs) {
  const idle = now - (s.lastAt || 0) > ACTIVE_FOR;
  if (s.last && idle && slot % 3 !== 0) continue;
  let list;
  try { list = await getJSON(`${OD}/players/${s.acc}/recentMatches`); checked++; }
  catch (e) { console.log("OpenDota:", e.message); await sleep(1500); continue; }
  const fresh = s.last ? list.filter(m => m.match_id > s.last) : list.slice(0, 1);
  if (fresh.length) {
    if (!heroes) {
      try { const c = await getJSON(`${OD}/constants/heroes`); heroes = {}; for (const h of Object.values(c)) heroes[h.id] = h.localized_name; }
      catch (e) { heroes = {}; }
    }
    const matches = fresh.map(m => ({
      match_id: m.match_id, start_time: m.start_time, duration: m.duration, player_slot: m.player_slot, radiant_win: m.radiant_win,
      hero_id: m.hero_id, hero_name: heroes[m.hero_id] || null, kills: m.kills, deaths: m.deaths, assists: m.assists,
      last_hits: m.last_hits, gold_per_min: m.gold_per_min, game_mode: m.game_mode, lobby_type: m.lobby_type,
    }));
    const res = await getJSON(`${WORKER}/int/report`, { method: "POST", headers: { "X-Poll-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify({ id: s.id, acc: s.acc, matches }) });
    reported++; console.log("подписчик", s.id.slice(-3), JSON.stringify(res));
  }
  await sleep(1100);
}
console.log(`подписчиков: ${subs.length}, проверено: ${checked}, с новыми играми: ${reported}`);
