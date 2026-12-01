/* #stopruin — уведомления в Telegram после матчей.
   Секрет BOT_TOKEN задаётся через `wrangler secret put BOT_TOKEN` и в коде не хранится. */

const APP = "https://klimovkin.github.io/stopruin/";
const OD = "https://api.opendota.com/api";
const ORIGINS = ["https://klimovkin.github.io", "http://127.0.0.1:5174", "http://localhost:5174"];
const ACTIVE_FOR = 3 * 3600;      // после игры 3 часа проверяем каждые 3 минуты
const SUMMARY_HOUR = 23;          // вечерняя сводка по местному времени

export default {
  async fetch(req, env) {
    KEY = env.OD_KEY || "";
    const origin = req.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0],
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin",
    };
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
    const url = new URL(req.url);
    if (req.method !== "POST" || !url.pathname.startsWith("/api/")) return json({ ok: true, app: "stopruin-bot" });

    let body; try { body = await req.json(); } catch (e) { return json({ error: "bad_json" }, 400); }
    const user = await checkInitData(body.initData, env.BOT_TOKEN);
    if (!user) return json({ error: "bad_auth" }, 401);
    const key = "u:" + user.id;

    if (url.pathname === "/api/get") {
      const r = await env.KV.get(key, "json");
      return json(r ? { on: true, mode: r.mode, daily: !!r.daily, acc: r.acc } : { on: false });
    }

    if (url.pathname === "/api/set") {
      if (!body.on) { await env.KV.delete(key); return json({ on: false }); }
      const acc = String(body.acc || "").replace(/\D/g, "");
      if (!acc) return json({ error: "no_account" }, 400);
      const old = (await env.KV.get(key, "json")) || {};
      const r = {
        acc,
        mode: ["win", "none"].includes(body.mode) ? body.mode : "all",
        daily: !!body.daily,
        tz: Number.isFinite(+body.tz) ? Math.max(-840, Math.min(840, +body.tz)) : -180,
        last: old.acc === acc ? old.last : 0,
        lastAt: old.acc === acc ? old.lastAt : 0,
        day: old.acc === acc ? old.day : null,
        sumSent: old.sumSent || "",
      };
      if (!r.last) {  // чтобы не присылать старые игры — запоминаем последнюю на момент включения
        const list = await od(`/players/${acc}/recentMatches`);
        if (list && list[0]) { r.last = list[0].match_id; r.lastAt = list[0].start_time + (list[0].duration || 0); }
      }
      await env.KV.put(key, JSON.stringify(r));
      if (!old.acc) await tg(env, "sendMessage", { chat_id: user.id, text: "🔔 <b>Уведомления включены</b>\nНапишу через несколько минут после твоей следующей игры." + (r.daily ? "\nИтог дня — в 23:00." : "") + "\n\nВыключить: Настройки → Уведомления.", parse_mode: "HTML" });
      return json({ on: true, mode: r.mode, daily: r.daily });
    }
    return json({ error: "not_found" }, 404);
  },

  async scheduled(event, env, ctx) {
    KEY = env.OD_KEY || "";
    ctx.waitUntil(tick(env, event.scheduledTime));
  },
};

