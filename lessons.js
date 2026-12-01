/* Уроки: карта уровней по рангам и викторина в стиле Duolingo.
   Вопросы — lessons-data.js (window.LESSONS). Прогресс хранится на устройстве. */
(() => {
  const H = k => `https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/heroes/${k}.png`;
  const I = k => `https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/items/${k}.png`;
  const MEDAL = (star, cls) => `<span class="ls-medal${cls ? " " + cls : ""}"><img src="https://www.opendota.com/assets/images/dota2/rank_icons/rank_icon_1.png" alt=""><img src="https://www.opendota.com/assets/images/dota2/rank_icons/rank_star_${star}.png" alt=""></span>`;
  const KIND = { choice: "Выбери ответ", tf: "Верно или нет?", heroes: "Выбери героя", items: "Выбери предмет", order: "Расставь по порядку", pairs: "Найди пары", slider: "Угадай число" };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const shuffle = a => a.map(x => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  const KEY = "sr-lessons";
  let P; try { P = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) {}
  P = P && P.st ? P : { st: {}, xp: 0 };
  const saveP = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {} };
  const key = (s, l) => s + "-" + l;
  const SEC = () => window.LESSONS || [];
  let S, L, qi, xp, right, sel, st, run;

  /* ---------- карта ---------- */
  function renderLessons() {
    const out = document.getElementById("lessonsOut"); if (!out) return;
    const secs = SEC();
    let ci = secs.findIndex((sec, si) => sec.levels.some((_, li) => !P.st[key(si, li)]));
    const all = ci < 0; if (all) ci = secs.length - 1;
    const cs = secs[ci], cd = cs.levels.filter((_, li) => P.st[key(ci, li)]).length, nx = secs[ci + 1];
    const got = Object.values(P.st).reduce((a, b) => a + b, 0), maxSt = Object.keys(P.st).length * 3;
    const hdr = document.querySelector(".top"); if (hdr) out.style.setProperty("--ls-top", hdr.offsetHeight + "px");
    let html = `<div class="ls-me">${MEDAL(cs.rank, "big")}
      <div class="ls-me-r"><b>${esc(cs.t)}</b><span>${all ? "Все уроки пройдены" : nx ? `${cd}/${cs.levels.length} до «${esc(nx.t)}»` : `${cd}/${cs.levels.length} уровней`}</span><i class="ls-pb"><i style="width:${cd / cs.levels.length * 100}%"></i></i></div>
      <div class="ls-me-s"><span><b class="g">★ ${got}/${maxSt}</b><small>звёзд</small></span><span><b>${P.xp}</b><small>опыта</small></span></div></div>`;
    let open = true, curShown = false;
    secs.forEach((sec, si) => {
      const done = sec.levels.filter((_, li) => P.st[key(si, li)]).length, unlocked = open;
      html += `<section class="ls-sect${unlocked ? "" : " locked"}"><div class="ls-rank">${MEDAL(sec.rank)}<div><b>${esc(sec.t)}</b><small>${unlocked ? `${done} из ${sec.levels.length} уровней` : "Пройди предыдущий ранг"}</small></div></div>
        <div class="ls-path">${sec.levels.map((lv, li) => {
          const k = key(si, li), isDone = !!P.st[k], isCur = unlocked && !isDone && !curShown && (li === 0 || !!P.st[key(si, li - 1)]);
          if (isCur) curShown = true;
          const state = isDone ? "done" : isCur ? "cur" : "lock";
          return `<div class="ls-lvl ${li % 2 ? "r" : "l"}"><div class="ls-info"><b>${esc(lv.t)}</b>${isDone ? `<span class="ls-stars">${"★".repeat(P.st[k])}${"☆".repeat(3 - P.st[k])}</span>` : isCur ? `${lv.q.length} вопросов` : ""}</div>
            <button type="button" class="ls-node ${state}" ${state === "lock" ? "disabled" : `data-ls="${si}-${li}"`} aria-label="${esc(lv.t)}"><span>${li + 1}</span></button>
            ${isCur ? `<button type="button" class="ls-start" data-ls="${si}-${li}">Начать</button>` : ""}</div>`;
        }).join("")}</div></section>`;
      open = unlocked && done === sec.levels.length;
    });
    out.innerHTML = html;
    const cur = out.querySelector(".ls-node.cur");
    if (cur) setTimeout(() => { if (cur.getBoundingClientRect().top > innerHeight * .7) cur.scrollIntoView({ block: "center" }); }, 60);
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("#lessonsOut [data-ls]"); if (!b) return;
    const [s, l] = b.dataset.ls.split("-").map(Number); start(s, l);
  });

  /* ---------- викторина (на весь экран поверх приложения) ---------- */
  function start(s, l) {
    S = s; L = l; qi = 0; xp = 0; right = 0;
    run = document.getElementById("lsRun");
    if (!run) { run = document.createElement("div"); run.id = "lsRun"; run.className = "ls-run"; document.body.appendChild(run); }
    run.hidden = false; document.documentElement.classList.add("ls-open");
    render();
  }
  function close() { if (run) run.hidden = true; document.documentElement.classList.remove("ls-open"); renderLessons(); }
  const lvl = () => SEC()[S].levels[L];
  function render() {
    const q = lvl().q[qi];
    sel = null; st = { order: [], pr: { l: null, r: null, done: 0 }, sl: q.min ?? 0 };
    const mix = q.o ? shuffle(q.o.map((x, i) => i)) : [];
    let body = "";
    if (q.k === "choice") body = `<div class="ls-opts">${mix.map(i => `<button type="button" class="ls-opt" data-o="${i}">${esc(q.o[i])}</button>`).join("")}</div>`;
    if (q.k === "tf") body = `<div class="ls-opts tf"><button type="button" class="ls-opt" data-o="1">Верно</button><button type="button" class="ls-opt" data-o="0">Неверно</button></div>`;
    if (q.k === "heroes") body = `<div class="ls-opts g2">${mix.map(i => `<button type="button" class="ls-opt tile" data-o="${i}"><img src="${H(q.o[i][0])}" alt="" width="256" height="144"><span>${esc(q.o[i][1])}</span></button>`).join("")}</div>`;
    if (q.k === "items") body = `<div class="ls-opts">${mix.map(i => `<button type="button" class="ls-opt" data-o="${i}"><img src="${I(q.o[i][0])}" alt=""><span>${esc(q.o[i][1])}</span></button>`).join("")}</div>`;
    if (q.k === "order") { st.mix = mix; body = `<div class="ls-olist" id="lsOlist"></div><div class="ls-opool" id="lsOpool"></div>`; }
    if (q.k === "pairs") { const Lm = shuffle(q.o.map((x, i) => i)), Rm = shuffle(q.o.map((x, i) => i));
      body = `<div class="ls-pairs">${Lm.map((li, n) => `<button type="button" class="ls-opt" data-pl="${li}">${esc(q.o[li][0])}</button><button type="button" class="ls-opt" data-pr="${Rm[n]}">${esc(q.o[Rm[n]][1])}</button>`).join("")}</div>`; }
    if (q.k === "slider") body = `<div class="ls-sl"><div class="ls-val" id="lsSlv">${st.sl} <small>${esc(q.unit)}</small></div><input type="range" id="lsSli" min="${q.min}" max="${q.max}" value="${st.sl}" aria-label="Ответ"><div class="ls-ends"><span>${q.min}</span><span>${q.max}</span></div></div>`;
    run.innerHTML = `<div class="ls-in"><div class="ls-top"><button type="button" class="ls-x" id="lsQuit" aria-label="Выйти">✕</button><i class="ls-bar"><i style="width:${qi / lvl().q.length * 100}%"></i></i><span class="ls-xp">${xp} оп.</span></div>
      <div class="ls-kind">${KIND[q.k]}</div><p class="ls-qt">${esc(q.t)}</p>${body}</div>
      <div class="ls-foot" id="lsFoot"><div class="ls-fin"><div class="ls-fb" id="lsFb" hidden></div><button type="button" class="ls-go" id="lsGo" disabled>Проверить</button></div></div>`;
    run.scrollTop = 0;
    run.querySelector("#lsQuit").onclick = close;
    const go = run.querySelector("#lsGo");
    go.onclick = () => st.checked ? next() : check();
    run.querySelectorAll("[data-o]").forEach(b => b.onclick = () => {
      if (st.checked) return;
      run.querySelectorAll("[data-o]").forEach(x => x.classList.remove("sel")); b.classList.add("sel"); sel = +b.dataset.o; go.disabled = false;
    });
    if (q.k === "order") drawOrder();
    if (q.k === "pairs") run.querySelectorAll("[data-pl],[data-pr]").forEach(b => b.onclick = () => {
      const side = b.dataset.pl != null ? "l" : "r", v = +(b.dataset.pl ?? b.dataset.pr);
      run.querySelectorAll(`[data-p${side}]`).forEach(x => x.classList.remove("sel")); b.classList.add("sel"); st.pr[side] = v;
      const { l, r } = st.pr; if (l == null || r == null) return;
      const Lb = run.querySelector(`[data-pl="${l}"]`), Rb = run.querySelector(`[data-pr="${r}"]`);
      if (l === r) { Lb.classList.add("done"); Rb.classList.add("done"); st.pr.done++; }
      else { st.pr.miss = true; [Lb, Rb].forEach(x => { x.classList.add("shake", "wrong"); setTimeout(() => x.classList.remove("shake", "wrong"), 450); }); }
      Lb.classList.remove("sel"); Rb.classList.remove("sel"); st.pr.l = st.pr.r = null;
      if (st.pr.done === q.o.length) { go.disabled = false; check(); }
    });
    if (q.k === "slider") { const s = run.querySelector("#lsSli"); s.oninput = () => { st.sl = +s.value; run.querySelector("#lsSlv").innerHTML = `${s.value} <small>${esc(q.unit)}</small>`; go.disabled = false; }; }
  }
  const oIcon = (q, i) => q.o[i][0] ? `<img src="${I(q.o[i][0])}" alt="">` : `<span class="em">${q.o[i][2]}</span>`;
  function drawOrder() {
    const q = lvl().q[qi], n = q.o.length;
    run.querySelector("#lsOlist").innerHTML = Array.from({ length: n }, (_, k) => {
      const i = st.order[k];
      return i == null ? `<div class="ls-slot"><span class="n">${k + 1}</span></div>`
        : `<button type="button" class="ls-slot fill" data-back="${k}"><span class="n">${k + 1}</span>${oIcon(q, i)}<span>${esc(q.o[i][1])}</span><span class="rm">↩</span></button>`;
    }).join("");
    run.querySelector("#lsOpool").innerHTML = st.mix.map(i => `<button type="button" class="ls-chip${st.order.includes(i) ? " used" : ""}" data-c="${i}">${oIcon(q, i)}<span>${esc(q.o[i][1])}</span></button>`).join("");
    run.querySelectorAll("[data-c]").forEach(c => c.onclick = () => { if (st.checked) return; st.order.push(+c.dataset.c); drawOrder(); });
    run.querySelectorAll("[data-back]").forEach(c => c.onclick = () => { if (st.checked) return; st.order.splice(+c.dataset.back, 1); drawOrder(); });
    run.querySelector("#lsGo").disabled = st.order.length < n;
  }
  function check() {
    const q = lvl().q[qi]; let ok;
    if (q.k === "choice" || q.k === "items" || q.k === "heroes") ok = sel === q.a;
    if (q.k === "tf") ok = (sel === 1) === q.a;
    if (q.k === "order") ok = st.order.every((v, i) => v === i);
    if (q.k === "pairs") ok = !st.pr.miss;
    if (q.k === "slider") ok = st.sl === q.a;
    st.checked = true; if (ok) { right++; xp += 10; }
    if (["choice", "items", "heroes", "tf"].includes(q.k)) run.querySelectorAll("[data-o]").forEach(b => { const i = +b.dataset.o;
      const good = q.k === "tf" ? (i === 1) === q.a : i === q.a;
      if (good) b.classList.add("right"); else if (i === sel) b.classList.add("wrong"); });
    if (q.k === "order") run.querySelectorAll(".ls-slot.fill").forEach((s, k) => s.classList.add(st.order[k] === k ? "right" : "wrong"));
    if (q.k === "slider") run.querySelector("#lsSlv").insertAdjacentHTML("beforeend", `<div class="ls-ans ${ok ? "ok" : "bad"}">ответ: ${q.a} ${esc(q.unit)}</div>`);
    run.querySelector("#lsFoot").className = "ls-foot " + (ok ? "ok" : "bad");
    const fb = run.querySelector("#lsFb"); fb.hidden = false;
    fb.innerHTML = `<b>${ok ? "Верно" : "Неверно"}</b><p>${esc(q.ex)}</p>`;
    const go = run.querySelector("#lsGo"); go.textContent = "Дальше"; go.disabled = false;
    run.querySelector(".ls-xp").textContent = xp + " оп.";
  }
  function next() {
    const lv = lvl(); qi++;
    if (qi < lv.q.length) { render(); return; }
    const n = lv.q.length, need = Math.ceil(n * 0.6), stars = right === n ? 3 : right >= n - 1 ? 2 : right >= need ? 1 : 0, k = key(S, L);
    if (stars) P.st[k] = Math.max(P.st[k] || 0, stars);
    P.xp += xp; saveP();
    run.innerHTML = `<div class="ls-in ls-end"><div class="ls-big">${stars ? "★".repeat(stars) + "☆".repeat(3 - stars) : "☆☆☆"}</div>
      <h2>${stars === 3 ? "Без ошибок!" : stars ? "Уровень пройден" : "Почти получилось"}</h2>
      <p>${esc(SEC()[S].t)} · ${esc(lv.t)}${stars ? "" : ` · нужно ${need} верных из ${n}`}</p>
      <div class="ls-row"><div><b>${right}/${n}</b><span>верно</span></div><div><b>+${xp}</b><span>опыта</span></div></div>
      <button type="button" class="ls-go" id="lsBack">${stars ? "К урокам" : "Ещё раз"}</button></div>`;
    run.querySelector("#lsBack").onclick = () => stars ? close() : start(S, L);
  }
  window.renderLessons = renderLessons;
  window.lessonsOpen = () => !!(run && !run.hidden);
  window.lessonsClose = close;
})();
