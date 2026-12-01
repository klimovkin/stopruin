/* Telegram Mini App: работает только когда приложение открыто внутри Telegram */
(() => {
  const inTg = /tgWebApp/.test(location.hash + location.search) || window.TelegramWebviewProxy || sessionStorage.getItem("in-tg");
  if (!inTg) return;
  try { sessionStorage.setItem("in-tg", "1"); } catch (e) {}
  const sc = document.createElement("script");
  sc.src = "https://telegram.org/js/telegram-web-app.js?59";
  sc.onload = init; document.head.appendChild(sc);
})();

function init() {
  const tg = window.Telegram && window.Telegram.WebApp;
  const SR = window.SR;
  if (!tg || !tg.initData || !SR) return;
  window.TGA = tg;
  document.documentElement.dataset.tg = "1";
  tg.ready(); tg.expand();
  try { tg.disableVerticalSwipes && tg.disableVerticalSwipes(); } catch (e) {}

  /* цвет шапки и фона Telegram — как у приложения */
  const paint = () => {
    const bg = getComputedStyle(document.body).backgroundColor;
    const hex = (bg.match(/\d+/g) || []).slice(0, 3).map(n => (+n).toString(16).padStart(2, "0")).join("");
    if (hex.length === 6) { try { tg.setHeaderColor("#" + hex); tg.setBackgroundColor("#" + hex); tg.setBottomBarColor && tg.setBottomBarColor("#" + hex); } catch (e) {} }
  };
  paint(); new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "style"] });
  tg.onEvent("themeChanged", paint);

  /* системная кнопка «назад» Telegram в разборе матча */
  const back = document.getElementById("backBtn");
  const syncBack = () => back.hidden ? tg.BackButton.hide() : tg.BackButton.show();
  new MutationObserver(syncBack).observe(back, { attributes: true, attributeFilter: ["hidden"] });
  tg.BackButton.onClick(() => SR.goBack());
  syncBack();

  /* раздел «Уведомления» в настройках знает, что мы в Telegram */
  if (!document.getElementById("tab-me").hidden) SR.renderMe();

  /* облако Telegram: аккаунт, MMR и настройки видны на всех устройствах */
  const cs = tg.CloudStorage; if (!cs || !tg.isVersionAtLeast || !tg.isVersionAtLeast("6.9")) return;
  const pick = () => { const S = SR.S; return JSON.stringify({ account: S.account, nick: S.nick || null, mmr: S.mmr, ui: S.ui }); };
  let last = null, t = 0;
  const push = () => { clearTimeout(t); t = setTimeout(() => { const v = pick(); if (v !== last && v.length < 4000) { last = v; cs.setItem("prefs", v, () => {}); } }, 800); };
  cs.getItem("prefs", (err, v) => {
    window.onSave = push;
    if (err || !v) { push(); return; }
    last = v;
    let o; try { o = JSON.parse(v); } catch (e) { return; }
    const S = SR.S;
    if (!S.account && o.account) {
      S.account = o.account; S.nick = o.nick; if (o.mmr != null) S.mmr = o.mmr;
      if (o.ui) S.ui = Object.assign(S.ui || {}, o.ui);
      SR.save(); location.reload();
    }
  });
}