/* ---------- проверка подписи Telegram ---------- */
async function hmac(key, data) {
  const k = await crypto.subtle.importKey("raw", typeof key === "string" ? new TextEncoder().encode(key) : key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(data)));
}
async function checkInitData(initData, token) {
  if (!initData || !token) return null;
  const p = new URLSearchParams(initData);
  const hash = p.get("hash"); if (!hash) return null;
  p.delete("hash");
  const dcs = [...p.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("\n");
  const secret = await hmac("WebAppData", token);
  const sig = [...await hmac(secret, dcs)].map(b => b.toString(16).padStart(2, "0")).join("");
  if (sig !== hash) return null;
  if (Date.now() / 1000 - +p.get("auth_date") > 7 * 86400) return null;
  try { return JSON.parse(p.get("user")); } catch (e) { return null; }
}

/* ---------- OpenDota и Telegram ---------- */
let KEY = "";   // ключ OpenDota (секрет OD_KEY): без него общий лимит по IP Cloudflare обычно исчерпан
async function od(path) {
  const u = OD + path + (KEY ? (path.includes("?") ? "&" : "?") + "api_key=" + encodeURIComponent(KEY) : "");
  try { const r = await fetch(u, { headers: { "User-Agent": "stopruin-bot" } }); return r.ok ? await r.json() : null; } catch (e) { return null; }
}
async function tg(env, method, payload) {
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  return r.json().catch(() => ({ ok: false }));
}
async function heroes(env) {
  let h = await env.KV.get("heroes", "json");
  if (!h) {
    const c = await od("/constants/heroes");
    if (c) { h = {}; for (const x of Object.values(c)) h[x.id] = x.localized_name; await env.KV.put("heroes", JSON.stringify(h), { expirationTtl: 7 * 86400 }); }
  }
  return h || {};
}

/* ---------- текст сообщений ---------- */
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const won = m => (m.player_slot < 128) === m.radiant_win;
const typeName = m => m.game_mode === 23 ? "Турбо" : m.lobby_type === 7 ? "Рейтинг" : "Обычная";
function plural(n, a, b, c) { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c; }
function tip(m) {
  const d = m.deaths, k = m.kills, a = m.assists, min = Math.max(1, m.duration / 60);
  if (d >= 10) return `💀 ${d} ${plural(d, "смерть", "смерти", "смертей")} — главное, над чем работать. Перед шагом в туман спроси себя: где враги?`;
  if (d <= 3 && won(m)) return `🧊 Всего ${d} ${plural(d, "смерть", "смерти", "смертей")} — чистая игра.`;
  if ((k + a) / Math.max(1, d) >= 4) return `🔥 KDA ${((k + a) / Math.max(1, d)).toFixed(1)} — ты был полезен в драках.`;
  if (m.game_mode !== 23 && m.last_hits / min < 4 && m.gold_per_min < 400) return `🌾 ${m.last_hits} добиваний за ${Math.round(min)} мин — если играл кором, фарма маловато.`;
  if (d >= 7) return `⚠️ ${d} ${plural(d, "смерть", "смерти", "смертей")} — многовато. Посмотри в разборе, где умирал.`;
  return "";
}
function matchText(m, H) {
  const w = won(m), min = Math.round(m.duration / 60), t = tip(m);
  return `${w ? "✅ <b>Победа</b>" : "❌ <b>Поражение</b>"} · ${esc(H[m.hero_id] || "Герой")}\n` +
    `${m.kills}/${m.deaths}/${m.assists} · ${min} мин · ${typeName(m)}\n` +
    `${m.last_hits} добиваний · ${m.gold_per_min} GPM` + (t ? `\n\n${t}` : "");
}
const btn = id => ({ inline_keyboard: [[{ text: "Открыть разбор", web_app: { url: `${APP}?m=${id}` } }]] });

/* ---------- основной цикл ---------- */
const localDate = (sec, tz) => new Date((sec - tz * 60) * 1000).toISOString().slice(0, 10);   // tz — как getTimezoneOffset()

async function tick(env, when) {
  const now = Math.floor(when / 1000), minute = new Date(when).getUTCMinutes();
  let H = null, cursor;
  do {
    const page = await env.KV.list({ prefix: "u:", cursor });
    cursor = page.list_complete ? null : page.cursor;
    for (const { name } of page.keys) {
      const r = await env.KV.get(name, "json"); if (!r) continue;
      const chat = name.slice(2);
      let dirty = false;

      /* игры: активных проверяем каждый раз, остальных — раз в 15 минут */
      const idle = now - (r.lastAt || 0) > ACTIVE_FOR;
      if (!idle || minute % 15 < 3) {
        const list = await od(`/players/${r.acc}/recentMatches`);
        if (list && list.length && !r.last) {  // первая удачная проверка: запоминаем последнюю игру, старые не присылаем
          r.last = Math.max(...list.map(m => m.match_id)); const top = list.find(m => m.match_id === r.last); r.lastAt = top.start_time + (top.duration || 0);
          await env.KV.put(name, JSON.stringify(r)); continue;
        }
        const fresh = (list || []).filter(m => m.match_id > (r.last || 0)).sort((a, b) => a.match_id - b.match_id).slice(-3);
        for (const m of fresh) {
          H = H || await heroes(env);
          const d = localDate(m.start_time, r.tz);
          if (!r.day || r.day.d !== d) r.day = { d, w: 0, l: 0 };
          won(m) ? r.day.w++ : r.day.l++;
          if (r.mode === "all" || (r.mode === "win" && won(m))) {
            const res = await tg(env, "sendMessage", { chat_id: chat, text: matchText(m, H), parse_mode: "HTML", reply_markup: btn(m.match_id) });
            if (!res.ok && res.error_code === 403) { await env.KV.delete(name); dirty = false; r.gone = true; break; }
          }
          r.last = m.match_id; r.lastAt = m.start_time + (m.duration || 0); dirty = true;
        }
      }
      if (r.gone) continue;

      /* вечерняя сводка */
      if (r.daily) {
        const lt = new Date((now - r.tz * 60) * 1000), today = lt.toISOString().slice(0, 10);
        if (lt.getUTCHours() === SUMMARY_HOUR && r.sumSent !== today && r.day && r.day.d === today && r.day.w + r.day.l > 0) {
          const { w, l } = r.day, n = w + l;
          const mood = w > l ? "День в плюс 👍" : w < l ? "День в минус. Завтра начни с одной спокойной игры." : "Ровно в ноль.";
          await tg(env, "sendMessage", { chat_id: chat, text: `📊 <b>Итог дня</b>\n${n} ${plural(n, "игра", "игры", "игр")} · <b>${w}–${l}</b>\n${mood}`, parse_mode: "HTML", reply_markup: { inline_keyboard: [[{ text: "Открыть прогресс", web_app: { url: `${APP}?tab=prog` } }]] } });
          r.sumSent = today; dirty = true;
        }
      }
      if (dirty) await env.KV.put(name, JSON.stringify(r));
    }
  } while (cursor);
}
