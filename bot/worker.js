/* #stopruin — уведомления в Telegram после матчей.
   Как устроено:
   - приложение включает/выключает подписку через /api/* (с подписью Telegram);
   - GitHub Actions каждые 5 минут берёт список подписчиков (/int/subs), проверяет игры в OpenDota
     и присылает новые матчи сюда (/int/report). OpenDota с адресов Cloudflare не пускает — общий лимит;
   - этот сервер пишет в Telegram и раз в час проверяет, кому пора прислать итог дня.
   Секреты (в коде их нет): BOT_TOKEN — токен бота, POLL_KEY — общий пароль с GitHub Actions,
   GH_TOKEN — токен GitHub только на запуск Actions в этом репозитории. */

const APP = "https://klimovkin.github.io/stopruin/";
const ORIGINS = ["https://klimovkin.github.io", "http://127.0.0.1:5174", "http://localhost:5174"];
const SUMMARY_HOUR = 23;          // итог дня по местному времени

export default {
  async fetch(req, env) {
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

    /* ---- для GitHub Actions ---- */
    if (url.pathname.startsWith("/int/")) {
      if (!env.POLL_KEY || req.headers.get("X-Poll-Key") !== env.POLL_KEY) return json({ error: "forbidden" }, 403);
      if (url.pathname === "/int/subs") {
        const out = [];
        let cursor;
        do {
          const page = await env.KV.list({ prefix: "u:", cursor });
          cursor = page.list_complete ? null : page.cursor;
          for (const { name } of page.keys) {
            const r = await env.KV.get(name, "json");
            if (r) out.push({ id: name.slice(2), acc: r.acc, last: r.last || 0, lastAt: r.lastAt || 0 });
          }
        } while (cursor);
        return json(out);
      }
      if (url.pathname === "/int/report" && req.method === "POST") {
        let b; try { b = await req.json(); } catch (e) { return json({ error: "bad_json" }, 400); }
        return json(await report(env, String(b.id), b.acc, b.matches || []));
      }
      return json({ error: "not_found" }, 404);
    }

    /* ---- для приложения ---- */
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
      const same = old.acc === acc;
      const r = {
        acc,
        mode: ["win", "none"].includes(body.mode) ? body.mode : "all",
        daily: !!body.daily,
        tz: Number.isFinite(+body.tz) ? Math.max(-840, Math.min(840, +body.tz)) : -180,
        last: same ? old.last || 0 : 0,     // 0 — первая проверка только запомнит последнюю игру
        lastAt: same ? old.lastAt || 0 : 0,
        day: same ? old.day || null : null,
        sumSent: old.sumSent || "",
      };
      await env.KV.put(key, JSON.stringify(r));
      if (!old.acc) await tg(env, "sendMessage", { chat_id: user.id, parse_mode: "HTML",
        text: "🔔 <b>Уведомления включены</b>\nНапишу через 5–20 минут после твоей следующей игры." + (r.daily ? "\nИтог дня — в 23:00." : "") + "\n\nВыключить: Настройки → Уведомления." });
      return json({ on: true, mode: r.mode, daily: r.daily });
    }
    return json({ error: "not_found" }, 404);
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(kickGithub(env));                                   // каждые 5 минут — запустить проверку игр
    if (new Date(event.scheduledTime).getUTCMinutes() < 5) ctx.waitUntil(summaries(env, event.scheduledTime));   // раз в час — итог дня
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

async function tg(env, method, payload) {
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  return r.json().catch(() => ({ ok: false }));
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
function matchText(m) {
  const w = won(m), min = Math.round(m.duration / 60), t = tip(m);
  return `${w ? "✅ <b>Победа</b>" : "❌ <b>Поражение</b>"} · ${esc(m.hero_name || "Герой")}\n` +
    `${m.kills}/${m.deaths}/${m.assists} · ${min} мин · ${typeName(m)}\n` +
    `${m.last_hits} добиваний · ${m.gold_per_min} GPM` + (t ? `\n\n${t}` : "");
}
const btn = id => ({ inline_keyboard: [[{ text: "Открыть разбор", web_app: { url: `${APP}?m=${id}` } }]] });
const localDate = (sec, tz) => new Date((sec - tz * 60) * 1000).toISOString().slice(0, 10);   // tz — как getTimezoneOffset()

/* ---------- новые матчи от GitHub Actions ---------- */
async function report(env, id, acc, matches) {
  const name = "u:" + id;
  const r = await env.KV.get(name, "json");
  if (!r || String(r.acc) !== String(acc)) return { ok: false, reason: "no_sub" };
  const list = matches.filter(m => m && Number.isFinite(+m.match_id)).sort((a, b) => a.match_id - b.match_id);
  if (!list.length) return { ok: true, sent: 0 };
  const top = list[list.length - 1];
  if (!r.last) {   // первая проверка: только запоминаем последнюю игру
    r.last = top.match_id; r.lastAt = top.start_time + (top.duration || 0);
    await env.KV.put(name, JSON.stringify(r)); return { ok: true, init: true };
  }
  let sent = 0;
  for (const m of list.filter(m => m.match_id > r.last).slice(-3)) {
    const d = localDate(m.start_time, r.tz);
    if (!r.day || r.day.d !== d) r.day = { d, w: 0, l: 0 };
    won(m) ? r.day.w++ : r.day.l++;
    if (r.mode === "all" || (r.mode === "win" && won(m))) {
      const res = await tg(env, "sendMessage", { chat_id: id, text: matchText(m), parse_mode: "HTML", reply_markup: btn(m.match_id) });
      if (!res.ok && res.error_code === 403) { await env.KV.delete(name); return { ok: false, reason: "blocked" }; }
      if (res.ok) sent++;
    }
    r.last = m.match_id; r.lastAt = m.start_time + (m.duration || 0);
  }
  await env.KV.put(name, JSON.stringify(r));
  return { ok: true, sent };
}

/* ---------- запуск проверки в GitHub Actions (у GitHub собственное расписание ненадёжное) ---------- */
async function kickGithub(env) {
  if (!env.GH_TOKEN) return;
  await fetch("https://api.github.com/repos/klimovkin/stopruin/actions/workflows/poll.yml/dispatches", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.GH_TOKEN}`, Accept: "application/vnd.github+json", "User-Agent": "stopruin-bot", "Content-Type": "application/json" },
    body: JSON.stringify({ ref: "main" }),
  }).then(async r => { if (r.status !== 204) console.log("github dispatch", r.status, (await r.text()).slice(0, 200)); })
    .catch(e => console.log("github dispatch error", e.message));
}

/* ---------- итог дня (раз в час) ---------- */
async function summaries(env, when) {
  const now = Math.floor(when / 1000);
  let cursor;
  do {
    const page = await env.KV.list({ prefix: "u:", cursor });
    cursor = page.list_complete ? null : page.cursor;
    for (const { name } of page.keys) {
      const r = await env.KV.get(name, "json");
      if (!r || !r.daily || !r.day) continue;
      const lt = new Date((now - r.tz * 60) * 1000), today = lt.toISOString().slice(0, 10);
      if (lt.getUTCHours() !== SUMMARY_HOUR || r.sumSent === today || r.day.d !== today || r.day.w + r.day.l === 0) continue;
      const { w, l } = r.day, n = w + l;
      const mood = w > l ? "День в плюс 👍" : w < l ? "День в минус. Завтра начни с одной спокойной игры." : "Ровно в ноль.";
      await tg(env, "sendMessage", { chat_id: name.slice(2), parse_mode: "HTML",
        text: `📊 <b>Итог дня</b>\n${n} ${plural(n, "игра", "игры", "игр")} · <b>${w}–${l}</b>\n${mood}`,
        reply_markup: { inline_keyboard: [[{ text: "Открыть прогресс", web_app: { url: `${APP}?tab=prog` } }]] } });
      r.sumSent = today;
      await env.KV.put(name, JSON.stringify(r));
    }
  } while (cursor);
}
