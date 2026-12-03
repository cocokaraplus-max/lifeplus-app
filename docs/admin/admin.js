/* LIFE PLUS 予約管理（HIROさんと、招待した人）  marker: lifeplus-admin-ui-v1 / staff-ui-v1 / admin-device-v1
   タブ：今日（15分刻みの予約表・×で止める）／確認待ち／休み／お客さま
   操作はすべて関所（API_URL の admin_*）を通す。HIROさん以外の LINE では関所が断る。 */
(function () {
  "use strict";
  var CFG = window.LP_CONFIG || {};
  var $app = document.getElementById("app");
  var $toast = document.getElementById("toast");
  var $sheet = document.getElementById("sheet");
  var $sb = document.getElementById("sheet-body");

  var A = {
    init: null,        // admin_init の結果
    tab: "day",
    date: null,        // 予約表の日（YYYY-MM-DD）
    day: null,         // admin_day の結果
    offMonth: null,    // 休みカレンダーの月（YYYY-MM）
    closures: [],      // これからの休み
    offPick: null,     // lifeplus-closure-notice-v1: 期間を選んでいる途中（{ start: YYYY-MM-DD か null }）
    q: "", filter: "", // お客さまの検索
    dev: "",           // お店の端末の合鍵（LINE を使わずに開くとき）  admin-device-v1
  };
  var DEV_KEY = "lp_admin_device";
  function readDev() { try { return localStorage.getItem(DEV_KEY) || ""; } catch (_) { return ""; } }
  function saveDev(t) { try { localStorage.setItem(DEV_KEY, t); } catch (_) { /* 覚えられない端末では、開いている間だけ使える */ } }
  function clearDev() { A.dev = ""; try { localStorage.removeItem(DEV_KEY); } catch (_) { /* 何もしない */ } }
  var ROW = 46;        // 15分の高さ（admin.css の --row と同じ）

  var ERR = {
    not_admin: "このLINEでは管理画面を開けません。",
    no_permission: "この操作はできない設定になっています。HIROさんに頼んでください。",
    invite_invalid: "この招待リンクは使えません。HIROさんに新しいリンクをもらってください。",
    invite_expired: "この招待リンクは期限が切れています。HIROさんに新しいリンクをもらってください。",
    invite_self: "HIROさんのLINEでは招待リンクは使えません（もう全部できます）。",
    invite_already_staff: "このLINEはすでに参加しています。",
    label_required: "呼び名を入れてください。",
    staff_not_found: "この人は見つかりませんでした。",
    booking_active: "まだ有効な予約です。先に「取り消す」をしてから消してください。",
    no_token: "LINEのログインが切れました。開き直してください。",
    token_invalid: "LINEのログインが切れました。開き直してください。",
    booking_not_pending: "この予約はもう確認済みです。",
    booking_not_found: "この予約は見つかりませんでした。",
    customer_not_found: "このお客さまは見つかりませんでした。",
    merge_both_line: "どちらもLINEでつながっている方なので、まとめられません。",   // lifeplus-cust-merge-v1
    merge_chart_choose: "カルテ番号が2つあります。残す番号を選んでください。",
    site_voice_name: "呼び名を入れてください。",   // lifeplus-site-voices-v1
    site_video_invalid: "動画の URL が読めませんでした。YouTube の「共有」でコピーした URL を貼ってください。",
    chart_dup: "このカルテ番号は、ほかの方に使われています。番号を確かめてください。",   // lifeplus-chart-no-v1
    closure_not_found: "この休みは見つかりませんでした。もう外されているかもしれません。",   // lifeplus-closure-notice-v1
    extra_overlap: "この日は、その時間にもう臨時の受付が入っています。",   // lifeplus-extra-hours-v1
    extra_not_found: "この臨時の受付は見つかりませんでした。もう外されているかもしれません。",
    slot_not_available: "その時間はもう埋まっています。別の時間を選んでください。",
    customer_blocked: "ブロック中のお客さまです。先にブロックを外してください。",
    name_required: "お名前を入れてください。",
    phone_invalid: "電話番号は数字10〜11桁で入れてください。",
    kana_invalid: "フリガナはカタカナ（ひらがなでも可）で入れてください。",   // lifeplus-cust-edit-v1
    menu_not_found: "このメニューは使えません。",
    menu_name_required: "メニューの名前を入れてください。",   // lifeplus-menu-edit-v1
    menu_time_invalid: "時間は15分きざみで選んでください。",
    menu_in_use: "このメニューは予約に使ったことがあるので消せません。「予約ページに出す」を外して止めてください。",
    message_required: "送る文を入れてください。",
    no_line: "このお客さまはLINEでつながっていないため送れません。",
    send_failed: "LINEへの送信に失敗しました。少しおいてもう一度お試しください。",
    bad_request: "うまく送れませんでした。入力を確かめてください。",
    server_error: "うまく送れませんでした。少しおいてお試しください。",
    network: "通信がうまくいきませんでした。電波の良いところでもう一度お試しください。",
    // lifeplus-settings-v1
    hours_invalid: "時間の入れ方がおかしいところがあります（15分きざみ・終わりは始まりより後）。",
    hours_overlap: "同じ曜日で重なっている時間があります。重ならないようにしてください。",
    settings_invalid: "決まりごとの数字がおかしいところがあります。",
    // admin-device-v1
    device_invalid: "この端末の登録が外れています。HIROさんに新しい番号をもらって、登録し直してください。",
    pair_invalid: "番号が違うか、期限（15分）が切れています。HIROさんに新しい番号をもらってください。",
    pair_too_many: "番号の入れ間違いが続いたため、しばらく登録できません。1時間ほどおいてください。",
    device_not_found: "この端末は見つかりませんでした。",
    // customer-delete-staff-v1
    customer_has_line: "LINEでつながっているお客さまは、HIROさんの画面から消してください。",
    customer_has_booking: "これからの予約が入っています。先に予約を取り消してから消してください。",
    // lifeplus-site-cms-v1
    site_date_invalid: "日付を入れてください。",
    site_title_required: "題名（名前）を入れてください。",
    site_job_business: "どの事業の募集かを選んでください。",
    site_hours_required: "利用時間を1つは入れてください。",
    site_price_invalid: "料金は0円以上の数字で入れてください。",
    site_menu_dup: "同じ名前のメニューがあります。名前を変えてください。",
    site_not_found: "見つかりませんでした。画面を読み込み直してください。",
    site_photo_slot: "その場所には写真を入れられません。",
    site_photo_type: "写真として読み込めませんでした。JPEG か PNG の写真を選んでください。",
    site_photo_size: "写真が大きすぎます（3MBまで）。",
    site_photo_upload: "写真を置けませんでした。少しおいてお試しください。",
  };
  var WD = ["日", "月", "火", "水", "木", "金", "土"];
  var STATUS = { pending: "確認待ち", confirmed: "確定", done: "来院済み", no_show: "無断キャンセル", late_cancel: "直前キャンセル", cancelled: "取消", rejected: "お断り" };
  var TEMPLATES = [
    ["確認", "ご予約ありがとうございます。当日お待ちしております。"],
    ["遅れ", "申し訳ありません。本日少し遅れております。もうしばらくお待ちください。"],
    ["日時変更", "申し訳ありませんが、ご予約の日時を変更していただけますでしょうか。ご都合のよい日時をこのトークでお知らせください。"],
    ["お礼", "本日はご来院ありがとうございました。またのお越しをお待ちしております。"],
  ];

  // ---------- 小道具 ----------
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function on(sel, fn, root) { $$(sel, root).forEach(function (el) { el.onclick = function (ev) { fn(el, ev); }; }); }
  function toMin(t) { var p = String(t).split(":"); return Number(p[0]) * 60 + Number(p[1]); }
  function hm(m) { return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); }
  function ymdUTC(d) { return d.toISOString().slice(0, 10); }
  function addDays(ymd, n) { var d = new Date(ymd + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return ymdUTC(d); }
  function wdOf(ymd) { return new Date(ymd + "T00:00:00Z").getUTCDay(); }
  function mdj(ymd) { var p = ymd.split("-"); return Number(p[1]) + "月" + Number(p[2]) + "日"; }
  function mds(ymd) { var p = ymd.split("-"); return Number(p[1]) + "/" + Number(p[2]); }
  function dayText(ymd) { return mdj(ymd) + "（" + WD[wdOf(ymd)] + "）"; }
  function yen(n) { return n == null ? "保険診療" : Number(n).toLocaleString("ja-JP") + "円"; }
  /* lifeplus-jiyu-menu-v1: 料金の出し方。料金が無いメニューのうち、保険外（自由診療）は「施術内容により異なります」 */
  function priceText(n, name) {
    if (n != null) return Number(n).toLocaleString("ja-JP") + "円";
    return /保険外|自由診療|自費/.test(String(name || "")) ? "施術内容により異なります" : "保険診療";
  }
  function telHref(p) { return "tel:" + String(p || "").replace(/[^0-9+]/g, ""); }
  function telText(p) {
    var d = String(p || "").replace(/[^0-9]/g, "");
    if (d.length === 11) return d.slice(0, 3) + "-" + d.slice(3, 7) + "-" + d.slice(7);
    if (d.length === 10) return d.slice(0, 2) === "03" || d.slice(0, 2) === "06" ? d.slice(0, 2) + "-" + d.slice(2, 6) + "-" + d.slice(6) : d.slice(0, 4) + "-" + d.slice(4, 6) + "-" + d.slice(6);
    return p || "";
  }
  // lifeplus-hours-kind-v1: hoursOf＝お客さまに見せる受付時間、staffHoursOf＝手入力だけの時間
  function hoursOf(ymd) {
    var w = wdOf(ymd) === 0 ? 7 : wdOf(ymd);
    return (A.init.hours || []).filter(function (h) { return h.weekday === w && (h.kind || "public") === "public"; })
      .concat(extrasOn(ymd).filter(function (x) { return x.kind === "public"; }));   // lifeplus-extra-hours-v1
  }
  function staffHoursOf(ymd) {
    var w = wdOf(ymd) === 0 ? 7 : wdOf(ymd);
    return (A.init.hours || []).filter(function (h) { return h.weekday === w && h.kind === "staff"; })
      .concat(extrasOn(ymd).filter(function (x) { return x.kind === "staff"; }));   // lifeplus-extra-hours-v1
  }
  // lifeplus-extra-hours-v1: 臨時の受付日（いつもは受付のない日に、その日だけ足した受付時間）
  function extrasOn(ymd) { return (A.init.extras || []).filter(function (x) { return x.date === ymd; }); }
  function weeklyHoursOf(ymd) {
    var w = wdOf(ymd) === 0 ? 7 : wdOf(ymd);
    return (A.init.hours || []).filter(function (h) { return h.weekday === w; });
  }
  function refreshExtras() { return api("admin_init").then(function (d) { A.init.extras = d.extras; }); }
  // できること（HIROさんは全部）
  function can(p) { var me = A.init && A.init.me; return !!me && (me.owner || me.perms.indexOf(p) >= 0); }
  function owner() { return !!(A.init && A.init.me && A.init.me.owner); }
  var PERM_LABELS = [
    ["closures", "休み・×の設定", "休み"],
    ["bookings", "予約の確定・取消・来院の記録・手で予約", "予約"],
    ["customers", "お客さまの名簿・メモ・LINE連絡", "お客さま"],
    ["notify", "予約・キャンセルのLINE通知を受け取る", "通知"],
    // device-perms-v2: お店の端末だけが持てる（LINE のスタッフには出さない）
    ["staff", "スタッフ・お店の端末の管理（追加・外す）", "スタッフ"],
    ["settings", "受付時間・予約の決まりごとの設定", "設定"],
    // lifeplus-site-cms-v1: LINE のスタッフにも、お店の端末にも渡せる
    ["site", "ホームページの変更（お知らせ・求人・料金・写真など）", "HP"],
  ];
  var STAFF_PERMS = PERM_LABELS.filter(function (p) { return p[0] !== "staff" && p[0] !== "settings"; });
  function bizClass(id) { return id === "mominoki" ? "mo" : "bc"; }
  function bizName(id) { var b = (A.init.businesses || []).filter(function (x) { return x.id === id; })[0]; return b ? b.name : ""; }
  function isPast(b) { return Date.parse(b.startsAt) <= Date.now(); }
  function toast(msg) {
    $toast.textContent = msg; $toast.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(function () { $toast.hidden = true; }, 4500);
  }

  // ---------- 関所 ----------
  function api(action, payload) {
    var body = Object.assign({ action: action }, A.dev ? { deviceToken: A.dev } : { idToken: liff.getIDToken() }, payload || {});
    return fetch(CFG.API_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) {
        return r.json().catch(function () { return { error: "server_error" }; }).then(function (j) {
          if (r.ok) return j;
          var e = new Error(j.error || "server_error"); e.code = j.error || "server_error"; throw e;
        });
      }, function () { var e = new Error("network"); e.code = "network"; throw e; });
  }
  function fail(e) {
    var code = (e && e.code) || "server_error";
    if (code === "no_token" || code === "token_invalid") { relogin(); return code; }
    if (code === "device_invalid") { clearDev(); showPair(ERR.device_invalid); return code; }
    toast(ERR[code] || ERR.server_error);
    return code;
  }
  function relogin() {
    if (A.dev) { clearDev(); showPair(ERR.device_invalid); return; }
    if (liff.isInClient()) { location.reload(); return; }
    try { liff.logout(); } catch (_) { /* 何もしない */ }
    liff.login({ redirectUri: location.href });
  }
  // ボタンを押している間は二度押しできないようにする
  function busy(btn, p) {
    if (btn) btn.disabled = true;
    return p.then(function (r) { if (btn) btn.disabled = false; return r; }, function (e) { if (btn) btn.disabled = false; throw e; });
  }

  // ---------- 下から出る画面 ----------
  function openSheet(html) {
    $sb.innerHTML = html; $sheet.hidden = false;
    $(".sheet", $sheet).scrollTop = 0;
    document.body.style.overflow = "hidden";
  }
  function closeSheet() { $sheet.hidden = true; $sb.innerHTML = ""; document.body.style.overflow = ""; }
  $$("[data-close]", $sheet).forEach(function (el) { el.onclick = closeSheet; });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$sheet.hidden) closeSheet(); });

  // ---------- 枠（上の帯・下のタブ） ----------
  var ICONS = {
    day: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>',
    pending: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    off: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/></svg>',
    cust: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.8c1.6.9 2.6 2.6 3 5.2"/></svg>',
    staff: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/><path d="M19 3v5M16.5 5.5h5"/></svg>',
    site: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18"/></svg>',
    set: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg>',
  };
  function sizes() {
    return '<div class="sizes" role="group" aria-label="文字の大きさ">' +
      [[1, "標準"], [1.2, "大"], [1.4, "特大"]].map(function (s) {
        return '<button data-size="' + s[0] + '" aria-pressed="' + (zoom() === s[0]) + '">' + s[1] + "</button>";
      }).join("") + "</div>";
  }
  function frame(barInner, mainHtml, extra) {
    var pc = A.day ? A.day.pendingCount : A.init.pendingCount;
    var tabs = [["day", "予約表"], ["pending", "確認待ち"], ["off", "休み"], ["cust", "お客さま"], ["site", "HP"], ["staff", "スタッフ"], ["set", "設定"]].filter(function (t) {
      return t[0] === "off" ? can("closures") : t[0] === "cust" ? can("customers") : t[0] === "staff" ? can("staff") : t[0] === "set" ? can("settings") : t[0] === "site" ? can("site") : true;   // device-perms-v2 / lifeplus-site-cms-v1
    }).map(function (t) {
      return '<button data-tab="' + t[0] + '" class="' + (A.tab === t[0] ? "on" : "") + '"' + (A.tab === t[0] ? ' aria-current="page"' : "") + ">" +
        ICONS[t[0]] + t[1] + (t[0] === "pending" && pc ? '<span class="badge">' + pc + "</span>" : "") + "</button>";
    }).join("");
    $app.innerHTML =
      '<header class="bar"><div class="bar-top"><span><b>LIFE PLUS</b>　予約管理' + (owner() ? "" : "（" + esc(A.init.me.label) + "）") + "</span>" +
      sizes() + (A.dev ? '<button class="gear" id="devgear" aria-label="この端末の設定">⚙</button>' : "") + "</div>" + barInner + "</header>" +
      "<main>" + mainHtml + "</main>" + (extra || "") +
      '<nav class="tabs" aria-label="切り替え">' + tabs + "</nav>";
    on("[data-tab]", function (b) { go(b.getAttribute("data-tab")); });
    on("[data-size]", function (b) { setZoom(Number(b.getAttribute("data-size"))); });
    // admin-device-v3: 「登録を外す」は、うっかり押さないよう⚙の中にしまう
    if ($("#devgear")) $("#devgear").onclick = function () {
      openSheet("<h3>この端末の設定</h3>" +
        '<p class="note">この端末は「' + esc(A.init.me.label) + '」として登録されています。LINEを使わずに予約管理を開けます。</p>' +
        '<div class="danger-zone" style="text-align:center;margin-top:24px"><button class="link red" id="devout">この端末の登録を外す</button></div>' +
        '<button class="btn gray wide" id="devclose">閉じる</button>');
      $("#devclose").onclick = closeSheet;
      $("#devout").onclick = function () {
        confirmSheet("この端末の登録を外しますか？", "外すと、この端末では管理画面を開けなくなります。また使うときは、HIROさんに新しい番号をもらいます。", "外す", function () {
          return api("admin_device_forget").then(function () { clearDev(); closeSheet(); showPair("登録を外しました。"); });
        });
      };
    };
  }
  function go(tab) {
    A.tab = tab; window.scrollTo(0, 0);
    if (tab === "day") return loadDay(A.date);
    if (tab === "pending") return showPending();
    if (tab === "off") return showOff();
    if (tab === "staff") return showStaff();
    if (tab === "set") return showSettings();   // lifeplus-settings-v1
    if (tab === "site") return showSite();      // lifeplus-site-cms-v1
    return showCustomers();
  }
  function loadingMain(title) {
    frame('<div class="day"><h1 class="title">' + esc(title) + "</h1></div>", '<div class="boot"><div class="spinner" aria-hidden="true"></div></div>');
  }

  // =============================================================
  // 予約表（その日の15分刻み）
  // =============================================================
  function loadDay(date) {
    A.date = date;
    return api("admin_day", { date: date }).then(function (d) { A.day = d; if (A.tab === "day") renderDay(); }, fail);
  }
  function refresh() { return A.tab === "day" ? loadDay(A.date) : go(A.tab); }

  function renderDay() {
    var d = A.day, bs = d.bookings, live = bs.filter(function (b) { return b.status === "pending" || b.status === "confirmed"; });
    var hours = d.hours, sh = d.staffHours || [];   // lifeplus-hours-kind-v1
    var bar =
      '<div class="day"><button class="arrow" id="dp" aria-label="前の日"><i class=icl></i></button>' +
      "<h1>" + mdj(d.date) + "<small>（" + esc(d.weekday) + "）</small></h1>" +
      (d.date !== A.init.today ? '<button class="today-btn" id="dt">今日</button>' : "") +
      '<button class="today-btn" id="dm" aria-label="カレンダーで日を選ぶ">月</button>' +
      '<button class="arrow" id="dn" aria-label="次の日"><i class=icr></i></button></div>' +
      '<div class="sub">' + (hours.length || sh.length ?
        (hours.length ? hours.map(function (h) { return h.open + "〜" + h.close; }).join("・") : "受付なし") +
        (sh.length ? '<span class="sub-staff">　手入力だけ ' + sh.map(function (h) { return h.open + "〜" + h.close; }).join("・") + "</span>" : "") +
        "　予約 " + live.length + "件" : "受付のない曜日です") + "</div>";

    var h = "";
    // lifeplus-off-label-v1: 1日まるごとの休みの日は、上に大きく「終日お休み　年末年始のお休み」と出す
    var allOff = d.closures.filter(function (c) { return c.from === "00:00" && c.to === "24:00"; })[0];
    if (allOff) h += '<div class="off-banner"><b>終日お休み</b>' + (offText(allOff) ? "<span>" + esc(allOff.notice || allOff.note) + (allOff.notice && allOff.note ? "（" + esc(allOff.note) + "）" : "") + "</span>" : "") + "</div>";
    if (d.pendingCount) {
      h += '<button class="wait" id="gowait"><span class="n">' + d.pendingCount + '</span><span class="t">確認待ちの予約があります<br>（初めての方・仮予約）</span><span class="go">見る</span></button>';
    }
    if (!hours.length && !sh.length) {
      h += '<div class="closed-day">この曜日は受付時間がありません。</div>';
      if (bs.length) h += bs.map(cardOf).join("");
    } else {
      h += '<div class="legend"><span><i class="sw mo"></i>接骨院</span><span><i class="sw bc"></i>ボディケア</span><span><i class="sw pd"></i>確認待ち</span><span><i class="sw x"></i>×（受けない）</span>' +
        (sh.length ? '<span><i class="sw st"></i>手入力だけ（お客さまには見えない）</span>' : "") + "</div>";
      h += timeline(d);
      if (can("bookings") || can("closures")) h += '<p class="note">空いている枠を押すと、' + (can("bookings") && can("closures") ? "予約を入れたり×にしたり" : can("bookings") ? "予約を入れることが" : "×にすることが") + "できます。</p>";
    }
    frame(bar, h, can("bookings") ? '<button class="fab" id="fab" aria-label="予約を手で入れる" data-v="lifeplus-admin-ipad-v1"><i class=icp></i></button>' : "");
    $("#dp").onclick = function () { loadDay(addDays(A.date, -1)); };
    $("#dn").onclick = function () { loadDay(addDays(A.date, 1)); };
    if ($("#dt")) $("#dt").onclick = function () { loadDay(A.init.today); };
    $("#dm").onclick = function () { monthSheet(A.date.slice(0, 7)); };
    if ($("#gowait")) $("#gowait").onclick = function () { go("pending"); };
    if ($("#fab")) $("#fab").onclick = function () { bookForm({ date: A.date }); };
    on("[data-bk]", function (el) { slip(el.getAttribute("data-bk")); });
    on("[data-free]", function (el) { freeSlot(el.getAttribute("data-free"), el.getAttribute("data-staff") === "1"); });
    on("button[data-x]", function (el) { xSheet(el.getAttribute("data-x")); });
  }

  function timeline(d) {
    var allH = d.hours.concat(d.staffHours || []);   // lifeplus-hours-kind-v1: 手入力だけの時間も表に入れる
    var open = Math.min.apply(null, allH.map(function (h) { return toMin(h.open); }));
    var close = Math.max.apply(null, allH.map(function (h) { return toMin(h.close); }));
    // 時間外の予約（手入力など）もはみ出さないように広げる
    d.bookings.forEach(function (b) { open = Math.min(open, toMin(b.time)); close = Math.max(close, toMin(b.blockUntil) || toMin(b.endTime)); });
    open = Math.floor(open / 15) * 15; close = Math.ceil(close / 15) * 15;
    var y = function (m) { return (m - open) / 15 * ROW; };
    var inHours = function (m) { return d.hours.some(function (h) { return m >= toMin(h.open) && m + 15 <= toMin(h.close); }); };
    var inStaff = function (m) { return (d.staffHours || []).some(function (h) { return m >= toMin(h.open) && m + 15 <= toMin(h.close); }); };
    var busyAt = function (m) {
      return d.bookings.some(function (b) {
        if (b.status === "cancelled" || b.status === "rejected") return false;
        var s = toMin(b.time), e = toMin(b.blockUntil) || toMin(b.endTime);
        if (e <= s) e = 24 * 60;
        return s < m + 15 && m < e;
      }) || d.closures.some(function (c) { return toMin(c.from) < m + 15 && m < toMin(c.to); });
    };
    var h = '<div class="tl" style="height:' + (y(close) + 10) + 'px">';
    for (var m = open; m < close; m += 15) {
      var st = !inHours(m) && inStaff(m);
      h += '<div class="row' + (m % 60 === 0 ? " hour" : "") + (st ? " staff" : !inHours(m) ? " outside" : "") + '" style="position:absolute;left:0;right:0;top:' + y(m) + 'px"><span class="lb">' + hm(m) + "</span>" +
        (inHours(m) && !busyAt(m) && (can("bookings") || can("closures")) ? '<button class="free" data-free="' + hm(m) + '" aria-label="' + hm(m) + ' 空き">空き</button>' : "") +
        (st && !busyAt(m) && can("bookings") ? '<button class="free staff" data-free="' + hm(m) + '" data-staff="1" aria-label="' + hm(m) + ' 手入力だけ">手入力だけ</button>' : "") + "</div>";
    }
    h += '<div class="row hour end" style="position:absolute;left:0;right:0;top:' + y(close) + 'px"><span class="lb">' + hm(close) + "</span></div>";
    d.closures.forEach(function (c) {
      var s = Math.max(open, toMin(c.from)), e = Math.min(close, toMin(c.to));
      if (e <= s) return;
      var tag = can("closures") ? "button" : "div";
      h += "<" + tag + ' class="xblk" data-x="' + esc(c.id) + '" style="display:flex;align-items:center;top:' + (y(s) + 3) + "px;height:" + (y(e) - y(s) - 6) + 'px">× ' +
        esc(c.from === "00:00" && c.to === "24:00" ? "終日お休み" : c.from + "〜" + c.to) + (c.notice ? "　" + esc(c.notice) : "") + (c.note ? "　" + esc(c.note) : "") + "</" + tag + ">";   // lifeplus-off-label-v1
    });
    /* lifeplus-overlap-v1: 時間が重なった予約は横に並べる（lane＝何列目、lanes＝その重なりの列の数） */
    var lane = {}, lanes = {};
    (function () {
      var live = d.bookings.filter(function (b) { return b.status !== "cancelled" && b.status !== "rejected"; }).map(function (b) {
        var s = toMin(b.time), e = toMin(b.blockUntil) || toMin(b.endTime);
        if (e <= s) e = s + (b.durationMin || 15);
        return { id: b.id, s: s, e: e };
      }).sort(function (x, z) { return x.s - z.s || x.e - z.e; });
      var group = [], ends = [], gEnd = -1;
      var flush = function () { group.forEach(function (x) { lanes[x.id] = ends.length; }); group = []; ends = []; gEnd = -1; };
      live.forEach(function (x) {
        if (x.s >= gEnd) flush();
        var i = 0; while (i < ends.length && ends[i] > x.s) i++;
        ends[i] = x.e; lane[x.id] = i; group.push(x); gEnd = Math.max(gEnd, x.e);
      });
      flush();
    })();
    var lanePos = function (id) {
      var n = lanes[id] || 1, i = lane[id] || 0;
      return n > 1 ? "left:calc(54px + (100% - 54px) * " + i + " / " + n + ");right:auto;width:calc((100% - 54px) / " + n + " - 4px);" : "";
    };
    d.bookings.forEach(function (b) {
      var s = toMin(b.time), e = toMin(b.endTime), bu = toMin(b.blockUntil);
      if (e <= s) e = s + (b.durationMin || 15);
      var one = e - s <= 15;
      if (bu > e && (b.status === "pending" || b.status === "confirmed")) {
        h += '<div class="clean" style="' + lanePos(b.id) + 'top:' + y(e) + "px;height:" + (y(bu) - y(e) - 3) + 'px" aria-hidden="true">片付け・準備</div>';   // lifeplus-overlap-v1
      }
      var tags = "";
      if (b.status === "pending") tags += '<span class="tag">確認待ち</span>';
      if (b.status === "done") tags += '<span class="tag">来院</span>';
      if (b.status === "no_show") tags += '<span class="tag red">無断</span>';
      if (b.status === "late_cancel") tags += '<span class="tag red">直前取消</span>';
      if (b.status !== "pending" && !b.customer.isReturning) tags += '<span class="tag">初めて</span>';
      if (b.customer.noShows) tags += '<span class="tag red">無断' + b.customer.noShows + "回</span>";
      h += '<button class="bk ' + bizClass(b.businessId) + " " + esc(b.status) + (one ? " one" : "") + '" data-bk="' + esc(b.id) + '" style="' + lanePos(b.id) + 'top:' + (y(s) + 2) + "px;height:" + (y(e) - y(s) - 4) + 'px">' +   /* lifeplus-overlap-v1 */
        '<span class="who">' + esc(b.customer.name || "（名前なし）") + tags + "</span>" +
        '<span class="what">' + esc(b.time + "〜" + b.endTime + "　" + b.menuName) + "</span></button>";
    });
    if (d.date === A.init.today) {
      var now = new Date(Date.now() + 9 * 3600000), nm = now.getUTCHours() * 60 + now.getUTCMinutes();
      if (nm >= open && nm <= close) h += '<div class="now" style="top:' + y(nm) + 'px" aria-hidden="true"></div>';
    }
    return h + "</div>";
  }

  // 月のカレンダーで日を選ぶ  marker: admin-month-ui-v1
  function monthSheet(ym) {
    openSheet('<div class="boot" style="padding:30px 0"><div class="spinner" aria-hidden="true"></div></div>');
    api("admin_month", { month: ym }).then(function (r) {
      if ($sheet.hidden) return;
      var y = Number(ym.slice(0, 4)), mo = Number(ym.slice(5, 7));
      var prev = ymdUTC(new Date(Date.UTC(y, mo - 2, 1))).slice(0, 7), next = ymdUTC(new Date(Date.UTC(y, mo, 1))).slice(0, 7);
      var h = '<div class="cal-head"><button class="cal-nav" id="mp" aria-label="前の月"><i class=icl></i></button>' +
        '<span class="cal-title">' + y + "年" + mo + '月</span><button class="cal-nav" id="mn" aria-label="次の月"><i class=icr></i></button></div><div class="cal-grid">';
      WD.forEach(function (w, i) { h += '<span class="cal-wd' + (i === 0 ? " sun" : i === 6 ? " sat" : "") + '">' + w + "</span>"; });
      for (var i = 0; i < r.lead; i++) h += "<span></span>";
      r.days.forEach(function (d) {
        var cls = d.off === "all" ? "closed" : !d.open && !d.staff && !d.count ? "none" : !d.open && !d.count ? "staffday" : d.off === "part" ? "part" : "open";   // lifeplus-hours-kind-v1
        var mark = d.off === "all" ? (d.offLabel || "休") : d.count ? d.count + "件" : "";   // lifeplus-off-label-v1
        if (d.off === "all" && d.offLabel) cls += " lbl";
        var bd = d.off === "all" ? bandOf(d.date, d.offRange, r.days.length) : null;   // lifeplus-off-band-v1
        h += '<button class="cal-d ' + cls + (bd ? " inband" : "") + (d.date === A.init.today ? " today" : "") + (d.date === A.date ? " sel" : "") + '" data-md="' + d.date + '" aria-label="' + dayText(d.date) + (mark ? " " + esc(mark) : "") + '">' +
          Number(d.date.slice(8)) + "<i>" + markHtml(mark) + "</i>" + bandHtml(bd, d.offLabel) + (d.pending ? '<b class="dot" aria-hidden="true"></b>' : "") + "</button>";
      });
      h += '</div><div class="legend" style="margin-top:8px"><span>数字＝予約の件数</span><span><b class="dot" style="position:static;display:inline-block"></b>確認待ちあり</span><span><i class="sw x"></i>休み</span></div>' +
        '<button class="btn gray wide" id="mt">今日を開く</button>';
      $sb.innerHTML = h;
      $("#mp").onclick = function () { monthSheet(prev); };
      $("#mn").onclick = function () { monthSheet(next); };
      $("#mt").onclick = function () { closeSheet(); loadDay(A.init.today); };
      on("[data-md]", function (el) { closeSheet(); loadDay(el.getAttribute("data-md")); }, $sb);
    }, function (e) { closeSheet(); fail(e); });
  }

  // 空き枠を押したとき
  function freeSlot(t, staff) {
    var m = toMin(t), d = A.day;
    if (staff) {   // lifeplus-hours-kind-v1: 手入力だけの時間は、予約を入れるだけ（お客さまには見えないので×は要らない）
      openSheet("<h3>" + dayText(d.date) + " " + esc(t) + "</h3>" +
        '<p class="note">手入力だけの時間です。お客さまの予約ページには出ません。知り合いなどを入れるときに使います。</p>' +
        '<button class="btn mint wide" id="fb">ここに予約を入れる</button>');
      $("#fb").onclick = function () { bookForm({ date: d.date, time: t, any: false }); };
      return;
    }
    var close = Math.max.apply(null, d.hours.filter(function (h) { return toMin(h.open) <= m; }).map(function (h) { return toMin(h.close); }));
    openSheet(
      "<h3>" + dayText(d.date) + " " + esc(t) + "</h3>" +
      '<p class="note">この時間をどうしますか？</p>' +
      (can("bookings") ? '<button class="btn mint wide" id="fb">ここに予約を入れる</button>' : "") +
      (can("closures") ? '<button class="btn line wide" id="fx">' + esc(t + "〜" + hm(m + 15)) + " を×にする</button>" +
        (close > m + 15 ? '<button class="btn gray wide" id="fxe">' + esc(t + "〜" + hm(close)) + " をまとめて×にする</button>" : "") +
        '<p class="note">×にした時間は、患者さんの予約ページで選べなくなります。×を押すと外せます。</p>' : ""));
    if ($("#fb")) $("#fb").onclick = function () { bookForm({ date: d.date, time: t }); };
    var add = function (btn, to) {
      busy(btn, api("admin_closure_add", { date: d.date, from: t, to: to, note: "" })).then(function (r) {
        closeSheet(); toast("×にしました"); afterClosure(r); loadDay(d.date);
      }, fail);
    };
    if ($("#fx")) $("#fx").onclick = function () { add($("#fx"), hm(m + 15)); };
    if ($("#fxe")) $("#fxe").onclick = function () { add($("#fxe"), hm(close)); };
  }
  // × を押したとき
  function xSheet(id) {
    var c = A.day.closures.filter(function (x) { return x.id === id; })[0];
    if (!c) return;
    var many = c.startDate && c.endDate && c.startDate !== c.endDate;
    openSheet(
      "<h3>× " + esc(c.from === "00:00" && c.to === "24:00" ? "終日お休み" : c.from + "〜" + c.to) + "</h3>" +
      (c.note ? '<p class="note">' + esc(c.note) + "</p>" : "") +
      (many ? '<p class="note">この休みは ' + mds(c.startDate) + "〜" + mds(c.endDate) + " の続きの休みです。外すと全部の日が外れます。</p>" : "") +
      '<button class="btn wide" id="xdel">×を外す（予約を受けられるようにする）</button>' +
      '<button class="btn gray wide" data-close2>そのままにする</button>');
    on("[data-close2]", closeSheet);
    $("#xdel").onclick = function () {
      busy($("#xdel"), api("admin_closure_del", { id: id })).then(function () { closeSheet(); toast("×を外しました"); loadDay(A.date); }, fail);
    };
  }
  // 休みと重なった予約があれば知らせる
  function afterClosure(r, what) {
    var cs = (r && r.conflicts) || [];
    if (!cs.length) return;
    setTimeout(function () {
      openSheet("<h3>重なる予約があります</h3>" +
        '<p class="note">' + (what || "休みにした時間") + 'に、次の予約が入っています。予約は自動では取り消されません。予約票から連絡・取り消しをしてください。</p>' +
        cs.map(cardOf).join(""));
      on("[data-bk]", function (el) { slip(el.getAttribute("data-bk"), cs); }, $sb);
    }, 50);
  }

  // =============================================================
  // 予約票
  // =============================================================
  function findBooking(id, list) {
    var pools = [list || [], (A.day && A.day.bookings) || [], A.pending || [], A.hist || []];
    for (var i = 0; i < pools.length; i++) { var b = pools[i].filter(function (x) { return x.id === id; })[0]; if (b) return b; }
    return null;
  }
  function slip(id, list) {
    var b = findBooking(id, list);
    if (!b) return;
    var c = b.customer, past = isPast(b);
    var h = '<span class="status ' + esc(b.status) + '">' + esc(STATUS[b.status] || b.status) + "</span>" +
      "<h3>" + esc(c.name || "（名前なし）") + "</h3>" + (c.kana ? '<div class="kana">' + esc(c.kana) + "</div>" : "") +
      '<div class="counts">' +
        (c.isBlocked ? '<span class="pill blk">ブロック中</span>' : c.isReturning ? '<span class="pill reg">通院中</span>' : '<span class="pill new">初めて</span>') +
        '<span class="pill reg">来院 ' + c.visits + "回</span>" +
        (c.noShows ? '<span class="pill ns">無断 ' + c.noShows + "回</span>" : "") +
        (c.lateCancels ? '<span class="pill ns">直前取消 ' + c.lateCancels + "回</span>" : "") +
      "</div>" +
      '<dl class="facts">' +
        "<div><dt>日時</dt><dd>" + dayText(b.date) + " " + esc(b.time + "〜" + b.endTime) + "</dd></div>" +
        "<div><dt>メニュー</dt><dd>" + esc(bizName(b.businessId)) + "<br>" + esc(b.menuName) + "</dd></div>" +
        "<div><dt>料金</dt><dd>" + priceText(b.priceYen, b.menuName) + "</dd></div>" +
        (b.symptoms.length ? "<div><dt>気になる所</dt><dd>" + esc(b.symptoms.join("・")) + "</dd></div>" : "") +
        "<div><dt>電話</dt><dd>" + (c.phone ? '<a href="' + esc(telHref(c.phone)) + '">' + esc(telText(c.phone)) + "</a>" : "なし") + "</dd></div>" +
        "<div><dt>LINE名</dt><dd>" + (c.hasLine ? esc(c.lineName || "（あり）") : "LINEなし") + "</dd></div>" +
        (b.source === "admin" ? "<div><dt>受付</dt><dd>手で入れた予約</dd></div>" : "") +
        (b.outcomeNote ? "<div><dt>メモ</dt><dd>" + esc(b.outcomeNote) + "</dd></div>" : "") +
      "</dl>";

    if (!can("bookings")) {
      h += '<p class="note">確定・取り消しなどは、HIROさんにお願いしてください。</p>';
    } else if (b.status === "pending") {
      h += '<div class="acts"><button class="btn mint" data-do="confirm">確定する</button><button class="btn gray" data-do="reject">お断りする</button></div>' +
        '<div class="acts"><button class="btn" data-do="edit">内容を変える</button><button class="btn red" data-do="cancel">取り消す</button></div>' +   // lifeplus-booking-edit-v1
        '<p class="note">確定・お断りは、患者さんのLINEにすぐ届きます。</p>' +
        (can("customers") ? '<div class="danger-zone"><button class="link red" data-do="block">お断りしてブロック（営業など）</button></div>' : "");
    } else if (b.status === "confirmed" && !past) {
      h += '<div class="acts">' + (c.hasLine && can("customers") ? '<button class="btn line" data-do="msg">LINEで連絡</button>' : "") +
        '<button class="btn" data-do="edit">内容を変える</button><button class="btn red" data-do="cancel">取り消す</button></div>';   // lifeplus-booking-edit-v1
    } else if (b.status === "confirmed" && past) {
      h += '<p class="note">来院されましたか？</p><div class="acts">' +
        '<button class="btn mint" data-do="done">来院</button><button class="btn gray" data-do="late_cancel">直前キャンセル</button><button class="btn red" data-do="no_show">無断キャンセル</button></div>';
      // lifeplus-past-edit-v1: 始まりの時間を過ぎた予約も、お店ではどの日時へも変えられる（遅れて来た・後ろへずらした など）
      h += '<div class="acts"><button class="btn" data-do="edit">日時・内容を変える</button></div>';
    } else if (b.status === "done" || b.status === "no_show" || b.status === "late_cancel") {
      h += '<div class="acts"><button class="btn gray" data-do="redo">記録を付け直す</button>' + (c.hasLine && can("customers") ? '<button class="btn line" data-do="msg">LINEで連絡</button>' : "") + "</div>";
      h += '<div class="acts"><button class="btn" data-do="edit">日時・内容を変える</button></div>';   // lifeplus-past-edit-v1: 記録を付けたあとでも直せる
    }
    if (can("customers")) h += '<button class="btn gray wide" data-do="cust">この方の情報・履歴を見る</button>';
    /* lifeplus-overlap-v2: この予約の時間（ボディケアの途中も）に、別の予約を重ねて入れる。★手入力だけ */
    if (can("bookings") && (b.status === "pending" || b.status === "confirmed"))
      h += '<button class="btn wide" data-do="overlap" style="margin-top:8px">この予約の時間に重ねて予約を入れる</button>';
    if (owner() && b.status !== "pending" && b.status !== "confirmed")
      h += '<div class="danger-zone" style="text-align:center"><button class="link red" data-do="delbk">この予約を履歴から消す</button></div>';
    openSheet(h);

    var done = function (msg) { return function () { closeSheet(); toast(msg); refresh(); }; };
    on("[data-do]", function (el) {
      var k = el.getAttribute("data-do");
      if (k === "confirm") busy(el, api("admin_decide", { bookingId: b.id, decision: "confirm" })).then(function (r) { done(r.sent ? "確定しました（LINEでお知らせ済み）" : "確定しました")(); }, fail);
      if (k === "reject") confirmSheet("この予約をお断りしますか？", "患者さんのLINEに「お受けできませんでした」と届きます。", "お断りする", function (btn) {
        return api("admin_decide", { bookingId: b.id, decision: "reject" }).then(done("お断りしました"));
      });
      if (k === "block") confirmSheet("お断りしてブロックしますか？", "この方はこの後、予約ページを使えなくなります。お客さまの画面からいつでも外せます。", "お断りしてブロック", function () {
        return api("admin_decide", { bookingId: b.id, decision: "reject" })
          .then(function () { return api("admin_customer_update", { customerId: c.id, isBlocked: true }); })
          .then(done("お断りして、ブロックしました"));
      });
      if (k === "cancel") cancelSheet(b);
      if (k === "edit") editSheet(b);   // lifeplus-booking-edit-v1
      if (k === "overlap") { closeSheet(); bookForm({ date: b.date, time: b.time, overlap: true }); }   // lifeplus-overlap-v2
      if (k === "msg") msgSheet(c);
      if (k === "done" || k === "no_show" || k === "late_cancel" || k === "redo") {
        busy(el, api("admin_outcome", { bookingId: b.id, outcome: k === "redo" ? "confirmed" : k })).then(function () {
          done({ done: "来院を記録しました", no_show: "無断キャンセルを記録しました", late_cancel: "直前キャンセルを記録しました", redo: "記録を消しました。付け直してください" }[k])();
        }, fail);
      }
      if (k === "cust") custSheet(c.id);
      if (k === "delbk") confirmSheet("この予約を履歴から消しますか？", dayText(b.date) + " " + b.time + "〜 " + b.menuName + " の記録を消します。来院回数などの数え方からも消えます。元に戻せません。", "消す", function () {
        return api("admin_booking_delete", { bookingId: b.id }).then(function () { closeSheet(); toast("消しました"); refresh(); });
      });
    }, $sb);
  }
  function cardOf(b) {
    return '<button class="card pend" data-bk="' + esc(b.id) + '" style="display:block;width:100%;text-align:left;border:0">' +
      '<div class="when">' + dayText(b.date) + " " + esc(b.time) + "〜</div>" +
      '<div class="who">' + esc(b.customer.name || "（名前なし）") + "</div>" +
      '<div class="meta">' + esc(bizName(b.businessId) + "　" + b.menuName) + "</div></button>";
  }
  function confirmSheet(title, text, label, run) {
    openSheet("<h3>" + esc(title) + "</h3>" + '<p class="note">' + esc(text) + "</p>" +
      '<button class="btn red wide" id="cfy">' + esc(label) + '</button><button class="btn gray wide" id="cfn">やめる</button>');
    $("#cfn").onclick = closeSheet;
    $("#cfy").onclick = function () { busy($("#cfy"), run()).catch(fail); };
  }
  /* lifeplus-booking-edit-v1: 入れた予約（手入力・ネット）の中身を変える。メニュー・日にち・時間 */
  function editSheet(b) {
    var c = b.customer, menus = A.init.menus, picked = null, date = b.date, want = b.time;
    var menuOpts = A.init.businesses.map(function (bz) {
      return '<optgroup label="' + esc(bz.name) + '">' + menus.filter(function (m) { return m.businessId === bz.id; }).map(function (m) {
        return '<option value="' + esc(m.id) + '"' + (m.id === b.menuId ? " selected" : "") + ">" + esc(m.name) + "（" + m.durationMin + "分）</option>";
      }).join("") + "</optgroup>";
    }).join("");
    openSheet("<h3>予約の内容を変える</h3>" +
      '<p class="note">' + esc(c.name || "（名前なし）") + " さん　いまの予約：" + dayText(b.date) + " " + esc(b.time + "〜　" + b.menuName) +
        (b.source === "admin" ? "" : "（ネットの予約）") + "</p>" +
      '<label class="f"><span>メニュー</span><select id="em">' + menuOpts + "</select></label>" +
      '<label class="f"><span>日にち</span><input type="date" id="ed" value="' + esc(b.date) + '"></label>' +
      '<div class="f"><span>時間</span><div id="et"></div></div>' +
      '<label class="check"><input type="checkbox" id="eany">受付時間の外も出す（知り合いなど）</label>' +
      '<label class="check"><input type="checkbox" id="eov"' + (b.allowOverlap ? " checked" : "") + '>ほかの予約と時間が重なっても入れる（手入力だけ）</label>' +
      (c.hasLine
        ? '<label class="check"><input type="checkbox" id="etell" checked>患者さんのLINEに「ご予約の変更」を知らせる</label>' +
          '<label class="f"><span>ひとこと（なくても大丈夫です）</span><textarea id="emsg" maxlength="300" placeholder="例：ご希望のとおり時間を変更しました。"></textarea></label>'
        : '<p class="note">この方はLINEでつながっていません。変えたことはお電話などでお知らせください。</p>') +
      (b.status === "pending" ? '<p class="note">確認待ちの予約は、変えても確認待ちのままです。</p>' : "") +
      '<button class="btn mint wide" id="ego" disabled>この内容に変える</button><button class="btn gray wide" id="eno">やめる</button>');
    function times() {
      picked = null; $("#ego").disabled = true;
      date = $("#ed").value;
      if (!date) { $("#et").innerHTML = ""; return; }
      $("#et").innerHTML = '<div class="spinner" aria-hidden="true" style="margin:8px auto"></div>';
      api("admin_slots", { date: date, menuId: $("#em").value, any: $("#eany").checked, overlap: $("#eov").checked, exceptId: b.id }).then(function (r) {
        var $t = $("#et"); if (!$t) return;
        if (!r.slots.length) { $t.innerHTML = '<p class="note">この日は入れられる時間がありません。「受付時間の外も出す」「重なっても入れる」で、ほかの時間も選べます。</p>'; return; }
        $t.innerHTML = '<div class="times">' + r.slots.map(function (s) {
          var k = s.kind || "public";
          return '<button class="time ' + esc(k === "public" ? "" : k) + (s.busy ? " busy" : "") + '" data-at="' + esc(s.startsAt) + '" data-t="' + esc(s.time) + '">' + esc(s.time) +
            (k === "staff" ? '<b class="tk staff">手</b>' : k === "other" ? '<b class="tk other">外</b>' : "") + (s.busy ? '<b class="tk ov">重</b>' : "") + "</button>";
        }).join("") + "</div>";
        var pick = function (el) {
          $$(".time", $t).forEach(function (x) { x.classList.toggle("on", x === el); });
          picked = el.getAttribute("data-at"); $("#ego").disabled = false;
        };
        on(".time", pick, $t);
        if (want) {
          var w = $('[data-t="' + want + '"]', $t);
          if (w) { pick(w); w.scrollIntoView({ block: "nearest" }); }
          else if (date === b.date) {
            // いまの時間が候補に無い（受付時間の外・重ねて入れた など）→ 出せるようにチェックを入れて引き直す
            if (!$("#eany").checked) { $("#eany").checked = true; times(); return; }
            if (!$("#eov").checked) { $("#eov").checked = true; times(); return; }
          }
          want = null;
        }
      }, fail);
    }
    $("#em").onchange = times; $("#ed").onchange = times; $("#eany").onchange = times; $("#eov").onchange = times;
    $("#eno").onclick = function () { closeSheet(); };
    $("#ego").onclick = function () {
      if (!picked) return;
      var p = { bookingId: b.id, menuId: $("#em").value, startsAt: picked, allowOverlap: $("#eov").checked,
                tellPatient: !!($("#etell") && $("#etell").checked), message: $("#emsg") ? $("#emsg").value.trim() : "" };
      busy($("#ego"), api("admin_reschedule", p)).then(function (r) {
        closeSheet(); toast(r.sent ? "予約を変えて、LINEでお知らせしました" : "予約を変えました");
        A.tab = "day"; loadDay(date);
      }, fail);
    };
    times();
  }
  function cancelSheet(b) {
    var c = b.customer;
    openSheet("<h3>予約を取り消す</h3>" +
      '<p class="note">' + dayText(b.date) + " " + esc(b.time) + "〜　" + esc(b.menuName) + "</p>" +
      (c.hasLine
        ? '<label class="check"><input type="checkbox" id="ct" checked>患者さんのLINEに知らせる</label>' +
          '<label class="f"><span>ひとこと（なくても大丈夫です）</span><textarea id="cm" maxlength="300" placeholder="例：急用のためお休みをいただきます。申し訳ありません。"></textarea></label>'
        : '<p class="note">この方はLINEでつながっていません。お電話などでお知らせください。</p>') +
      '<button class="btn red wide" id="cy">取り消す</button><button class="btn gray wide" id="cn">やめる</button>');
    $("#cn").onclick = closeSheet;
    $("#cy").onclick = function () {
      var tell = !!($("#ct") && $("#ct").checked);
      busy($("#cy"), api("admin_cancel", { bookingId: b.id, tellPatient: tell, message: $("#cm") ? $("#cm").value.trim() : "" })).then(function (r) {
        closeSheet(); toast(r.sent ? "取り消して、LINEでお知らせしました" : "取り消しました"); refresh();
      }, fail);
    };
  }
  function msgSheet(c) {
    openSheet("<h3>LINEで連絡</h3>" + '<p class="note">送り先：' + esc(c.name) + "さん（LINE名：" + esc(c.lineName || "—") + "）</p>" +
      '<div class="tpl">' + TEMPLATES.map(function (t, i) { return '<button class="chip" data-tpl="' + i + '">' + esc(t[0]) + "</button>"; }).join("") + "</div>" +
      '<label class="f"><span>送る文</span><textarea id="mt" maxlength="1000"></textarea></label>' +
      '<p class="note">返事は、LINE公式アカウントのチャットに届きます。</p>' +
      '<button class="btn wide" id="ms">送る</button><button class="btn gray wide" id="mn">やめる</button>');
    var $t = $("#mt");
    $t.value = (c.name ? c.name.split(/[\s　]/)[0] + "様\n" : "");
    on("[data-tpl]", function (el) { $t.value = (c.name ? c.name.split(/[\s　]/)[0] + "様\n" : "") + TEMPLATES[Number(el.getAttribute("data-tpl"))][1]; $t.focus(); }, $sb);
    $("#mn").onclick = closeSheet;
    $("#ms").onclick = function () {
      busy($("#ms"), api("admin_message", { customerId: c.id, text: $t.value.trim() })).then(function () { closeSheet(); toast("LINEで送りました"); }, fail);
    };
  }

  // =============================================================
  // 確認待ち
  // =============================================================
  function showPending() {
    loadingMain("確認待ち");
    api("admin_pending").then(function (r) {
      A.pending = r.bookings;
      if (A.day) A.day.pendingCount = r.bookings.length;
      A.init.pendingCount = r.bookings.length;
      if (A.tab !== "pending") return;
      var h = r.bookings.length ? r.bookings.map(function (b) {
        var c = b.customer;
        return '<div class="card pend"><div class="when">' + dayText(b.date) + " " + esc(b.time) + "〜</div>" +
          '<div class="who">' + esc(c.name) + (c.noShows ? ' <span class="pill ns">無断 ' + c.noShows + "回</span>" : c.visits ? ' <span class="pill reg">来院 ' + c.visits + "回</span>" : ' <span class="pill new">初めて</span>') + "</div>" +
          '<div class="meta">' + esc(bizName(b.businessId) + "　" + b.menuName) + "</div>" +
          '<div class="meta">' + (c.phone ? '<a href="' + esc(telHref(c.phone)) + '">' + esc(telText(c.phone)) + "</a>" : "") + (c.lineName ? "　LINE：" + esc(c.lineName) : "") + "</div>" +
          '<div class="acts">' + (can("bookings") ? '<button class="btn mint" data-ok="' + esc(b.id) + '">確定</button>' : "") + '<button class="btn gray" data-bk="' + esc(b.id) + '">詳しく見る</button></div></div>';
      }).join("") : '<div class="card empty">確認待ちの予約はありません。</div>';
      frame('<div class="day"><h1 class="title">確認待ち</h1></div><div class="sub">初めての方・無断キャンセルが続いた方の仮予約です</div>', h);
      on("[data-bk]", function (el) { slip(el.getAttribute("data-bk"), r.bookings); });
      on("[data-ok]", function (el) {
        busy(el, api("admin_decide", { bookingId: el.getAttribute("data-ok"), decision: "confirm" })).then(function (x) {
          toast(x.sent ? "確定しました（LINEでお知らせ済み）" : "確定しました"); showPending();
        }, fail);
      });
    }, fail);
  }

  // =============================================================
  // 休み
  // =============================================================
  function showOff() {
    if (!A.offMonth) A.offMonth = A.init.today.slice(0, 7);
    A.offPick = null;
    loadingMain("休みの設定");
    api("admin_closures").then(function (r) { A.closures = r.closures; if (A.tab === "off") renderOff(); }, fail);
  }
  // lifeplus-off-label-v1: カレンダーのマスに出す短い言葉（関所の offShort と同じ）
  function offShort(t) {
    var s = String(t || "").normalize("NFKC").replace(/\s+/g, "");
    if (!s) return "";
    var cut = s.replace(/(のため(の)?(お)?休み|のため休業|の(お)?休み|(お)?休み)$/, "");
    return (cut || s).slice(0, 6);
  }
  function offText(c) { return c.notice || c.note || ""; }
  function markHtml(t) {   // マスの中の言葉。4文字以上は半分ずつ2行に（「年末 / 年始」）
    t = String(t || "");
    if (t.length < 4) return esc(t);
    var h = Math.ceil(t.length / 2);
    return esc(t.slice(0, h)) + "<br>" + esc(t.slice(h));
  }
  // lifeplus-off-band-v1: 何日も続く休みは、月のカレンダーで線を引き、名前は線の頭に1回だけ出す
  //   線は週（日〜土）や月の終わりで折り返す。名前はいちばん長い段に1回だけ（lifeplus-off-band-v2）
  function bandOf(ymd, rg, lastDay) {
    // lifeplus-off-band-v2: 帯は段（日〜土・月の終わりで区切る）ごとに1本。段の頭のマスが段の幅いっぱいに引く
    //   名前は、この月でいちばん長い段に1回だけ（同じ長さなら前の段）
    if (!rg || ymd < rg.from || ymd > rg.to) return null;
    var ym = ymd.slice(0, 7), mFrom = rg.from.slice(0, 7) < ym ? ym + "-01" : rg.from;
    var mTo = rg.to.slice(0, 7) > ym ? ym + "-" + String(lastDay).padStart(2, "0") : rg.to;
    var D = function (s) { return Date.parse(s + "T00:00:00Z"); }, best = null, cur = null;
    for (var t = D(mFrom); t <= D(mTo); t += 86400000) {
      var dt = new Date(t), w = dt.getUTCDay(), s = dt.toISOString().slice(0, 10);
      if (!cur || w === 0) { cur = { from: s, n: 0 }; }
      cur.n += 1;
      if (!best || cur.n > best.n) best = cur;
    }
    var w0 = new Date(D(ymd)).getUTCDay();
    var start = ymd === mFrom || w0 === 0;
    var left = Math.min(6 - w0, Math.round((D(mTo) - D(ymd)) / 86400000));
    return { start: start, seg: left + 1, head: ymd === rg.from, tail: D(ymd) + left * 86400000 === D(rg.to),
             label: !!best && best.from === ymd };
  }
  function bandHtml(b, label) {
    if (!b || !b.start) return "";
    return '<span class="band' + (b.head ? " bs" : "") + (b.tail ? " be" : "") + (b.label ? " has-l" : "") + '" style="--seg:' + b.seg + '" aria-hidden="true"></span>' +
      (b.label ? '<em class="band-l' + (b.head ? "" : " cl") + (b.tail ? "" : " cr") + '" style="--seg:' + b.seg + '"><span>' + esc(label || "休み") + "</span></em>" : "");
  }

  function closuresOn(ymd) {
    return A.closures.filter(function (c) { return c.date <= ymd && ymd <= c.endDate; });
  }
  function wholeDay(c, ymd) {
    return (c.date < ymd || c.from === "00:00") && (c.endDate > ymd || c.to === "24:00");
  }
  function renderOff() {
    var ym = A.offMonth, y = Number(ym.slice(0, 4)), mo = Number(ym.slice(5, 7));
    var first = ym + "-01", days = new Date(Date.UTC(y, mo, 0)).getUTCDate(), lead = wdOf(first);
    var thisMonth = A.init.today.slice(0, 7);
    var prev = ymdUTC(new Date(Date.UTC(y, mo - 2, 1))).slice(0, 7), next = ymdUTC(new Date(Date.UTC(y, mo, 1))).slice(0, 7);
    var pk = A.offPick;   // lifeplus-closure-notice-v1: 期間を選んでいる途中
    var h = (pk ? '<div class="pick-bar" role="status"><b>' + (pk.start ? "終わりの日を押してください" : "始まりの日を押してください") + "</b>" +
        (pk.start ? "<span>始まり：" + esc(dayText(pk.start)) + "（1日だけのときは同じ日をもう一度）</span>" : "<span>受付のない日も選べます。月をまたぐときは ‹ › で切り替えてください</span>") +
        '<button class="btn gray small" id="pcancel">やめる</button></div>'
      : '<button class="btn wide range-btn" id="prange">期間で休みを入れる（お盆・年末年始など）</button>') +
      '<div class="card' + (pk ? " picking" : "") + '"><div class="cal-head">' +
      '<button class="cal-nav" id="pm" aria-label="前の月"' + (ym <= thisMonth ? " disabled" : "") + "><i class=icl></i></button>" +
      '<span class="cal-title">' + y + "年" + mo + "月</span>" +
      '<button class="cal-nav" id="nm" aria-label="次の月"><i class=icr></i></button></div><div class="cal-grid">';
    WD.forEach(function (w, i) { h += '<span class="cal-wd' + (i === 0 ? " sun" : i === 6 ? " sat" : "") + '">' + w + "</span>"; });
    for (var i = 0; i < lead; i++) h += "<span></span>";
    for (var dd = 1; dd <= days; dd++) {
      var ymd = ym + "-" + String(dd).padStart(2, "0");
      var hasH = hoursOf(ymd).length > 0, cs = closuresOn(ymd), past = ymd < A.init.today;
      var whole = cs.some(function (c) { return wholeDay(c, ymd); });
      var cls = !hasH ? "none" : whole ? "closed" : cs.length ? "part" : "open";
      var ex = extrasOn(ymd).length > 0;   // lifeplus-extra-hours-v1
      var wl = whole ? offShort(offText(cs.filter(function (c) { return wholeDay(c, ymd) && offText(c); })[0] || {})) : "";   // lifeplus-off-label-v1
      var wc = whole ? cs.filter(function (c) { return wholeDay(c, ymd); })[0] : null;   // lifeplus-off-band-v1
      var rg = wc ? { from: wc.from === "00:00" ? wc.date : addDays(wc.date, 1), to: wc.to === "24:00" ? wc.endDate : addDays(wc.endDate, -1) } : null;
      var bd = rg && rg.from < rg.to ? bandOf(ymd, rg, days) : null;
      var mark = !hasH ? (whole ? (wl || "休") : ex ? "臨時受付" : "") : whole ? (wl || "休") : cs.length ? "一部" : ex ? "臨時受付" : "";
      if (wl) cls += " lbl";
      if (ex && !whole) cls += " extra";
      var noticed = cs.some(function (c) { return c.notice; }) || extrasOn(ymd).some(function (x) { return x.notice; });
      if (pk && !past) h += '<button class="cal-d ' + cls + (bd ? " inband" : "") + (pk.start === ymd ? " sel" : "") + (noticed ? " ntc" : "") + '" data-pick="' + ymd + '" aria-label="' + dayText(ymd) + (mark ? " " + esc(mark) : "") + '">' + dd + "<i>" + markHtml(mark) + "</i>" + bandHtml(bd, offShort(offText(wc || {}))) + "</button>";
      else if (past) h += '<span class="cal-d none">' + dd + "</span>";
      else if (!hasH) h += '<button class="cal-d ' + cls + (bd ? " inband" : "") + (ymd === A.init.today ? " today" : "") + (noticed ? " ntc" : "") + '" data-none="' + ymd + '" aria-label="' + dayText(ymd) + " 受付のない日" + (mark ? " " + esc(mark) : "") + '">' + dd + "<i>" + markHtml(mark) + "</i>" + bandHtml(bd, offShort(offText(wc || {}))) + "</button>";   // lifeplus-extra-hours-v1: 受付のない日も押せる
      else h += '<button class="cal-d ' + cls + (bd ? " inband" : "") + (ymd === A.init.today ? " today" : "") + (noticed ? " ntc" : "") + '" data-off="' + ymd + '" aria-label="' + dayText(ymd) + (mark ? " " + esc(mark) : "") + '">' + dd + "<i>" + markHtml(mark) + "</i>" + bandHtml(bd, offShort(offText(wc || {}))) + "</button>";
    }
    h += '</div><div class="legend" style="margin-top:8px"><span><i class="sw" style="background:var(--blue-soft)"></i>受付日</span><span><i class="sw x"></i>休み</span><span><i class="sw" style="background:var(--amber-soft)"></i>一部休み</span><span><i class="sw ex"></i>臨時の受付</span><span><b class="ntc-dot"></b>お知らせあり</span></div>' +
      '<p class="note">受付日を押すと、その日を休みにできます。時間だけ休むこともできます。受付のない日を押すと、臨時で受付にできます。何日も続けて休むときは「期間で休みを入れる」から。</p></div>';

    var exs = (A.init.extras || []).filter(function (x) { return x.date >= A.init.today; });   // lifeplus-extra-hours-v1
    if (exs.length) h += '<h2>臨時の受付日</h2><div class="card offl">' + exs.map(function (x) {
      return '<div class="oi"><div class="oi-m"><b>' + esc(dayText(x.date)) + "</b><span>" + esc(x.open + "〜" + x.close) + (x.kind === "staff" ? "　手入力だけ" : "") + (x.note ? "　" + esc(x.note) : "") + "</span>" +
        (x.notice ? '<em class="oi-ntc">お知らせ：' + esc(x.notice) + "</em>" : "") + "</div>" +
        '<button class="link red" data-xdel="' + esc(x.id) + '">外す</button></div>';
    }).join("") + "</div>";
    h += "<h2>これからの休み</h2>";
    h += A.closures.length ? '<div class="card offl">' + A.closures.map(function (c) {
      var range = c.date === c.endDate ? dayText(c.date) : mds(c.date) + "〜" + mds(c.endDate);
      var t = c.from === "00:00" && c.to === "24:00" ? "終日" : c.from + "〜" + c.to;
      return '<div class="oi"><div class="oi-m"><b>' + esc(range) + "</b><span>" + esc(t) + (c.note ? "　" + esc(c.note) : "") + "</span>" +
        (c.notice ? '<em class="oi-ntc">お知らせ：' + esc(c.notice) + "</em>" : "") + "</div>" +
        '<button class="link" data-ntc="' + esc(c.id) + '">お知らせ</button><button class="link red" data-del="' + esc(c.id) + '">外す</button></div>';
    }).join("") + "</div>" : '<div class="card empty">これからの休みは入っていません。</div>';

    frame('<div class="day"><h1 class="title">休みの設定</h1></div><div class="sub">祝日も受付します。休む日・時間だけここで止めます</div>', h);
    $("#pm").onclick = function () { A.offMonth = prev; renderOff(); };
    $("#nm").onclick = function () { A.offMonth = next; renderOff(); };
    if ($("#prange")) $("#prange").onclick = function () { A.offPick = { start: null }; renderOff(); };
    if ($("#pcancel")) $("#pcancel").onclick = function () { A.offPick = null; renderOff(); };
    on("[data-pick]", function (el) {
      var d = el.getAttribute("data-pick");
      if (!A.offPick.start) { A.offPick.start = d; renderOff(); return; }
      var a = A.offPick.start, b = d;
      if (b < a) { var x = a; a = b; b = x; }
      A.offPick = null; renderOff();
      rangeForm(a, b);
    });
    on("[data-off]", function (el) { offForm(el.getAttribute("data-off")); });
    on("[data-none]", function (el) { noneForm(el.getAttribute("data-none")); });   // lifeplus-extra-hours-v1
    on("[data-xdel]", function (el) {
      var x = (A.init.extras || []).filter(function (v) { return v.id === el.getAttribute("data-xdel"); })[0];
      confirmSheet("この臨時の受付を外しますか？", dayText(x.date) + " " + x.open + "〜" + x.close + " は、予約を受けられなくなります。", "外す", function () {
        return api("admin_extra_del", { id: x.id }).then(function (r) { closeSheet(); toast("臨時の受付を外しました"); return refreshExtras().then(function () { showOff(); afterClosure(r, "外した臨時の受付の時間"); }); });
      });
    });
    on("[data-ntc]", function (el) { noticeForm(A.closures.filter(function (x) { return x.id === el.getAttribute("data-ntc"); })[0]); });
    on("[data-del]", function (el) {
      var c = A.closures.filter(function (x) { return x.id === el.getAttribute("data-del"); })[0];
      confirmSheet("この休みを外しますか？", (c.date === c.endDate ? dayText(c.date) : mds(c.date) + "〜" + mds(c.endDate)) + " は、また予約を受けられるようになります。" + (c.notice ? "予約カレンダーのお知らせも消えます。" : ""), "外す", function () {
        return api("admin_closure_del", { id: c.id }).then(function () { closeSheet(); toast("休みを外しました"); showOff(); });
      });
    });
  }
  // lifeplus-closure-notice-v1: お客さまへのお知らせの欄（予約カレンダーの上に出る）
  var NOTICE_SAMPLES = ["年末年始のお休み", "お盆休み", "臨時休業", "研修のため休み"];
  function noticeField(val) {
    return '<label class="f"><span>お客さまへのお知らせ（予約カレンダーの上に出ます。なくても大丈夫です）</span>' +
      '<input id="ntc" maxlength="60" value="' + esc(val || "") + '" placeholder="例：年末年始のお休み"></label>' +
      '<div class="chips ntc-chips">' + NOTICE_SAMPLES.map(function (x) { return '<button class="chip" type="button" data-nts="' + esc(x) + '">' + esc(x) + "</button>"; }).join("") + "</div>";
  }
  function wireNotice() { on("[data-nts]", function (el) { $("#ntc").value = el.getAttribute("data-nts"); }, $sb); }
  function rangeSummary(a, b) {
    if (!a || !b || b < a) return "終わりの日は、始まりの日と同じか後にしてください。";
    var n = 0, open = 0;
    for (var d = a; d <= b && n < 400; d = addDays(d, 1)) { n++; if (hoursOf(d).length) open++; }
    return n + "日間（そのうち受付日 " + open + "日）を休みにします。";
  }
  function rangeForm(a, b) {
    openSheet("<h3>期間で休みを入れる</h3>" +
      '<div class="two"><label class="f"><span>始まりの日</span><input type="date" id="rs" value="' + a + '" min="' + A.init.today + '"></label>' +
      '<label class="f"><span>終わりの日</span><input type="date" id="re" value="' + b + '" min="' + A.init.today + '"></label></div>' +
      '<p class="note" id="rsum">' + esc(rangeSummary(a, b)) + "</p>" +
      noticeField("") +
      '<label class="f"><span>メモ（自分用・お客さまには見えません）</span><input id="rm" maxlength="100" placeholder="例：家族旅行"></label>' +
      '<button class="btn wide" id="ry">休みにする</button><button class="btn gray wide" id="rn">やめる</button>');
    wireNotice();
    var upd = function () { $("#rsum").textContent = rangeSummary($("#rs").value, $("#re").value); };
    $("#rs").onchange = upd; $("#re").onchange = upd;
    $("#rn").onclick = closeSheet;
    $("#ry").onclick = function () {
      var d1 = $("#rs").value, d2 = $("#re").value;
      if (!d1 || !d2 || d2 < d1) { toast("終わりの日は、始まりの日と同じか後にしてください。"); return; }
      if (d1 < A.init.today) { toast("今日より前の日は選べません。"); return; }
      busy($("#ry"), api("admin_closure_add", { date: d1, endDate: d2, notice: $("#ntc").value.trim(), note: $("#rm").value.trim() })).then(function (r) {
        closeSheet(); toast("休みにしました"); A.offMonth = d1.slice(0, 7); afterClosure(r); showOff();
      }, fail);
    };
  }
  // lifeplus-extra-hours-v1: 受付のない日を押したとき
  function noneForm(ymd) {
    var cs = closuresOn(ymd), ex = extrasOn(ymd);
    openSheet("<h3>" + esc(dayText(ymd)) + "</h3>" +
      '<p class="note">' + (ex.length ? "この日は臨時の受付が入っています：" + ex.map(function (x) { return x.open + "〜" + x.close; }).join("・") : "いつもは受付のない日です。") +
      (cs.length ? "（休みも入っています）" : "") + "</p>" +
      '<button class="btn wide" id="nx">臨時で受付にする</button>' +
      '<button class="btn line wide" id="nr">この日から期間で休みを入れる</button>' +
      '<button class="btn gray wide" id="nc">やめる</button>');
    $("#nc").onclick = closeSheet;
    $("#nx").onclick = function () { extraForm(ymd); };
    $("#nr").onclick = function () { closeSheet(); A.offPick = { start: ymd }; renderOff(); };
  }
  function extraForm(ymd) {
    var cs = closuresOn(ymd), wk = weeklyHoursOf(ymd);
    var o = wk.length ? toMin(wk[0].open) : 540, c = wk.length ? toMin(wk[wk.length - 1].close) : 720;
    openSheet("<h3>" + esc(dayText(ymd)) + " を臨時で受付にする</h3>" +
      (cs.length ? '<p class="note warn">この日に入っている休みは、この日の分だけ外れます（前後の日の休みはそのまま）。</p>' : "") +
      '<div class="two"><label class="f"><span>何時から</span><select id="xf">' + timeOptions(360, 1365, hm(o)) + "</select></label>" +
      '<label class="f"><span>何時まで</span><select id="xt">' + timeOptions(375, 1380, hm(c)) + "</select></label></div>" +
      '<div class="chips" role="radiogroup"><button class="chip on" data-xk="public" role="radio" aria-checked="true">お客さまも予約できる</button><button class="chip" data-xk="staff" role="radio" aria-checked="false">手入力だけ（お客さまには出さない）</button></div>' +
      noticeField("").replace("例：年末年始のお休み", "例：臨時で受付します") +
      '<label class="f"><span>メモ（自分用・お客さまには見えません）</span><input id="xm" maxlength="100" placeholder="例：振替の受付"></label>' +
      '<button class="btn wide" id="xy">受付にする</button><button class="btn gray wide" id="xn">やめる</button>');
    $$("[data-nts]", $sb).forEach(function (b, i) { if (i === 0) { b.setAttribute("data-nts", "臨時で受付します"); b.textContent = "臨時で受付します"; } else b.remove(); });
    wireNotice();
    var kind = "public";
    on("[data-xk]", function (el) {
      kind = el.getAttribute("data-xk");
      $$("[data-xk]", $sb).forEach(function (x) { var y = x === el; x.classList.toggle("on", y); x.setAttribute("aria-checked", String(y)); });
    }, $sb);
    $("#xn").onclick = closeSheet;
    $("#xy").onclick = function () {
      var f = $("#xf").value, t = $("#xt").value;
      if (toMin(t) <= toMin(f)) { toast("「何時まで」は「何時から」より後にしてください。"); return; }
      busy($("#xy"), api("admin_extra_add", { date: ymd, from: f, to: t, kind: kind, notice: kind === "public" ? $("#ntc").value.trim() : "", note: $("#xm").value.trim() })).then(function () {
        closeSheet(); toast("臨時で受付にしました");
        return refreshExtras().then(showOff);
      }, fail);
    };
  }
  function noticeForm(c) {
    if (!c) return;
    var range = c.date === c.endDate ? dayText(c.date) : dayText(c.date) + "〜" + dayText(c.endDate);
    openSheet("<h3>お知らせを変える</h3><p class=\"note\">" + esc(range) + " の休み。空にすると、予約カレンダーにお知らせは出なくなります（休みはそのまま）。</p>" +
      noticeField(c.notice) +
      '<button class="btn wide" id="ny">保存する</button><button class="btn gray wide" id="nn">やめる</button>');
    wireNotice();
    $("#nn").onclick = closeSheet;
    $("#ny").onclick = function () {
      busy($("#ny"), api("admin_closure_update", { id: c.id, notice: $("#ntc").value.trim() })).then(function () {
        closeSheet(); toast("お知らせを保存しました"); showOff();
      }, fail);
    };
  }
  function timeOptions(from, to, sel) {
    var h = "";
    for (var m = from; m <= to; m += 15) h += '<option value="' + hm(m) + '"' + (hm(m) === sel ? " selected" : "") + ">" + hm(m) + "</option>";
    return h;
  }
  function offForm(ymd) {
    var hs = hoursOf(ymd), o = toMin(hs[0].open), c = toMin(hs[hs.length - 1].close);
    var already = closuresOn(ymd);
    var wholeC = already.filter(function (x) { return wholeDay(x, ymd); });   // lifeplus-extra-hours-v1
    openSheet("<h3>" + dayText(ymd) + " を休みにする</h3>" +
      (already.length ? '<p class="note">この日はすでに休みが入っています：' + already.map(function (x) { return x.from === "00:00" && x.to === "24:00" || x.date < ymd ? "終日" : x.from + "〜" + x.to; }).join("・") + "</p>" : "") +
      (wholeC.length ? '<button class="btn mint wide" id="oopen">この日だけ休みをやめて受付にする</button>' : "") +
      (extrasOn(ymd).length ? '<p class="note">臨時の受付：' + extrasOn(ymd).map(function (x) { return x.open + "〜" + x.close; }).join("・") + "（外すときは下の「臨時の受付日」から）</p>" : "") +
      '<button class="btn line wide" id="orange">この日から期間で休みを入れる</button>' +
      '<div class="chips" role="radiogroup"><button class="chip on" data-kind="all" role="radio" aria-checked="true">一日休み</button><button class="chip" data-kind="time" role="radio" aria-checked="false">時間だけ休み</button></div>' +
      '<div id="tset" hidden><div class="two"><label class="f"><span>何時から</span><select id="of">' + timeOptions(o, c - 15, hm(o)) + "</select></label>" +
      '<label class="f"><span>何時まで</span><select id="ot">' + timeOptions(o + 15, c, hm(c)) + "</select></label></div></div>" +
      '<div id="dset"><label class="f"><span>何日まで（連休のとき）</span><input type="date" id="oe" value="' + ymd + '" min="' + ymd + '"></label>' + noticeField("") + "</div>" +
      '<label class="f"><span>メモ（自分用・患者さんには見えません）</span><input id="on" maxlength="100" placeholder="例：研修、家の用事"></label>' +
      '<button class="btn wide" id="oy">休みにする</button><button class="btn gray wide" id="onn">やめる</button>');
    var kind = "all";
    wireNotice();
    $("#orange").onclick = function () { closeSheet(); A.offPick = { start: ymd }; renderOff(); };   // lifeplus-extra-hours-v1
    if ($("#oopen")) $("#oopen").onclick = function () {
      var p = Promise.resolve();
      wholeC.forEach(function (x) { p = p.then(function () { return api("admin_closure_open_day", { id: x.id, date: ymd }); }); });
      busy($("#oopen"), p).then(function () { closeSheet(); toast(dayText(ymd) + " を受付に戻しました"); showOff(); }, fail);
    };
    on("[data-kind]", function (el) {
      kind = el.getAttribute("data-kind");
      $$("[data-kind]", $sb).forEach(function (x) { var y = x === el; x.classList.toggle("on", y); x.setAttribute("aria-checked", String(y)); });
      $("#tset").hidden = kind !== "time"; $("#dset").hidden = kind === "time";
    }, $sb);
    $("#onn").onclick = closeSheet;
    $("#oy").onclick = function () {
      var p = { date: ymd, note: $("#on").value.trim() };
      if (kind === "time") {
        p.from = $("#of").value; p.to = $("#ot").value;
        if (toMin(p.to) <= toMin(p.from)) { toast("「何時まで」は「何時から」より後にしてください。"); return; }
      } else {
        p.endDate = $("#oe").value || ymd;
        if (p.endDate < ymd) { toast("終わりの日は、始まりの日より後にしてください。"); return; }
        p.notice = $("#ntc").value.trim();   // lifeplus-closure-notice-v1
      }
      busy($("#oy"), api("admin_closure_add", p)).then(function (r) {
        closeSheet(); toast("休みにしました"); afterClosure(r); showOff();
      }, fail);
    };
  }

  // =============================================================
  // お客さま
  // =============================================================
  function showCustomers() {
    var chips = [["", "全員"], ["returning", "通院中"], ["new", "初めて"], ["noshow", "無断あり"], ["blocked", "ブロック"]];
    frame('<div class="day"><h1 class="title">お客さま</h1></div>',
      '<input class="search" id="q" type="search" placeholder="名前・フリガナ・電話番号・カルテ番号で探す" value="' + esc(A.q) + '" aria-label="お客さまを探す">' +
      '<div class="chips">' + chips.map(function (c) { return '<button class="chip' + (A.filter === c[0] ? " on" : "") + '" data-f="' + c[0] + '">' + c[1] + "</button>"; }).join("") + "</div>" +
      '<div class="card" id="cl" style="padding:4px 12px"><div class="boot" style="padding:20px 0"><div class="spinner" aria-hidden="true"></div></div></div>' +
      '<button class="btn mint wide" id="nb">LINEのない方の予約を入れる（電話・来院）</button>');
    var t;
    $("#q").oninput = function () { A.q = this.value; clearTimeout(t); t = setTimeout(loadCust, 300); };
    on("[data-f]", function (el) { A.filter = el.getAttribute("data-f"); showCustomers(); });
    if (can("bookings")) $("#nb").onclick = function () { bookForm({ date: A.date || A.init.today }); };
    else $("#nb").remove();
    loadCust();
  }
  function loadCust() {
    api("admin_customers", { q: A.q, filter: A.filter }).then(function (r) {
      A.custs = r.customers;
      var $cl = $("#cl"); if (!$cl) return;
      $cl.innerHTML = r.customers.length ? r.customers.map(function (c) {
        var pill = c.isBlocked ? '<span class="pill blk">ブロック</span>' : c.noShows ? '<span class="pill ns">無断' + c.noShows + "</span>" : c.isReturning ? '<span class="pill reg">通院中</span>' : '<span class="pill new">初めて</span>';
        return '<button class="cust" data-c="' + esc(c.id) + '"><span class="av' + (c.isBlocked ? " blk" : "") + '">' + esc((c.name || "？").slice(0, 1)) + "</span>" +
          '<span class="g"><span class="nm">' + esc(c.name) + "</span><br>" +
          '<span class="sb">' + esc([c.chartNo ? "No." + c.chartNo : "", c.kana, c.next ? "次回 " + c.next : c.last ? "前回 " + c.last : "", c.hasLine ? "" : "LINEなし"].filter(Boolean).join("　")) + "</span></span>" + pill + "</button>";
      }).join("") : '<div class="empty">見つかりませんでした。</div>';
      on("[data-c]", function (el) { custSheet(el.getAttribute("data-c")); }, $cl);
    }, fail);
  }
  /* lifeplus-chart-no-v1: カルテ番号を直す（間違えて登録したとき）。空にして保存すると消える */
  function chartSheet(c) {   // lifeplus-cust-edit-v1: お名前・フリガナ・電話番号・カルテ番号をまとめて直す
    openSheet("<h3>お客さまの情報を直す</h3>" +
      '<label class="f"><span>お名前</span><input id="ceN" maxlength="30" autocomplete="off" enterkeyhint="next" value="' + esc(c.name || "") + '"></label>' +
      '<label class="f"><span>フリガナ（ひらがなでも可）</span><input id="ceK" maxlength="40" autocomplete="off" enterkeyhint="next" value="' + esc(c.kana || "") + '"></label>' +
      '<label class="f"><span>電話番号（消すときは空に）</span><input id="ceP" type="tel" inputmode="tel" maxlength="15" autocomplete="off" enterkeyhint="next" value="' + esc(c.phone || "") + '"></label>' +
      '<label class="f"><span>カルテ番号（消すときは空に）</span><input id="cno" inputmode="numeric" maxlength="20" autocomplete="off" enterkeyhint="done" value="' + esc(c.chartNo || "") + '"></label>' +
      (c.hasLine ? '<p class="note">LINEで予約された方は、ご本人が登録した内容を書きかえることになります。</p>' : "") +
      '<button class="btn mint wide" id="cnok">保存する</button><button class="btn gray wide" id="cnno">やめる</button>');
    $("#cnno").onclick = function () { closeSheet(); custSheet(c.id); };
    $("#cnok").onclick = function () {
      var a = document.activeElement; if (a && a.blur) a.blur();
      var p = { customerId: c.id, name: $("#ceN").value.trim(), nameKana: $("#ceK").value.trim(), phone: $("#ceP").value.trim(), chartNo: $("#cno").value.trim() };
      if (!p.name) { toast(ERR.name_required); return; }
      busy($("#cnok"), api("admin_customer_update", p)).then(function (r) {
        var n = (r && r.customer) || {};
        c.name = n.name || p.name; c.kana = n.kana != null ? n.kana : p.nameKana; c.phone = n.phone != null ? n.phone : p.phone; c.chartNo = n.chartNo != null ? n.chartNo : p.chartNo;
        toast("お客さまの情報を直しました");
        closeSheet(); if (A.tab === "cust") loadCust(); custSheet(c.id);
      }, fail);
    };
  }
  function custSheet(id) {
    var get = A.custs && A.custs.filter(function (x) { return x.id === id; })[0];
    var p = get ? Promise.resolve({ customers: [get] }) : api("admin_customers", { q: "" }).then(function (r) {
      return { customers: r.customers.filter(function (x) { return x.id === id; }) };
    });
    p.then(function (r) {
      var c = r.customers[0];
      if (!c) { toast(ERR.customer_not_found); return; }
      return api("admin_customer", { customerId: id }).then(function (hst) {
        A.hist = hst.bookings;
        openSheet("<h3>" + esc(c.name) + "</h3>" + (c.kana ? '<div class="kana">' + esc(c.kana) + "</div>" : "") +
          '<div id="dupes"></div>' +   // lifeplus-cust-merge-v1: 同じ人かもしれない登録
          (can("customers") ? '<button class="btn small" id="tce" style="margin:6px 0 2px">お名前・フリガナ・電話・カルテ番号を直す</button>' : "") +   // lifeplus-cust-edit-v1
          '<div class="counts"><span class="pill reg">来院 ' + c.visits + "回</span>" +
            (c.noShows ? '<span class="pill ns">無断 ' + c.noShows + "回</span>" : "") +
            (c.lateCancels ? '<span class="pill ns">直前取消 ' + c.lateCancels + "回</span>" : "") + "</div>" +
          '<dl class="facts"><div><dt>カルテ番号</dt><dd>' + (c.chartNo ? esc(c.chartNo) : "なし") +
            (can("customers") ? ' <button class="link" id="tcn" style="margin-left:10px">直す</button>' : "") + '</dd></div>' +   // lifeplus-chart-no-v1
          '<div><dt>電話</dt><dd>' + (c.phone ? '<a href="' + esc(telHref(c.phone)) + '">' + esc(telText(c.phone)) + "</a>" : "なし") + "</dd></div>" +
          "<div><dt>LINE名</dt><dd>" + (c.hasLine ? esc(c.lineName || "（あり）") : "LINEなし") + "</dd></div>" +
          (c.next ? "<div><dt>次回</dt><dd>" + esc(c.next) + "</dd></div>" : "") + "</dl>" +
          '<label class="toggle"><span><b>通院中</b><br><span class="note" style="margin:0">オンにすると、予約がすぐ確定になります</span></span><input type="checkbox" id="tr"' + (c.isReturning ? " checked" : "") + ' style="width:26px;height:26px"></label>' +
          '<label class="toggle"><span><b>ブロック</b><br><span class="note" style="margin:0">オンにすると、予約ページを使えません</span></span><input type="checkbox" id="tb"' + (c.isBlocked ? " checked" : "") + ' style="width:26px;height:26px"></label>' +
          '<label class="f"><span>メモ（自分用）</span><textarea id="tm" maxlength="500">' + esc(c.memo) + "</textarea></label>" +
          '<button class="btn wide" id="ts">保存する</button>' +
          '<div class="acts">' + (c.hasLine ? '<button class="btn line" id="tl">LINEで連絡</button>' : "") +
            (c.isBlocked || !can("bookings") ? "" : '<button class="btn mint" id="tk">予約を入れる</button>') + "</div>" +
          '<div class="hist"><h2 style="font-size:16px">履歴</h2>' +
          (hst.bookings.length ? hst.bookings.map(function (b) {
            return '<button class="h" data-bk="' + esc(b.id) + '" style="width:100%;background:none;border:0;border-bottom:1px solid var(--line);text-align:left"><span>' + mds(b.date) + "（" + WD[wdOf(b.date)] + "）" + esc(b.time) + "　" + esc(b.menuName) + "</span><b>" + esc(STATUS[b.status] || b.status) + "</b></button>";
          }).join("") : '<p class="note">まだ予約はありません。</p>') + "</div>" +
          // customer-delete-staff-v1: HIROさんは誰でも。お客さまの権限がある端末・スタッフは、手で入れた人（LINEなし）だけ
          (can("customers") ? '<div style="text-align:center;margin-top:14px"><button class="link" id="tmg">ほかの登録とまとめる（店頭で入れた方が、あとでLINEで予約したときなど）</button></div>' : "") +   // lifeplus-cust-merge-v1
          (owner() || (can("customers") && !c.hasLine) ? '<div class="danger-zone" style="text-align:center;margin-top:16px"><button class="link red" id="tdel">この方を消す（テストや間違いで入れた人など）</button></div>' : ""));
        if (can("customers")) {   // lifeplus-cust-merge-v1
          api("admin_customer_dupes", { customerId: c.id }).then(function (r) {
            var box = $("#dupes"); if (!box || !r.dupes.length) return;
            box.innerHTML = '<div class="dupe-note"><b>同じ方かもしれない登録があります</b>' + r.dupes.map(function (d, i) {
              return '<div class="dupe"><span>' + esc(d.name) + "<small>" + esc([d.samePhone ? "電話が同じ" : "", d.sameKana ? "フリガナが同じ" : "", d.hasLine ? "LINEあり" : "LINEなし",
                d.chartNo ? "カルテ " + d.chartNo : "", "来院 " + d.visits + "回"].filter(Boolean).join("・")) + '</small></span><button class="btn small" data-dmg="' + i + '">まとめる</button></div>';
            }).join("") + "</div>";
            on("[data-dmg]", function (el) { mergeConfirm(c, r.dupes[Number(el.getAttribute("data-dmg"))]); }, box);
          }, function () {});
          $("#tmg").onclick = function () { mergePick(c); };
        }
        $("#ts").onclick = function () {
          busy($("#ts"), api("admin_customer_update", { customerId: c.id, isReturning: $("#tr").checked, isBlocked: $("#tb").checked, memo: $("#tm").value })).then(function () {
            c.isReturning = $("#tr").checked; c.isBlocked = $("#tb").checked; c.memo = $("#tm").value;
            closeSheet(); toast("保存しました"); if (A.tab === "cust") loadCust(); else refresh();
          }, fail);
        };
        if ($("#tl")) $("#tl").onclick = function () { msgSheet(c); };
        if ($("#tcn")) $("#tcn").onclick = function () { chartSheet(c); };   // lifeplus-chart-no-v1
        if ($("#tce")) $("#tce").onclick = function () { chartSheet(c); };   // lifeplus-cust-edit-v1
        if ($("#tdel")) $("#tdel").onclick = function () {
          var n = hst.bookings.length;
          confirmSheet("「" + c.name + "」を消しますか？", "名簿から消え、予約の履歴" + (n ? " " + n + "件" : "") + "もすべて消えます。元に戻せません。" +
            (hst.bookings.some(function (b) { return (b.status === "pending" || b.status === "confirmed") && !isPast(b); }) ? "これからの予約も消えます（患者さんには知らせません）。" : ""), "消す", function () {
            return api("admin_customer_delete", { customerId: c.id }).then(function (r) {
              closeSheet(); toast("消しました（予約の履歴 " + r.bookings + "件）");
              if (A.tab === "cust") loadCust(); else refresh();
            });
          });
        };
        if ($("#tk")) $("#tk").onclick = function () { bookForm({ date: A.date || A.init.today, customer: c }); };
        on("[data-bk]", function (el) { slip(el.getAttribute("data-bk"), hst.bookings); }, $sb);
      });
    }).catch(fail);
  }

  // lifeplus-cust-merge-v1: 2つの登録を1人にまとめる
  function mergePick(c) {
    openSheet("<h3>「" + esc(c.name) + "」とまとめる方を選ぶ</h3>" +
      '<p class="note">同じ方なのに、名簿に2人いるときに使います。お名前・フリガナ・電話番号・カルテ番号で探せます。</p>' +
      '<input class="search" id="mq" type="search" placeholder="名前・フリガナ・電話番号・カルテ番号" aria-label="まとめる方を探す">' +
      '<div class="card" id="ml" style="padding:4px 12px"><div class="empty">探す言葉を入れてください</div></div>' +
      '<button class="btn gray wide" id="mno">やめる</button>');
    $("#mno").onclick = function () { closeSheet(); custSheet(c.id); };
    var t, list = [];
    $("#mq").oninput = function () {
      var q = this.value.trim(); clearTimeout(t);
      if (!q) { $("#ml").innerHTML = '<div class="empty">探す言葉を入れてください</div>'; return; }
      t = setTimeout(function () {
        api("admin_customers", { q: q }).then(function (r) {
          list = r.customers.filter(function (x) { return x.id !== c.id; });
          $("#ml").innerHTML = list.length ? list.map(function (x, i) {
            return '<button class="cust" data-mp="' + i + '"><span class="av">' + esc((x.name || "？").slice(0, 1)) + '</span><span class="g"><span class="nm">' + esc(x.name) + "</span><br>" +
              '<span class="sb">' + esc([x.chartNo ? "No." + x.chartNo : "", x.kana, x.phone ? telText(x.phone) : "", x.hasLine ? "LINEあり" : "LINEなし", "来院 " + x.visits + "回"].filter(Boolean).join("　")) + "</span></span></button>";
          }).join("") : '<div class="empty">見つかりませんでした。</div>';
          on("[data-mp]", function (el) { mergeConfirm(c, list[Number(el.getAttribute("data-mp"))]); }, $("#ml"));
        }, fail);
      }, 300);
    };
  }
  function mergeConfirm(c, d) {
    if (c.hasLine && d.hasLine) { toast(ERR.merge_both_line); return; }
    var keep = d.hasLine && !c.hasLine ? d : c, gone = keep === c ? d : c;
    var both = keep.chartNo && gone.chartNo && keep.chartNo !== gone.chartNo;
    var nmDiff = keep.name && gone.name && keep.name !== gone.name;
    var nf = nmDiff && keep.hasLine && !gone.hasLine ? "other" : "keep";   // 店頭で入れたお名前（漢字のことが多い）を先に選んでおく
    openSheet("<h3>1人にまとめますか？</h3>" +
      '<dl class="facts"><div><dt>残す方</dt><dd>' + esc(keep.name) + "（" + (keep.hasLine ? "LINEあり" : "LINEなし") + "）</dd></div>" +
      "<div><dt>まとめて消える方</dt><dd>" + esc(gone.name) + "（" + (gone.hasLine ? "LINEあり" : "LINEなし") + "）</dd></div></dl>" +
      '<p class="note">消える方の予約の履歴（これからの予約も）・メモは、残す方に移ります。お名前・フリガナ・電話番号は残す方のものを使い、空いていれば消える方から入れます。' +
      (keep.hasLine || gone.hasLine ? "LINE のある方を残すので、これからの予約のお知らせもLINEに届きます。" : "") + "元に戻せません。</p>" +
      (nmDiff ? '<div class="f"><span>お名前が違います。残すお名前を選んでください（フリガナも一緒に）</span><div class="chips" role="radiogroup">' +
        '<button class="chip' + (nf === "keep" ? " on" : "") + '" data-nf="keep" role="radio" aria-checked="' + (nf === "keep") + '">' + esc(keep.name) + "</button>" +
        '<button class="chip' + (nf === "other" ? " on" : "") + '" data-nf="other" role="radio" aria-checked="' + (nf === "other") + '">' + esc(gone.name) + "</button></div></div>" : "") +
      (both ? '<div class="f"><span>カルテ番号が2つあります。残す番号を選んでください</span><div class="chips" role="radiogroup">' +
        '<button class="chip on" data-cf="keep" role="radio" aria-checked="true">' + esc(keep.chartNo) + '</button><button class="chip" data-cf="other" role="radio" aria-checked="false">' + esc(gone.chartNo) + "</button></div></div>" : "") +
      '<button class="btn mint wide" id="mgok">まとめる</button><button class="btn gray wide" id="mgno">やめる</button>');
    var cf = "keep";
    on("[data-nf]", function (el) { nf = el.getAttribute("data-nf"); $$("[data-nf]", $sb).forEach(function (b) { var y = b === el; b.classList.toggle("on", y); b.setAttribute("aria-checked", String(y)); }); }, $sb);
    on("[data-cf]", function (el) { cf = el.getAttribute("data-cf"); $$("[data-cf]", $sb).forEach(function (b) { var y = b === el; b.classList.toggle("on", y); b.setAttribute("aria-checked", String(y)); }); }, $sb);
    $("#mgno").onclick = function () { closeSheet(); custSheet(c.id); };
    $("#mgok").onclick = function () {
      busy($("#mgok"), api("admin_customer_merge", { customerId: c.id, otherId: d.id, chartFrom: both ? cf : undefined, nameFrom: nmDiff ? (keep === c ? nf : (nf === "keep" ? "keep" : "other")) : undefined })).then(function (r) {
        toast("1人にまとめました（予約の履歴 " + r.moved + "件を移しました）");
        A.custs = null; closeSheet();
        if (A.tab === "cust") loadCust();
        custSheet(r.keepId);
      }, fail);
    };
  }

  // =============================================================
  // 予約を手で入れる
  // =============================================================
  function bookForm(o) {
    var menus = A.init.menus, cust = o.customer || null, picked = null, date = o.date, want = o.time || null;
    var menuOpts = A.init.businesses.map(function (bz) {
      return '<optgroup label="' + esc(bz.name) + '">' + menus.filter(function (m) { return m.businessId === bz.id; }).map(function (m) {
        return '<option value="' + esc(m.id) + '">' + esc(m.name) + "（" + m.durationMin + "分）</option>";
      }).join("") + "</optgroup>";
    }).join("");
    openSheet("<h3>予約を入れる</h3>" +
      '<div id="who"></div>' +
      '<label class="f"><span>メニュー</span><select id="bm">' + menuOpts + "</select></label>" +
      '<label class="f"><span>日にち</span><input type="date" id="bd" value="' + esc(date) + '" min="' + esc(A.init.today) + '"></label>' +
      '<div class="f"><span>時間</span><div id="bt"></div></div>' +
      '<label class="check"><input type="checkbox" id="bany"' + (o.any ? " checked" : "") + '>受付時間の外も出す（知り合いなど）</label>' +   // lifeplus-hours-kind-v1
      '<label class="check"><input type="checkbox" id="bov"' + (o.overlap ? " checked" : "") + '>ほかの予約と時間が重なっても入れる（手入力だけ・ボディケアの途中も選べます）</label>' +   // lifeplus-overlap-v1 / lifeplus-overlap-v2
      '<label class="check" id="tellw"><input type="checkbox" id="btell" checked>患者さんのLINEに知らせる</label>' +
      '<p class="note">手で入れた予約は、初めての方でもすぐ確定になります。休み・×の時間にも入れられます。<b class="tk staff">手</b>は手入力だけの時間、<b class="tk other">外</b>は受付時間の外です（どちらもお客さまには見えません）。</p>' +
      '<button class="btn mint wide" id="bgo" disabled>この内容で入れる</button><button class="btn gray wide" id="bno">やめる</button>');

    function drawWho() {
      if (cust) {
        $("#who").innerHTML = '<dl class="facts" style="margin-top:6px"><div><dt>お客さま</dt><dd>' + esc(cust.name) + (cust.phone ? "<br>" + esc(telText(cust.phone)) : "") +
          '</dd></div>' + (cust.chartNo ? '<div><dt>カルテ番号</dt><dd>' + esc(cust.chartNo) + '</dd></div>' : '') + '</dl><button class="link" id="wch">別の人にする</button>' +
          (cust.chartNo ? '' : '<label class="f"><span>カルテ番号（この方にまだ無ければ付けられます・任意）</span><input id="bc2" inputmode="numeric" maxlength="20" autocomplete="off"></label>');   // lifeplus-chart-no-v1
        $("#wch").onclick = function () { cust = null; drawWho(); };
      } else {
        $("#who").innerHTML = '<label class="f"><span>カルテ番号（入れると登録済みの方を呼び出します・任意）</span><input id="bc" inputmode="numeric" maxlength="20" autocomplete="off" placeholder="例：1234"></label>' +
          '<div class="note" id="bcmsg" style="margin-top:-4px"></div>' +   // lifeplus-chart-no-v1
          '<label class="f"><span>お名前' + (can("customers") ? "（名簿にいる方は候補から選べます）" : "") + '</span><input id="bn" maxlength="30" autocomplete="off" enterkeyhint="next" placeholder="例：山田 花子"></label>' +
          '<div id="sug"></div>' +
          '<label class="f"><span>フリガナ</span><input id="bk" maxlength="40" autocomplete="off" enterkeyhint="next" placeholder="ヤマダ ハナコ"></label>' +
          '<label class="f"><span>電話番号</span><input id="bp" type="tel" inputmode="tel" maxlength="15" autocomplete="off" enterkeyhint="done" placeholder="090-1234-5678"></label>';
        /* lifeplus-chart-no-v1: カルテ番号を入れたら、その方を呼び出す（お名前・電話が入った状態になる） */
        var tc;
        $("#bc").oninput = function () {
          var v = this.value.trim(); clearTimeout(tc); $("#bcmsg").textContent = "";
          if (!v) return;
          tc = setTimeout(function () {
            api("admin_customer_by_chart", { chartNo: v }).then(function (r) {
              if (!$("#bc") || $("#bc").value.trim() !== v) return;   // 打ち直している途中
              if (r.customer) { cust = r.customer; drawWho(); toast("カルテ番号 " + v + " の " + r.customer.name + " さんを呼び出しました"); }
              else $("#bcmsg").textContent = "この番号の方はまだいません。下にお名前などを入れると、この番号で登録します。";
            }, function () { /* 呼び出せなくても、手で入れられる */ });
          }, 400);
        };
        var t;
        $("#bn").oninput = function () {
          var q = this.value.trim(); clearTimeout(t);
          if (!q || !can("customers")) { $("#sug").innerHTML = ""; return; }
          t = setTimeout(function () {
            api("admin_customers", { q: q }).then(function (r) {
              var $s = $("#sug"); if (!$s) return;
              $s.innerHTML = r.customers.slice(0, 5).map(function (c) {
                return '<button class="chip" data-pick="' + esc(c.id) + '" style="margin:0 6px 6px 0">' + esc(c.name) + (c.phone ? "　" + esc(telText(c.phone).slice(-4)) : "") + "</button>";
              }).join("");
              on("[data-pick]", function (el) { cust = r.customers.filter(function (c) { return c.id === el.getAttribute("data-pick"); })[0]; drawWho(); }, $s);
            }, function () { /* 候補は出なくてもよい */ });
          }, 300);
        };
      }
      $("#tellw").hidden = !(cust && cust.hasLine);
    }
    function loadTimes() {
      picked = null; $("#bgo").disabled = true;
      var mid = $("#bm").value; date = $("#bd").value;
      if (!date) { $("#bt").innerHTML = ""; return; }
      $("#bt").innerHTML = '<div class="spinner" aria-hidden="true" style="margin:8px auto"></div>';
      api("admin_slots", { date: date, menuId: mid, any: !!($("#bany") && $("#bany").checked), overlap: !!($("#bov") && $("#bov").checked) }).then(function (r) {   // lifeplus-overlap-v1
        var $t = $("#bt"); if (!$t) return;
        if (!r.slots.length) { $t.innerHTML = '<p class="note">この日は入れられる時間がありません（受付のない曜日か、埋まっています）。「受付時間の外も出す」で、ほかの時間も選べます。</p>'; return; }
        $t.innerHTML = '<div class="times">' + r.slots.map(function (s) {
          var k = s.kind || "public";
          return '<button class="time ' + esc(k === "public" ? "" : k) + (s.busy ? " busy" : "") + '" data-at="' + esc(s.startsAt) + '" data-t="' + esc(s.time) + '">' + esc(s.time) +
            (k === "staff" ? '<b class="tk staff">手</b>' : k === "other" ? '<b class="tk other">外</b>' : "") +
            (s.busy ? '<b class="tk ov">重</b>' : "") + "</button>";   // lifeplus-overlap-v1: もう予約がある時間
        }).join("") + "</div>";
        var pick = function (el) {
          $$(".time", $t).forEach(function (x) { x.classList.toggle("on", x === el); });
          picked = el.getAttribute("data-at"); $("#bgo").disabled = false;
        };
        on(".time", pick, $t);
        if (want) { var w = $('[data-t="' + want + '"]', $t); if (w) { pick(w); w.scrollIntoView({ block: "nearest" }); } else toast(want + " からは、このメニューは入れられません。"); want = null; }
      }, fail);
    }
    // 選んだ時間の枠に合うメニュー（接骨院ならその事業）を先に選んでおく
    if (o.menuId) $("#bm").value = o.menuId;
    drawWho();
    $("#bm").onchange = loadTimes; $("#bd").onchange = loadTimes; $("#bany").onchange = loadTimes;
    $("#bov").onchange = loadTimes;   // lifeplus-overlap-v1
    $("#bno").onclick = closeSheet;
    $("#bgo").onclick = function () {
      if (!picked) return;
      var p = { menuId: $("#bm").value, startsAt: picked, tellPatient: !!(cust && cust.hasLine && $("#btell").checked) };
      p.chartNo = cust ? ($("#bc2") ? $("#bc2").value.trim() : "") : ($("#bc") ? $("#bc").value.trim() : "");   // lifeplus-chart-no-v1
      p.allowOverlap = !!($("#bov") && $("#bov").checked);   // lifeplus-overlap-v1
      if (cust) p.customerId = cust.id;
      else {
        p.name = $("#bn").value.trim(); p.nameKana = $("#bk").value.trim(); p.phone = $("#bp").value.trim();
        if (!p.name) { toast(ERR.name_required); return; }
      }
      busy($("#bgo"), api("admin_book", p)).then(function (r) {
        closeSheet(); toast(r.sent ? "予約を入れて、LINEでお知らせしました" : "予約を入れました");
        A.tab = "day"; loadDay(date);
      }, fail);
    };
    loadTimes();
  }

  // =============================================================
  // スタッフ（HIROさんだけ）  marker: staff-ui-v1
  // =============================================================
  function inviteUrl(code) { return "https://liff.line.me/" + CFG.LIFF_ID + "/admin/?join=" + encodeURIComponent(code); }
  function untilText(iso) {
    var d = new Date(Date.parse(iso) + 9 * 3600000);
    return (d.getUTCMonth() + 1) + "/" + d.getUTCDate() + " " + hm(d.getUTCHours() * 60 + d.getUTCMinutes());
  }
  function permText(ps) {
    var t = PERM_LABELS.filter(function (p) { return ps.indexOf(p[0]) >= 0; }).map(function (p) { return p[2]; });
    return t.length ? t.join("・") : "予約表を見るだけ";
  }
  function showStaff() {
    loadingMain("スタッフ");
    api("admin_staff").then(function (r) {
      A.staff = r.staff;
      if (A.tab !== "staff") return;
      var h = '<div class="card" style="padding:4px 12px">' + (r.staff.length ? r.staff.map(function (s) {
        var st = s.joined ? '<span class="pill reg">参加済み</span>' : s.inviteExpired ? '<span class="pill ns">招待の期限切れ</span>' : '<span class="pill new">招待中</span>';
        return '<button class="cust" data-s="' + esc(s.id) + '"><span class="av">' + esc(s.label.slice(0, 1)) + "</span>" +
          '<span class="g"><span class="nm">' + esc(s.label) + "</span><br>" +
          '<span class="sb">' + esc(permText(s.perms)) + "</span></span>" + st + "</button>";
      }).join("") : '<div class="empty">まだ誰もいません。</div>') + "</div>" +
        '<button class="btn mint wide" id="sadd">＋ 人を追加する（招待リンクを作る）</button>' +
        '<p class="note">招待リンクをLINEで送り、相手がLINEで開くと参加になります。リンクは1回だけ・' + "3日間使えます。" +
        "予約表を見るのは全員できます。それ以外は人ごとに選べます。</p>" +
        '<h2 class="devh">お店の端末（LINEなし）</h2><div id="devs"><div class="boot"><div class="spinner" aria-hidden="true"></div></div></div>';
      frame('<div class="day"><h1 class="title">スタッフ</h1></div><div class="sub">管理画面を使える人・端末</div>', h);
      $("#sadd").onclick = function () { staffForm(null); };
      on("[data-s]", function (el) { staffForm(r.staff.filter(function (x) { return x.id === el.getAttribute("data-s"); })[0]); });
      showDevices();
    }, fail);
  }

  // ---------- お店の端末（HIROさんだけ）  marker: admin-device-v1 ----------
  //   ここで6桁の番号を出し、お店のPC・タブレットで管理画面を開いて番号を入れると、その端末が登録される
  var ADMIN_URL = CFG.ADMIN_URL || "https://lifeplusllc.com/admin/";
  var DEV_PERMS = PERM_LABELS.filter(function (p) { return p[0] !== "notify"; });
  function uaText(ua) {
    ua = String(ua || "");
    var os = /iPad/.test(ua) ? "iPad" : /iPhone/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "";
    var br = /Edg\//.test(ua) ? "Edge" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /Firefox\//.test(ua) ? "Firefox" : "";
    return [os, br].filter(Boolean).join("・");
  }
  function showDevices() {
    api("admin_devices").then(function (r) {
      var box = $("#devs"); if (!box || A.tab !== "staff") return;
      box.innerHTML = '<div class="card" style="padding:4px 12px">' + (r.devices.length ? r.devices.map(function (d) {
        var st = d.paired ? '<span class="pill reg">使えます</span>' : d.pairing ? '<span class="pill new">番号を出しています</span>' : '<span class="pill ns">まだ登録していません</span>';
        var sub = permText(d.perms) + (d.paired ? "　" + (uaText(d.ua) ? uaText(d.ua) + "・" : "") + (d.lastSeen ? "最後に開いたのは " + untilText(d.lastSeen) : "") : "");
        return '<button class="cust" data-d="' + esc(d.id) + '"><span class="av">端</span>' +
          '<span class="g"><span class="nm">' + esc(d.label) + "</span><br>" +
          '<span class="sb">' + esc(sub) + "</span></span>" + st + "</button>";
      }).join("") : '<div class="empty">まだありません。</div>') + "</div>" +
        '<button class="btn mint wide" id="dadd">＋ お店の端末を登録する（番号を出す）</button>' +
        '<p class="note">お店のPCやタブレットで、LINEを使わずに予約管理を開けるようにします。番号は15分・1回だけ使えます。' +
        "端末ではLINEの通知は受け取れません。180日開かなかった端末は、登録が外れます。</p>";
      $("#dadd").onclick = function () { deviceForm(null); };
      on("[data-d]", function (el) { deviceForm(r.devices.filter(function (x) { return x.id === el.getAttribute("data-d"); })[0]); });
    }, fail);
  }
  function deviceForm(d) {
    var ps = d ? d.perms : ["bookings"];
    openSheet("<h3>" + (d ? esc(d.label) : "お店の端末を登録する") + "</h3>" +
      (d && d.paired ? '<p class="note">' + esc(uaText(d.ua) || "端末") + (d.pairedAt ? "　登録 " + untilText(d.pairedAt) : "") + (d.lastSeen ? "　最後に開いたのは " + untilText(d.lastSeen) : "") + "</p>" : "") +
      '<label class="f"><span>呼び名（例：受付PC、施術室のiPad）</span><input id="dl" maxlength="30" value="' + esc(d ? d.label : "") + '"></label>' +
      '<div class="f"><span>できること</span>' +
      '<label class="check" style="color:var(--mute)"><input type="checkbox" checked disabled>予約表を見る（全員）</label>' +
      DEV_PERMS.map(function (p) {
        return '<label class="check"><input type="checkbox" data-dperm="' + p[0] + '"' + (ps.indexOf(p[0]) >= 0 ? " checked" : "") + ">" + esc(p[1]) + "</label>";
      }).join("") + "</div>" +
      '<p class="note">「スタッフ」を付けると、この端末からも番号を出して端末を足したり、外したりできます。受付に置く端末に付けるときは、置き場所に気をつけてください。</p>' +
      (d ? '<button class="btn wide" id="ds">保存する</button>' : '<button class="btn mint wide" id="ds">番号を出す</button>') +
      (d ? '<button class="btn line wide" id="dre">番号を出し直す' + (d.paired ? "（いまの端末は使えなくなります）" : "") + "</button>" : "") +
      (d ? '<div class="danger-zone" style="text-align:center"><button class="link red" id="ddel">この端末を外す（管理画面を使えなくする）</button></div>' : "") +
      '<button class="btn gray wide" id="dn">やめる</button>');
    var perms = function () { return $$("[data-dperm]", $sb).filter(function (x) { return x.checked; }).map(function (x) { return x.getAttribute("data-dperm"); }); };
    $("#dn").onclick = closeSheet;
    $("#ds").onclick = function () {
      var label = $("#dl").value.trim();
      if (!label) { toast(ERR.label_required); return; }
      if (d) busy($("#ds"), api("admin_device_update", { id: d.id, label: label, perms: perms() })).then(function () { closeSheet(); toast("保存しました"); showStaff(); }, fail);
      else busy($("#ds"), api("admin_device_code", { label: label, perms: perms() })).then(function (r) { showPairCode(label, r); showStaff(); }, fail);
    };
    if ($("#dre")) $("#dre").onclick = function () {
      busy($("#dre"), api("admin_device_code", { id: d.id })).then(function (r) { showPairCode(d.label, r); showStaff(); }, fail);
    };
    if ($("#ddel")) $("#ddel").onclick = function () {
      confirmSheet("「" + d.label + "」を外しますか？", "外すと、その端末ではすぐに管理画面を開けなくなります。", "外す", function () {
        return api("admin_device_del", { id: d.id }).then(function () { closeSheet(); toast("外しました"); showStaff(); });
      });
    };
  }
  function showPairCode(label, r) {
    openSheet("<h3>「" + esc(label) + "」の番号</h3>" +
      '<p class="pair-code" aria-label="番号">' + esc(r.code.slice(0, 3)) + "<span></span>" + esc(r.code.slice(3)) + "</p>" +
      '<p class="note" style="text-align:center">' + untilText(r.expires) + "まで・1回だけ使えます</p>" +
      '<ol class="pair-steps"><li>お店の端末のブラウザ（Safari・Chrome など）で、次のページを開きます<br><b class="mono">' + esc(ADMIN_URL) + "</b></li>" +
      "<li>「この端末を登録する」に、上の番号を入れます</li></ol>" +
      '<button class="btn line wide" id="pcopy">ページのアドレスをコピー</button>' +
      '<button class="btn gray wide" id="pok">閉じる</button>' +
      '<p class="note">番号は、登録する端末の前でだけ見せてください。LINEなどで送らないでください。</p>');
    $("#pok").onclick = closeSheet;
    $("#pcopy").onclick = function () {
      var done = function () { toast("コピーしました"); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ADMIN_URL).then(done, function () { toast("長押しでコピーしてください"); });
      else toast("長押しでコピーしてください");
    };
  }

  // ---------- 端末を登録する画面（LINE を使わずに開くとき） ----------
  function showPair(msg) {
    A.init = null;
    $app.innerHTML = '<div class="pair">' +
      '<h1><b>LIFE PLUS</b> 予約管理</h1>' +
      (msg ? '<p class="pair-msg">' + esc(msg) + "</p>" : "") +
      '<div class="card"><h2>この端末を登録する</h2>' +
      '<p class="note">HIROさんの管理画面（スタッフ → お店の端末）に出る6桁の番号を入れてください。登録すると、次からはこのページを開くだけで使えます。</p>' +
      '<label class="f"><span>6桁の番号</span><input id="pc" inputmode="numeric" autocomplete="one-time-code" maxlength="7"></label>' +
      '<button class="btn mint wide" id="pgo">登録する</button></div>' +
      (window.liff && CFG.LIFF_ID ? '<button class="link" id="plogin">HIROさん・スタッフは LINE でログイン</button>' : "") +
      "</div>";
    var go = function () {
      var c = $("#pc").value.replace(/[^0-9]/g, "");
      if (c.length !== 6) { toast("番号は6桁です。"); return; }
      busy($("#pgo"), fetch(CFG.API_URL, { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "device_pair", code: c, ua: navigator.userAgent.slice(0, 200) }) })
        .then(function (r) { return r.json().catch(function () { return { error: "server_error" }; }); }, function () { return { error: "network" }; }))
        .then(function (j) {
          if (!j || !j.deviceToken) { toast(ERR[j && j.error] || ERR.server_error); return; }
          A.dev = j.deviceToken; saveDev(j.deviceToken);
          start().then(function () { toast("登録しました。次からはこのページを開くだけで使えます"); });
        });
    };
    $("#pgo").onclick = go;
    $("#pc").onkeydown = function (e) { if (e.key === "Enter") go(); };
    if ($("#plogin")) $("#plogin").onclick = function () {
      liff.init({ liffId: CFG.LIFF_ID }).then(function () { liff.login({ redirectUri: location.href.replace(/[?&]pair\b[^&]*/, "") }); });
    };
  }
  function staffForm(s) {
    var ps = s ? s.perms : ["closures"];
    openSheet("<h3>" + (s ? esc(s.label) : "人を追加する") + "</h3>" +
      (s && s.joined ? '<p class="note">LINE名：' + esc(s.lineName || "—") + (s.lastSeen ? "　最後に開いたのは " + untilText(s.lastSeen) : "") + "</p>" : "") +
      '<label class="f"><span>呼び名（自分用。例：受付さん、朋子）</span><input id="sl" maxlength="30" value="' + esc(s ? s.label : "") + '"></label>' +
      '<div class="f"><span>できること</span>' +
      '<label class="check" style="color:var(--mute)"><input type="checkbox" checked disabled>予約表を見る（全員）</label>' +
      STAFF_PERMS.map(function (p) {   // device-perms-v2: LINE のスタッフには「スタッフ」「設定」は出さない
        return '<label class="check"><input type="checkbox" data-perm="' + p[0] + '"' + (ps.indexOf(p[0]) >= 0 ? " checked" : "") + ">" + esc(p[1]) + "</label>";
      }).join("") + "</div>" +
      (s ? '<button class="btn wide" id="ss">保存する</button>' : '<button class="btn mint wide" id="ss">招待リンクを作る</button>') +
      (s && !s.joined ? '<button class="btn line wide" id="sre">招待リンクを出し直す</button>' : "") +
      (s ? '<div class="danger-zone" style="text-align:center"><button class="link red" id="sdel">この人を外す（管理画面を使えなくする）</button></div>' : "") +
      '<button class="btn gray wide" id="sn">やめる</button>');
    var perms = function () { return $$("[data-perm]", $sb).filter(function (x) { return x.checked; }).map(function (x) { return x.getAttribute("data-perm"); }); };
    $("#sn").onclick = closeSheet;
    $("#ss").onclick = function () {
      var label = $("#sl").value.trim();
      if (!label) { toast(ERR.label_required); return; }
      if (s) {
        busy($("#ss"), api("admin_staff_update", { id: s.id, label: label, perms: perms() })).then(function () { closeSheet(); toast("保存しました"); showStaff(); }, fail);
      } else {
        busy($("#ss"), api("admin_staff_invite", { label: label, perms: perms() })).then(function (r) { showInvite(label, r); showStaff(); }, fail);
      }
    };
    if ($("#sre")) $("#sre").onclick = function () {
      busy($("#sre"), api("admin_staff_invite", { id: s.id })).then(function (r) { showInvite(s.label, r); showStaff(); }, fail);
    };
    if ($("#sdel")) $("#sdel").onclick = function () {
      confirmSheet("「" + s.label + "」を外しますか？", "外すと、すぐに管理画面を使えなくなります。また使ってもらうときは、もう一度招待します。", "外す", function () {
        return api("admin_staff_del", { id: s.id }).then(function () { closeSheet(); toast("外しました"); showStaff(); });
      });
    };
  }
  function showInvite(label, r) {
    var url = inviteUrl(r.code);
    var msg = "LIFE PLUS 予約管理への招待です。\nLINEで開いてください（" + untilText(r.expires) + "まで・1回だけ使えます）\n" + url;
    openSheet("<h3>招待リンクができました</h3>" +
      '<p class="note">' + "「" + esc(label) + "」に、LINEで送ってください。" + untilText(r.expires) + "まで使えます。</p>" +
      '<label class="f"><span>招待リンク</span><input id="iu" readonly value="' + esc(url) + '"></label>' +
      '<button class="btn mint wide" id="iline">LINEで送る</button>' +
      '<button class="btn line wide" id="icopy">リンクをコピー</button>' +
      '<button class="btn gray wide" id="iok">閉じる</button>' +
      '<p class="note">このリンクを開いた人が参加します。ほかの人に見せないでください。</p>');
    $("#iok").onclick = closeSheet;
    $("#icopy").onclick = function () {
      var done = function () { toast("コピーしました"); };
      var old = function () { var i = $("#iu"); i.focus(); i.select(); try { document.execCommand("copy"); done(); } catch (_) { toast("長押しでコピーしてください"); } };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, old); else old();
    };
    $("#iline").onclick = function () {
      var share = "https://line.me/R/share?text=" + encodeURIComponent(msg);
      if (liff.isInClient()) liff.openWindow({ url: share, external: false }); else window.open(share, "_blank");
    };
  }

  // 招待リンクから開いた人を参加させる
  function joinIfInvited() {
    var m = /[?&]join=([A-Za-z0-9_-]{8,40})/.exec(location.search);
    if (!m) return Promise.resolve();
    return api("staff_join", { code: m[1] }).then(function (r) {
      // リンクの join= だけ消す（もう一度読み込んでも参加し直さない）
      var rest = location.search.replace(/^\?/, "").split("&").filter(function (x) { return x && x.indexOf("join=") !== 0; }).join("&");
      try { history.replaceState(null, "", location.pathname + (rest ? "?" + rest : "")); } catch (_) { /* 何もしない */ }
      if (!r.already) setTimeout(function () { toast("参加しました。これから管理画面を使えます"); }, 600);
    }, function (e) {
      if (e.code === "no_token" || e.code === "token_invalid") throw e;
      var x = new Error(e.code); x.code = e.code; x.join = true; throw x;
    });
  }


  // =============================================================
  // 設定（HIROさんだけ）  marker: lifeplus-settings-v1
  //   受付時間（曜日ごと・種類つき）と、予約の決まりごと
  //   種類：お客さまに見せる（予約ページで選べる）／手入力だけ（予約表にうっすら出て、手で入れるときだけ選べる）
  // =============================================================
  var WD_ISO = [[1, "月"], [2, "火"], [3, "水"], [4, "木"], [5, "金"], [6, "土"], [7, "日"]];
  function showSettings() {
    loadingMain("設定");
    Promise.all([api("admin_settings"), api("admin_menus")]).then(function (rs) { A.set = JSON.parse(JSON.stringify(rs[0])); A.menus = rs[1]; renderSettings(); }, fail);   // lifeplus-menu-edit-v1
  }
  function renderSettings() {
    var S = A.set, h = "";
    h += '<div class="card"><h2 style="margin-top:0">受付時間</h2>' +
      '<p class="note"><b class="kind public">見せる</b> お客さまの予約ページで選べる時間です。<br>' +
      '<b class="kind staff">手入力だけ</b> お客さまには見えません。予約表にうっすら出て、手で予約を入れるときだけ選べます（知り合いなど）。</p>';
    WD_ISO.forEach(function (w) {
      var rows = S.hours.map(function (x, i) { return { x: x, i: i }; }).filter(function (o) { return o.x.weekday === w[0]; })
        .sort(function (a, b) { return toMin(a.x.open) - toMin(b.x.open); });
      h += '<div class="wdrow"><div class="wdname' + (w[0] === 7 ? " sun" : w[0] === 6 ? " sat" : "") + '">' + w[1] + '</div><div class="wdlist">' +
        (rows.length ? rows.map(function (o) {
          var x = o.x;
          return '<div class="hrow ' + esc(x.kind) + '">' +
            '<select data-hk="' + o.i + '" aria-label="種類"><option value="public"' + (x.kind === "public" ? " selected" : "") + '>見せる</option><option value="staff"' + (x.kind === "staff" ? " selected" : "") + ">手入力だけ</option></select>" +
            '<select data-ho="' + o.i + '" aria-label="何時から">' + timeOptions(5 * 60, 23 * 60 + 45, x.open) + "</select><span>〜</span>" +
            '<select data-hc="' + o.i + '" aria-label="何時まで">' + timeOptions(5 * 60 + 15, 24 * 60, x.close) + "</select>" +
            '<button class="link red" data-hdel="' + o.i + '" aria-label="この時間を消す">×</button></div>';
        }).join("") : '<div class="note" style="margin:6px 0">受付なし</div>') +
        '<button class="link" data-hadd="' + w[0] + '">＋ 時間を足す</button></div></div>';
    });
    h += "</div>";
    h += '<div class="card"><h2 style="margin-top:0">予約の決まりごと</h2>' +
      '<label class="f"><span>予約の締め切り（開始の何分前まで予約を受け付けるか）</span><input type="number" id="sl" min="0" max="2880" step="15" value="' + esc(S.leadMinutes) + '"></label>' +
      // lifeplus-cancel-rule-v1: 取り消しの締め切りは予約と別に決める。過ぎた予約は、お客さまの画面に取り消しのボタンを出さない
      '<label class="f"><span>取り消しの締め切り（開始の何分前までお客さまが自分で取り消せるか）</span><input type="number" id="sc" min="0" max="2880" step="15" value="' + esc(S.cancelMinutes != null ? S.cancelMinutes : S.leadMinutes) + '"></label>' +
      '<label class="f"><span>何日先まで予約できるか</span><input type="number" id="sh" min="1" max="365" value="' + esc(S.horizonDays) + '"></label>' +
      '<label class="f"><span>ドタキャンが何回続いたら、通院中でも仮予約に戻すか</span><input type="number" id="sn" min="1" max="10" value="' + esc(S.noshowLimit) + '"></label>' +
      '<p class="note">締め切りと何日先までは、お客さまの予約ページに使われます。手で入れる予約・取り消しには効きません。</p></div>';
    // lifeplus-cancel-rule-v1: キャンセルの案内（予約ページの「予約する」の前と、ご予約の状況の下に出る）
    h += '<div class="card"><h2 style="margin-top:0">キャンセルの案内</h2>' +
      '<p class="note">お客さまの予約ページで「予約する」の前と、ご予約の状況の下に出ます。空にすると出しません。<br>' +
      '<b>{予約}</b>・<b>{取消}</b>・<b>{回数}</b> と書いたところは、上の締め切りと回数に置きかわります（設定を変えても文を直さなくて大丈夫です）。</p>' +
      '<textarea id="sx" rows="6" maxlength="600" style="width:100%;box-sizing:border-box;font:inherit;padding:10px;border-radius:10px;border:1.5px solid #cfd6e4">' + esc(S.cancelNotice != null ? S.cancelNotice : "") + '</textarea>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:10px"><span class="note" style="margin:0">お客さまに見える形</span>' +
      '<button class="link" id="sxdef">元の文に戻す</button></div>' +
      '<div id="sxpv" class="note" style="background:#f6f7fb;border-radius:10px;padding:10px 12px;line-height:1.7;color:#3b4458"></div></div>';
    h += '<button class="btn mint wide" id="sgo">保存する</button><button class="btn gray wide" id="sre">元に戻す（保存しない）</button>';
    h += menusCard();   // lifeplus-menu-edit-v1
    frame('<div class="day"><h1 class="title">設定</h1></div><div class="sub">受付時間・予約の決まりごと・予約のメニュー</div>', h);
    wireMenus();
    var num = function (el) { return Number(el.value); };
    on("[data-hadd]", function (el) {
      var w = Number(el.getAttribute("data-hadd")), same = S.hours.filter(function (x) { return x.weekday === w; });
      var last = same.reduce(function (m, x) { return Math.max(m, toMin(x.close)); }, 0);
      var o = last ? Math.min(last, 23 * 60) : 17 * 60, c = Math.min(o + 60, 24 * 60);
      S.hours.push({ weekday: w, kind: last ? "staff" : "public", open: hm(o), close: hm(c) });
      renderSettings();
    });
    on("[data-hdel]", function (el) { S.hours.splice(Number(el.getAttribute("data-hdel")), 1); renderSettings(); });
    $$("[data-hk]").forEach(function (el) { el.onchange = function () { S.hours[Number(el.getAttribute("data-hk"))].kind = el.value; renderSettings(); }; });
    $$("[data-ho]").forEach(function (el) { el.onchange = function () { S.hours[Number(el.getAttribute("data-ho"))].open = el.value; }; });
    $$("[data-hc]").forEach(function (el) { el.onchange = function () { S.hours[Number(el.getAttribute("data-hc"))].close = el.value; }; });
    $("#sre").onclick = function () { showSettings(); };
    // lifeplus-cancel-rule-v1: 案内の見え方をその場で出す（サーバーの cancelNoticeText と同じ置きかえ）
    var mt = function (n) { n = Number(n); if (!(n > 0)) return "開始時刻"; var hh = Math.floor(n / 60), mm = n % 60; return (hh ? hh + "時間" : "") + (mm ? mm + "分" : ""); };
    var pv = function () {
      var t = String($("#sx").value || "").replace(/\{予約\}/g, mt($("#sl").value)).replace(/\{取消\}/g, mt($("#sc").value)).replace(/\{回数\}/g, String($("#sn").value)).trim();
      $("#sxpv").innerHTML = t ? esc(t).replace(/\n/g, "<br>") : "（空なので、お客さまには出しません）";
    };
    ["#sx", "#sl", "#sc", "#sn"].forEach(function (q) { $(q).addEventListener("input", pv); });
    $("#sxdef").onclick = function () { $("#sx").value = S.cancelNoticeDefault || ""; pv(); };
    pv();
    $("#sgo").onclick = function () {
      S.leadMinutes = num($("#sl")); S.horizonDays = num($("#sh")); S.noshowLimit = num($("#sn"));
      S.cancelMinutes = num($("#sc")); S.cancelNotice = $("#sx").value;   // lifeplus-cancel-rule-v1
      for (var i = 0; i < S.hours.length; i++) {
        if (toMin(S.hours[i].close) <= toMin(S.hours[i].open)) { toast("「何時まで」は「何時から」より後にしてください。"); return; }
      }
      busy($("#sgo"), api("admin_settings_save", { hours: S.hours, leadMinutes: S.leadMinutes, horizonDays: S.horizonDays, noshowLimit: S.noshowLimit,
                                         cancelMinutes: S.cancelMinutes, cancelNotice: S.cancelNotice }))
        .then(function (r) {
          A.set = JSON.parse(JSON.stringify(r));
          return api("admin_init").then(function (d) { d.me = A.init.me; A.init = d; renderSettings(); toast("保存しました"); });
        }, fail);
    };
  }

  // lifeplus-menu-edit-v1: 予約のメニュー（お客さまが予約のときに選ぶ項目）
  function menuPrice(m) {   // 予約ページの料金の出し方（docs/yoyaku/app.js の priceText）と同じ
    return m.priceLabel ? m.priceLabel : m.priceYen != null ? Number(m.priceYen).toLocaleString("ja-JP") + "円"
      : /保険外|自由診療|自費/.test(m.name) ? "施術内容により異なります" : "保険診療";
  }
  function menusCard() {
    var R = A.menus || { businesses: [], menus: [] };
    var h = '<div class="card menus-card"><h2 style="margin-top:0">予約のメニュー</h2>' +
      '<p class="note">お客さまが予約のときに選ぶ項目です。ここで変えると、すぐ予約ページに出ます（上の「保存する」は要りません）。</p>';
    R.businesses.forEach(function (b) {
      var ms = R.menus.filter(function (m) { return m.businessId === b.id; });
      h += '<h3 class="mh">' + esc(b.name) + "</h3>" + (ms.length ? ms.map(function (m) {
        return '<button class="mi' + (m.active ? "" : " off") + '" data-mid="' + esc(m.id) + '"><span class="mi-n">' + esc(m.name) +
          (m.active ? "" : '<em class="mi-off">止めている</em>') + "</span>" +
          '<span class="mi-m">' + m.durationMin + "分" + (m.bufferMin ? "（あと片付け" + m.bufferMin + "分）" : "") + "・" + esc(menuPrice(m)) + "</span>" +
          (m.description ? '<span class="mi-d">' + esc(m.description) + "</span>" : "") + "</button>";
      }).join("") : '<p class="note">メニューがありません</p>') +
        '<button class="link" data-madd="' + esc(b.id) + '">＋ ' + esc(b.name) + " のメニューを足す</button>";
    });
    return h + "</div>";
  }
  function wireMenus() {
    on("[data-mid]", function (el) { menuForm(A.menus.menus.filter(function (m) { return m.id === el.getAttribute("data-mid"); })[0]); });
    on("[data-madd]", function (el) { menuForm(null, el.getAttribute("data-madd")); });
  }
  function reloadMenus() { return api("admin_menus").then(function (r) { A.menus = r; return api("admin_init"); }).then(function (d) { d.me = A.init.me; A.init = d; renderSettings(); }); }
  function minOptions(from, to, sel) { var h = ""; for (var m = from; m <= to; m += 15) h += '<option value="' + m + '"' + (m === sel ? " selected" : "") + ">" + m + "分</option>"; return h; }
  function menuForm(m, bizId) {
    var x = m || { businessId: bizId, name: "", description: "", durationMin: 15, bufferMin: 0, priceYen: null, priceLabel: "", active: true, sort: (A.menus.menus.filter(function (v) { return v.businessId === bizId; }).length + 1) * 1 };
    var bname = (A.menus.businesses.filter(function (b) { return b.id === x.businessId; })[0] || {}).name || "";
    var pmode = x.priceLabel ? "label" : x.priceYen != null ? "yen" : "none";
    openSheet("<h3>" + (m ? "メニューを直す" : esc(bname) + " のメニューを足す") + "</h3>" +
      (m && m.upcoming ? '<p class="note">このメニューで入っている、これからの予約：' + m.upcoming + "件。時間を変えても、入っている予約の時間はそのままです。</p>" : "") +
      '<label class="f"><span>名前（お客さまが選ぶ項目・必須）</span><input id="mn" maxlength="30" value="' + esc(x.name) + '" placeholder="例：保険が使えるか分からない方"></label>' +
      '<label class="f"><span>説明（名前の下に小さく出ます）</span><textarea id="md" maxlength="120" placeholder="例：来院時にお話を伺って、保険か保険外かをご説明します">' + esc(x.description) + "</textarea></label>" +
      '<div class="two"><label class="f"><span>施術の時間</span><select id="mdu">' + minOptions(15, 240, x.durationMin) + "</select></label>" +
      '<label class="f"><span>あとの片付け（予約を入れない時間）</span><select id="mbu">' + minOptions(0, 120, x.bufferMin) + "</select></label></div>" +
      '<div class="f"><span>料金の所に出すもの</span><div class="chips" role="radiogroup">' +
        [["none", "出さない（保険診療）"], ["yen", "金額"], ["label", "言葉"]].map(function (o) { return '<button type="button" class="chip' + (pmode === o[0] ? " on" : "") + '" data-pm="' + o[0] + '" role="radio" aria-checked="' + (pmode === o[0]) + '">' + o[1] + "</button>"; }).join("") + "</div></div>" +
      '<label class="f" id="pyen"' + (pmode === "yen" ? "" : " hidden") + '><span>金額（円）</span><input id="mpy" type="number" min="0" step="100" value="' + (x.priceYen != null ? esc(x.priceYen) : "") + '"></label>' +
      '<label class="f" id="plab"' + (pmode === "label" ? "" : " hidden") + '><span>言葉（30字まで）</span><input id="mpl" maxlength="30" value="' + esc(x.priceLabel) + '" placeholder="例：来院時にご案内"></label>' +
      '<label class="f"><span>並び順（小さい数ほど上）</span><input id="mso" type="number" min="0" max="999" value="' + esc(x.sort) + '"></label>' +
      '<label class="check"><input type="checkbox" id="mac"' + (x.active ? " checked" : "") + ">予約ページに出す（外すと止める）</label>" +
      '<button class="btn mint wide" id="mgo">保存する</button>' +
      (m ? '<div class="danger-zone" style="text-align:center"><button class="link red" id="mdel">このメニューを消す</button></div>' : "") +
      '<button class="btn gray wide" id="mno">やめる</button>');
    on("[data-pm]", function (el) {
      pmode = el.getAttribute("data-pm");
      $$("[data-pm]", $sb).forEach(function (b) { var y = b === el; b.classList.toggle("on", y); b.setAttribute("aria-checked", String(y)); });
      $("#pyen").hidden = pmode !== "yen"; $("#plab").hidden = pmode !== "label";
    }, $sb);
    $("#mno").onclick = closeSheet;
    $("#mgo").onclick = function () {
      if (!$("#mn").value.trim()) { toast("名前を入れてください。"); return; }
      if (pmode === "yen" && $("#mpy").value === "") { toast("金額を入れてください。"); return; }
      if (pmode === "label" && !$("#mpl").value.trim()) { toast("料金の所に出す言葉を入れてください。"); return; }
      busy($("#mgo"), api("admin_menu_save", { id: m ? m.id : "", businessId: x.businessId, name: $("#mn").value, description: $("#md").value,
        durationMin: Number($("#mdu").value), bufferMin: Number($("#mbu").value),
        priceYen: pmode === "yen" ? Number($("#mpy").value) : null, priceLabel: pmode === "label" ? $("#mpl").value : "",
        sort: Number($("#mso").value) || 0, active: $("#mac").checked })).then(function () {
        closeSheet(); toast("保存しました"); return reloadMenus();
      }, fail);
    };
    if ($("#mdel")) $("#mdel").onclick = function () {
      if (m.used) { toast("このメニューは予約に使ったことがあるので消せません。「予約ページに出す」を外して止めてください。"); return; }
      confirmSheet("このメニューを消しますか？", "「" + m.name + "」を消します。元に戻せません。", "消す", function () {
        return api("admin_menu_del", { id: m.id }).then(function () { closeSheet(); toast("消しました"); return reloadMenus(); });
      });
    };
  }

  // =============================================================
  // ホームページ（お知らせ・求人・デイの時間・ボディケアの料金・写真）  marker: lifeplus-site-cms-v1
  //   site の権限がある人（HIROさん・権限を渡したスタッフ・お店の端末）だけ
  // =============================================================
  var SITE_SECS = [["news", "お知らせ"], ["jobs", "求人"], ["voices", "はたらく人の声"] /* lifeplus-site-voices-v1 */, ["day", "デイの時間"], ["menus", "ボディケアの料金"], ["photos", "写真"]];
  var NEWS_BIZ = [["all", "すべてのページ"], ["day", "デイサービス"], ["sekkotsu", "接骨院"], ["bodycare", "ボディケア"]];
  var JOB_BIZ = [["day", "デイサービス"], ["sekkotsu", "接骨院"], ["bodycare", "ボディケア"], ["company", "会社全体"]];
  var PHOTO_DEFAULT = {
    top_hero: "day-bench.jpg", top_day: "day-outing.jpg" /* lifeplus-top-hero-v3 */, top_kotsu: "spine.jpg", top_body: "studio.jpg",
    day_1: "day-flower.jpg", day_2: "day-training.jpg", kotsu_1: "care.jpg", kotsu_2: "spine.jpg",
    body_1: "body-towel.jpg", body_2: "body-hands.jpg", body_3: "studio.jpg", profile: "hiro.jpg",
  };
  function label(list, k) { var x = list.filter(function (p) { return p[0] === k; })[0]; return x ? x[1] : ""; }
  function opts(list, cur) { return list.map(function (p) { return '<option value="' + p[0] + '"' + (p[0] === cur ? " selected" : "") + ">" + esc(p[1]) + "</option>"; }).join(""); }
  function showSite() {
    loadingMain("ホームページ");
    api("admin_site").then(function (r) { A.site = r; A.siteSec = A.siteSec || "news"; renderSite(); }, fail);
  }
  function renderSite() {
    var S = A.site, sec = A.siteSec, h = "";
    h += '<div class="chips" role="group" aria-label="変える所">' + SITE_SECS.map(function (s) {
      return '<button class="chip' + (sec === s[0] ? " on" : "") + '" data-ss="' + s[0] + '" aria-pressed="' + (sec === s[0]) + '">' + s[1] + "</button>";
    }).join("") + "</div>";
    if (sec === "news") {
      h += '<button class="btn mint wide" id="nnew" style="margin:0 0 12px">＋ お知らせを書く</button>';
      h += S.news.length ? S.news.map(function (n, i) {
        var st = !n.published ? "下書き" : n.date > S.today ? "これから出る" : n.until && n.until < S.today ? "期限が過ぎた" : "出ている";
        return '<button class="card site-item" data-ni="' + i + '"><span class="si-top"><span class="si-date">' + esc(mdj(n.date)) + "</span>" +
          '<span class="si-tag">' + esc(label(NEWS_BIZ, n.business)) + "</span>" + '<span class="si-st' + (st === "出ている" ? " on" : "") + '">' + st + "</span></span>" +
          '<b class="si-title">' + esc(n.title) + "</b></button>";
      }).join("") : '<div class="empty">お知らせはまだありません</div>';
    } else if (sec === "jobs") {
      h += '<p class="note">「募集中」にした求人だけが、ホームページの採用情報に出ます。応募はフォームから届き、LINEでお知らせします。</p>';
      h += '<button class="btn mint wide" id="jnew" style="margin:0 0 12px">＋ 求人を作る</button>';
      h += S.jobs.length ? S.jobs.map(function (j, i) {
        return '<button class="card site-item" data-ji="' + i + '"><span class="si-top"><span class="si-tag">' + esc(label(JOB_BIZ, j.business)) + "</span>" +
          '<span class="si-tag">' + esc(j.employment) + "</span>" + '<span class="si-st' + (j.open ? " on" : "") + '">' + (j.open ? "募集中" : "募集していない") + "</span></span>" +
          '<b class="si-title">' + esc(j.title) + "</b></button>";
      }).join("") : '<div class="empty">求人はまだありません</div>';
    } else if (sec === "voices") {   // lifeplus-site-voices-v1
      h += '<p class="note">いま働いている職員の声を、採用情報のページに出せます。「出す」にしたものが1件もなければ、ページにこの欄は出ません。顔や名前を出すときは、ご本人の了解をもらってください。</p>';
      h += '<button class="btn mint wide" id="vnew" style="margin:0 0 12px">＋ 声を足す</button>';
      h += (S.voices || []).length ? S.voices.map(function (v, i) {
        return '<button class="card site-item voice-item" data-vi="' + i + '">' +
          (v.videoId ? '<img class="vi-th" alt="" src="https://i.ytimg.com/vi/' + esc(v.videoId) + '/default.jpg">' : v.photo ? '<img class="vi-th" alt="" src="' + esc(v.photo) + '">' : "") +
          '<span class="si-top"><span class="si-tag">' + esc(label(JOB_BIZ, v.business)) + "</span>" + (v.videoId ? '<span class="si-tag">動画</span>' : "") +
          '<span class="si-st' + (v.published ? " on" : "") + '">' + (v.published ? "出している" : "下書き") + "</span></span>" +
          '<b class="si-title">' + esc(v.name) + (v.role ? "（" + esc(v.role) + "）" : "") + "</b>" + (v.headline ? '<span class="note" style="margin:2px 0 0">' + esc(v.headline) + "</span>" : "") + "</button>";
      }).join("") : '<div class="empty">まだありません</div>';
    } else if (sec === "day") {
      var d = S.dayHours || {};
      h += '<div class="card"><h2 style="margin-top:0">デイサービスの利用時間</h2>' +
        '<label class="f"><span>平日の午前</span><input id="dha" maxlength="40" value="' + esc(d.am || "") + '" placeholder="例：9:00〜12:00"></label>' +
        '<label class="f"><span>平日の午後</span><input id="dhp" maxlength="40" value="' + esc(d.pm || "") + '" placeholder="例：13:30〜16:30"></label>' +
        '<label class="f"><span>日曜（1日型）</span><input id="dhs" maxlength="40" value="' + esc(d.sun || "") + '" placeholder="例：9:30〜16:30"></label>' +
        '<label class="f"><span>営業日</span><input id="dhd" maxlength="80" value="' + esc(d.days || "") + '" placeholder="例：月曜〜金曜・日曜・祝日（土曜はお休み）"></label>' +
        '<p class="note">接骨院・ボディケアの受付時間は「設定」の受付時間がそのままホームページに出ます。</p></div>' +
        '<button class="btn mint wide" id="dhgo">保存する</button>';
    } else if (sec === "menus") {
      h += '<p class="note">★名前と料金は、お客さまの予約ページにも同じものが出ます。時間（分）は予約の枠に関わるため、ここでは変えられません。</p>';
      h += S.menus.map(function (m, i) {
        return '<div class="card"><label class="check" style="float:right;margin:0"><input type="radio" name="mfeat" value="' + i + '"' + (m.featured ? " checked" : "") + ">おすすめ</label>" +
          '<div class="note" style="margin:0 0 4px">' + esc(m.durationMin) + "分</div>" +
          '<label class="f"><span>名前</span><input data-mn="' + i + '" maxlength="30" value="' + esc(m.name) + '"></label>' +
          '<label class="f"><span>料金（円）</span><input data-mp="' + i + '" type="number" inputmode="numeric" min="0" max="1000000" step="100" value="' + esc(m.priceYen == null ? "" : m.priceYen) + '"></label>' +
          '<label class="f"><span>ホームページの説明（ひとこと）</span><textarea data-md="' + i + '" maxlength="200" style="min-height:70px">' + esc(m.description || "") + "</textarea></label></div>";
      }).join("") + '<button class="btn mint wide" id="mgo">保存する</button>';
    } else {
      h += '<p class="note">写真を選ぶと、その場所の写真がすぐ入れ替わります。人の顔が写っている写真は、写っている方の了解をもらってから使ってください。</p>';
      h += '<div class="photo-grid">' + Object.keys(S.slots).map(function (k) {
        var custom = S.photos[k];
        return '<div class="card photo-slot"><img alt="" src="' + esc(custom || "../img/ph/" + PHOTO_DEFAULT[k]) + '">' +
          '<b>' + esc(S.slots[k]) + "</b><span class=\"note\" style=\"margin:2px 0 8px\">" + (custom ? "差し替え中" : "はじめの写真") + "</span>" +
          '<label class="btn small line pick">写真を選ぶ<input type="file" accept="image/*" data-pslot="' + k + '" hidden></label>' +
          (custom ? '<button class="link red" data-preset="' + k + '">はじめの写真に戻す</button>' : "") + "</div>";
      }).join("") + "</div>";
    }
    frame('<div class="day"><h1 class="title">ホームページ</h1></div><div class="sub">変えたらすぐホームページに出ます　<a href="../" target="_blank" rel="noopener" style="color:#fff">ホームページを開く</a></div>', h);
    on("[data-ss]", function (b) { A.siteSec = b.getAttribute("data-ss"); renderSite(); });
    if ($("#nnew")) $("#nnew").onclick = function () { newsForm(null); };
    on("[data-ni]", function (b) { newsForm(S.news[Number(b.getAttribute("data-ni"))]); });
    if ($("#jnew")) $("#jnew").onclick = function () { jobForm(null); };
    if ($("#vnew")) $("#vnew").onclick = function () { voiceForm(null); };   // lifeplus-site-voices-v1
    on("[data-vi]", function (b) { voiceForm(S.voices[Number(b.getAttribute("data-vi"))]); });
    on("[data-ji]", function (b) { jobForm(S.jobs[Number(b.getAttribute("data-ji"))]); });
    if ($("#dhgo")) $("#dhgo").onclick = function () {
      busy($("#dhgo"), api("admin_site_day_hours", { dayHours: { am: $("#dha").value, pm: $("#dhp").value, sun: $("#dhs").value, days: $("#dhd").value } }))
        .then(function (r) { S.dayHours = r.dayHours; toast("保存しました"); }, fail);
    };
    if ($("#mgo")) $("#mgo").onclick = function () {
      var feat = $("input[name=mfeat]:checked");
      var list = S.menus.map(function (m, i) {
        return { id: m.id, name: $('[data-mn="' + i + '"]').value.trim(), priceYen: Number($('[data-mp="' + i + '"]').value),
          description: $('[data-md="' + i + '"]').value.trim(), featured: !!feat && Number(feat.value) === i };
      });
      for (var i = 0; i < list.length; i++) {
        if (!list[i].name) { toast("名前を入れてください。"); return; }
        if (!(list[i].priceYen >= 0) || $('[data-mp="' + i + '"]').value === "") { toast("料金を入れてください。"); return; }
      }
      busy($("#mgo"), api("admin_site_menus", { menus: list })).then(function (r) { S.menus = r.menus; renderSite(); toast("保存しました"); }, fail);
    };
    $$("[data-pslot]").forEach(function (inp) { inp.onchange = function () { if (inp.files && inp.files[0]) uploadPhoto(inp.getAttribute("data-pslot"), inp.files[0], inp); }; });
    on("[data-preset]", function (b) {
      busy(b, api("admin_site_photo_reset", { slot: b.getAttribute("data-preset") })).then(function (r) { S.photos = r.photos; renderSite(); toast("はじめの写真に戻しました"); }, fail);
    });
  }
  // 写真は、端末の中で小さくしてから送る（長い辺を1800まで・JPEG）
  function uploadPhoto(slot, file, inp) {
    var lb = inp.closest(".pick"); if (lb) lb.classList.add("busy");
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      var max = 1800, w = img.naturalWidth, h = img.naturalHeight, r = Math.min(1, max / Math.max(w, h));
      var cv = document.createElement("canvas"); cv.width = Math.round(w * r); cv.height = Math.round(h * r);
      cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      var data = cv.toDataURL("image/jpeg", 0.85);
      api("admin_site_photo", { slot: slot, type: "image/jpeg", data: data }).then(function (r) {
        A.site.photos = r.photos; renderSite(); toast("写真を入れ替えました");
      }, function (e) { if (lb) lb.classList.remove("busy"); fail(e); });
    };
    img.onerror = function () { URL.revokeObjectURL(url); if (lb) lb.classList.remove("busy"); toast("この写真は読み込めませんでした。JPEG か PNG の写真を選んでください。"); };
    img.src = url;
  }
  function newsForm(n) {
    var x = n || { date: A.site.today, business: "all", title: "", body: "", until: "", published: true };
    openSheet("<h3>" + (n ? "お知らせを直す" : "お知らせを書く") + "</h3>" +
      '<label class="f"><span>日付（この日から出ます）</span><input type="date" id="nd" value="' + esc(x.date) + '"></label>' +
      '<label class="f"><span>出す場所</span><select id="nb">' + opts(NEWS_BIZ, x.business) + "</select></label>" +
      '<label class="f"><span>題名（必須）</span><input id="nt" maxlength="60" value="' + esc(x.title) + '" placeholder="例：年末年始のお休みについて"></label>' +
      '<label class="f"><span>くわしく（なくても大丈夫です）</span><textarea id="nx" maxlength="600">' + esc(x.body) + "</textarea></label>" +
      '<label class="f"><span>この日まで出す（なくても大丈夫です）</span><input type="date" id="nu" value="' + esc(x.until) + '"></label>' +
      '<label class="check"><input type="checkbox" id="np"' + (x.published ? " checked" : "") + ">ホームページに出す（外すと下書き）</label>" +
      '<button class="btn mint wide" id="ngo">保存する</button>' +
      (n ? '<div class="danger-zone" style="text-align:center"><button class="link red" id="ndel">このお知らせを消す</button></div>' : "") +
      '<button class="btn gray wide" id="nno">やめる</button>');
    $("#nno").onclick = closeSheet;
    $("#ngo").onclick = function () {
      if (!$("#nd").value) { toast("日付を入れてください。"); return; }
      if (!$("#nt").value.trim()) { toast("題名を入れてください。"); return; }
      busy($("#ngo"), api("admin_site_news_save", { id: n ? n.id : "", date: $("#nd").value, business: $("#nb").value, title: $("#nt").value,
        body: $("#nx").value, until: $("#nu").value, published: $("#np").checked })).then(function () { closeSheet(); toast("保存しました"); showSite(); }, fail);
    };
    if ($("#ndel")) $("#ndel").onclick = function () {
      confirmSheet("このお知らせを消しますか？", "「" + n.title + "」を消します。元に戻せません。", "消す", function () {
        return api("admin_site_news_del", { id: n.id }).then(function () { closeSheet(); toast("消しました"); showSite(); });
      });
    };
  }
  // lifeplus-site-voices-v1: はたらく人の声（写真は端末の中で小さくしてから送る）
  function shrinkPhoto(file, max) {
    return new Promise(function (ok, ng) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight, r = Math.min(1, max / Math.max(w, h));
        var cv = document.createElement("canvas"); cv.width = Math.round(w * r); cv.height = Math.round(h * r);
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url); ok(cv.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = function () { URL.revokeObjectURL(url); ng(); };
      img.src = url;
    });
  }
  function voiceForm(v) {
    var x = v || { business: "day", name: "", role: "", headline: "", body: "", videoId: "", photo: "", published: true, sort: 0 };
    var file = null;
    openSheet("<h3>" + (v ? "声を直す" : "声を足す") + "</h3>" +
      '<label class="f"><span>どの事業の人か</span><select id="vb">' + opts(JOB_BIZ, x.business) + "</select></label>" +
      '<div class="two"><label class="f"><span>呼び名（必須）</span><input id="vn" maxlength="20" value="' + esc(x.name) + '" placeholder="例：Aさん・山田さん"></label>' +
      '<label class="f"><span>職種・年数</span><input id="vr" maxlength="40" value="' + esc(x.role) + '" placeholder="例：介護職員・3年目"></label></div>' +
      '<label class="f"><span>ひとこと（大きく出ます）</span><input id="vh" maxlength="80" value="' + esc(x.headline) + '" placeholder="例：利用者さんの「ありがとう」が毎日の力です"></label>' +
      '<label class="f"><span>お話（なくても大丈夫です）</span><textarea id="vx" maxlength="1200" placeholder="例：入ったきっかけ・仕事のやりがい・職場の雰囲気など">' + esc(x.body) + "</textarea></label>" +
      '<label class="f"><span>動画（YouTube の URL。限定公開でもOK・なくても大丈夫です）</span><input id="vv" inputmode="url" maxlength="300" value="' + (x.videoId ? "https://youtu.be/" + esc(x.videoId) : "") + '" placeholder="例：https://youtu.be/xxxxxxxxxxx"></label>' +
      '<div class="f"><span>写真（なくても大丈夫です。動画があるときは小さな丸い写真になります）</span><div class="voice-pick">' +
        '<img id="vpimg" alt=""' + (x.photo ? ' src="' + esc(x.photo) + '"' : " hidden") + ">" +
        '<label class="btn small line pick">写真を選ぶ<input type="file" accept="image/*" id="vpf" hidden></label>' +
        (x.photo ? '<button class="link red" id="vpdel" type="button">写真を外す</button>' : "") + "</div></div>" +
      '<label class="f"><span>並び順（小さい数ほど上）</span><input id="vs" type="number" min="0" max="999" value="' + esc(x.sort) + '"></label>' +
      '<label class="check"><input type="checkbox" id="vp"' + (x.published ? " checked" : "") + ">採用情報のページに出す（外すと下書き）</label>" +
      '<button class="btn mint wide" id="vgo">保存する</button>' +
      (v ? '<div class="danger-zone" style="text-align:center"><button class="link red" id="vdel">この声を消す</button></div>' : "") +
      '<button class="btn gray wide" id="vno">やめる</button>');
    $("#vno").onclick = closeSheet;
    $("#vpf").onchange = function () {
      var f = this.files && this.files[0]; if (!f) return;
      shrinkPhoto(f, 1400).then(function (data) { file = data; var im = $("#vpimg"); im.src = data; im.hidden = false; },
        function () { toast("この写真は読み込めませんでした。JPEG か PNG の写真を選んでください。"); });
    };
    if ($("#vpdel")) $("#vpdel").onclick = function () {
      busy($("#vpdel"), api("admin_site_voice_photo_del", { id: v.id })).then(function () { closeSheet(); toast("写真を外しました"); showSite(); }, fail);
    };
    $("#vgo").onclick = function () {
      if (!$("#vn").value.trim()) { toast("呼び名を入れてください。"); return; }
      var p = api("admin_site_voice_save", { id: v ? v.id : "", business: $("#vb").value, name: $("#vn").value, role: $("#vr").value, headline: $("#vh").value,
        body: $("#vx").value, video: $("#vv").value.trim(), sort: Number($("#vs").value) || 0, published: $("#vp").checked })
        .then(function (r) { return file ? api("admin_site_voice_photo", { id: r.id, type: "image/jpeg", data: file }) : r; });
      busy($("#vgo"), p).then(function () { closeSheet(); toast("保存しました"); showSite(); }, fail);
    };
    if ($("#vdel")) $("#vdel").onclick = function () {
      confirmSheet("この声を消しますか？", "「" + v.name + "」の声を消します。元に戻せません。ページに出さないだけなら「出す」を外してください。", "消す", function () {
        return api("admin_site_voice_del", { id: v.id }).then(function () { closeSheet(); toast("消しました"); showSite(); });
      });
    };
  }
  function jobForm(j) {
    var x = j || { business: "day", title: "", employment: "", summary: "", duties: "", requirements: "", salary: "", hours: "", holidays: "", benefits: "", open: true, sort: 0 };
    var ta = function (id, lb, v, ph) { return '<label class="f"><span>' + lb + '</span><textarea id="' + id + '" maxlength="1000" style="min-height:80px" placeholder="' + esc(ph || "") + '">' + esc(v) + "</textarea></label>"; };
    openSheet("<h3>" + (j ? "求人を直す" : "求人を作る") + "</h3>" +
      '<label class="f"><span>どの事業の募集か</span><select id="jb">' + opts(JOB_BIZ, x.business) + "</select></label>" +
      '<label class="f"><span>職種（必須）</span><input id="jt" maxlength="40" value="' + esc(x.title) + '" placeholder="例：介護職員・柔道整復師・受付"></label>' +
      '<label class="f"><span>雇用の形（必須）</span><input id="je" maxlength="30" list="jel" value="' + esc(x.employment) + '" placeholder="例：パート"><datalist id="jel"><option>正社員</option><option>パート</option><option>アルバイト</option><option>契約社員</option></datalist></label>' +
      '<label class="f"><span>ひとこと</span><input id="js" maxlength="200" value="' + esc(x.summary) + '" placeholder="例：週2日・午前だけでもOK"></label>' +
      ta("jd", "仕事の内容", x.duties, "例：送迎・機能訓練の補助・記録（TASUKARUを使います）") +
      ta("jr", "応募の条件（資格・経験）", x.requirements, "例：介護職員初任者研修以上。未経験の方も歓迎") +
      ta("jy", "給与", x.salary, "例：時給1,100円〜（経験・資格により決めます）") +
      ta("jh", "勤務時間", x.hours, "例：8:30〜17:30の間で相談") +
      ta("jo", "休日", x.holidays, "例：土曜・年末年始") +
      ta("jf", "待遇・手当", x.benefits, "例：交通費支給・車通勤OK") +
      '<label class="f"><span>並び順（小さい数ほど上）</span><input id="jn" type="number" min="0" max="999" value="' + esc(x.sort) + '"></label>' +
      '<label class="check"><input type="checkbox" id="jp"' + (x.open ? " checked" : "") + ">募集中（ホームページの採用情報に出す）</label>" +
      '<button class="btn mint wide" id="jgo">保存する</button>' +
      (j ? '<div class="danger-zone" style="text-align:center"><button class="link red" id="jdel">この求人を消す</button></div>' : "") +
      '<button class="btn gray wide" id="jno">やめる</button>');
    $("#jno").onclick = closeSheet;
    $("#jgo").onclick = function () {
      if (!$("#jt").value.trim() || !$("#je").value.trim()) { toast("職種と雇用の形を入れてください。"); return; }
      busy($("#jgo"), api("admin_site_job_save", { id: j ? j.id : "", business: $("#jb").value, title: $("#jt").value, employment: $("#je").value,
        summary: $("#js").value, duties: $("#jd").value, requirements: $("#jr").value, salary: $("#jy").value, hours: $("#jh").value,
        holidays: $("#jo").value, benefits: $("#jf").value, sort: Number($("#jn").value) || 0, open: $("#jp").checked }))
        .then(function () { closeSheet(); toast("保存しました"); showSite(); }, fail);
    };
    if ($("#jdel")) $("#jdel").onclick = function () {
      confirmSheet("この求人を消しますか？", "「" + j.title + "」を消します。元に戻せません。募集をやめるだけなら「募集中」を外してください。", "消す", function () {
        return api("admin_site_job_del", { id: j.id }).then(function () { closeSheet(); toast("消しました"); showSite(); });
      });
    };
  }

  // ---------- 文字の大きさ（この端末に覚えておく） ----------
  function zoom() { var z = 1; try { z = Number(localStorage.getItem("lp_admin_zoom")) || 1; } catch (_) { /* 何もしない */ } return [1, 1.2, 1.4].indexOf(z) < 0 ? 1 : z; }
  function applyZoom(z) { document.documentElement.style.setProperty("--text-zoom", String(z)); }
  function setZoom(z) {
    try { localStorage.setItem("lp_admin_zoom", String(z)); } catch (_) { /* 何もしない */ }
    applyZoom(z);
    $$("[data-size]").forEach(function (b) { b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-size")) === z)); });
  }
  applyZoom(zoom());

  // 画面に戻ってきたら最新にする
  document.addEventListener("visibilitychange", function () { if (!document.hidden && A.init && $sheet.hidden) refresh(); });

  /* ===== lifeplus-cust-edit-v1: iPadのキーボード =====
     ・下から出る画面をキーボードの上にのせる（visualViewport でキーボードの高さを知る）
     ・欄を押している間は「キーボードを閉じる」を出す
     ・1行の欄で［改行］→ 次の欄へ（最後ならキーボードを閉じる） */
  (function () {
    var vv = window.visualViewport;
    var kb = document.createElement("button");
    kb.type = "button"; kb.className = "kbd-close"; kb.hidden = true; kb.textContent = "キーボードを閉じる";
    document.body.appendChild(kb);
    kb.addEventListener("mousedown", function (e) { e.preventDefault(); });
    kb.addEventListener("touchstart", function (e) { e.preventDefault(); kb.click(); }, { passive: false });
    kb.onclick = function () { var a = document.activeElement; if (a && a.blur) a.blur(); kb.hidden = true; fit(); };
    function isField(el) {
      if (!el) return false;
      if (el.tagName === "TEXTAREA") return true;
      if (el.tagName !== "INPUT") return false;
      return !/^(checkbox|radio|button|submit|range|color|file|date|month|time)$/i.test(el.type || "");
    }
    function zoomNow() { var z = Number(getComputedStyle(document.documentElement).getPropertyValue("--text-zoom")) || 1; return z; }
    function fit() {
      var sh = document.querySelector("#sheet .sheet");
      var gap = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
      var on = isField(document.activeElement);
      if (sh) {
        var z = zoomNow();
        if (gap > 60) { sh.style.bottom = (gap / z) + "px"; sh.style.maxHeight = ((vv.height - 12) / z) + "px"; }
        else { sh.style.bottom = ""; sh.style.maxHeight = ""; }
      }
      kb.hidden = !on;
      kb.style.bottom = (gap > 60 ? gap + 10 : 18) + "px";
    }
    if (vv) { vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit); }
    document.addEventListener("focusin", function (e) {
      if (!isField(e.target)) { fit(); return; }
      fit();
      setTimeout(function () { fit(); try { e.target.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (_) { e.target.scrollIntoView(); } }, 320);
    });
    document.addEventListener("focusout", function () { setTimeout(fit, 120); });
    document.addEventListener("keydown", function (e) {
      var el = e.target;
      if (e.key !== "Enter" || e.isComposing || !el || el.tagName !== "INPUT" || !isField(el)) return;
      var box = el.closest("#sheet") || el.closest("main"); if (!box) return;
      var list = Array.prototype.filter.call(box.querySelectorAll("input, textarea, select"), function (x) {
        return !x.disabled && x.offsetParent !== null && (isField(x) || x.tagName === "SELECT");
      });
      var i = list.indexOf(el);
      e.preventDefault();
      if (i >= 0 && i < list.length - 1) list[i + 1].focus(); else el.blur();
    });
  })();

  // ---------- 起動 ----------
  function start() {
    return (A.dev ? Promise.resolve() : joinIfInvited()).then(function () { return api("admin_init"); }).then(function (d) {
      A.init = d; A.date = d.today; A.tab = "day";
      var q = /[?&]date=(\d{4}-\d{2}-\d{2})/.exec(location.search);
      if (q) A.date = q[1];
      return loadDay(A.date);
    }, function (e) {
      var code = e.join ? e.code : fail(e);
      if (code !== "no_token" && code !== "token_invalid" && code !== "device_invalid")
        $app.innerHTML = '<div class="boot"><p>' + esc(ERR[code] || ERR.server_error) + '</p><button class="btn" style="max-width:260px" onclick="location.reload()">もう一度読み込む</button></div>';
    });
  }
  function boot() {
    // admin-device-v1: 登録済みのお店の端末は、LINE を通さずに開く
    A.dev = readDev();
    if (A.dev) { start(); return; }
    if (/[?&]pair\b/.test(location.search)) { showPair(""); return; }
    if (!window.liff || !CFG.LIFF_ID) { showPair(""); return; }
    liff.init({ liffId: CFG.LIFF_ID }).then(function () {
      // LINE にログインしていないブラウザ（お店の端末など）では、まず番号の画面を出す
      if (!liff.isLoggedIn()) {
        if (/[?&]join=/.test(location.search)) { liff.login({ redirectUri: location.href }); return; }   // 招待リンクは LINE で
        showPair(""); return;
      }
      return start();
    }, function () { showPair(""); });
  }
  // lifeplus-admin-cal-swipe-v1: 月のカレンダー（予約の月・休み）を左右にスワイプしても月を変えられる（‹ › を押したのと同じ）
  //   ★横に大きく動かしたときだけ。縦のスクロールや、日にちを押すのはこれまでどおり
  //   ★押せない月（‹ › がうすい）へは動かない
  (function () {
    var x0 = 0, y0 = 0, t0 = 0, grid = null;
    document.addEventListener("touchstart", function (e) {
      grid = null;
      if (e.touches.length !== 1) return;
      var g = e.target && e.target.closest ? e.target.closest(".cal-grid") : null;
      if (!g) return;
      grid = g; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now();
    }, { passive: true });
    document.addEventListener("touchend", function (e) {
      if (!grid) return;
      var g = grid; grid = null;
      var t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
      if (Date.now() - t0 > 800 || Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      var box = g.parentElement, nav = box ? box.querySelectorAll(".cal-head .cal-nav") : [];
      if (nav.length < 2) return;
      var btn = dx < 0 ? nav[nav.length - 1] : nav[0];
      if (!btn || btn.disabled) return;
      var cls = dx < 0 ? "sl-in-r" : "sl-in-l";
      btn.click();
      // 新しい月のカレンダーが出たら、その向きから入ってくるように見せる（読み込みを待つ月もある）
      var tries = 0;
      (function look() {
        var ng = document.querySelector(".cal-grid");
        if (ng && ng !== g && document.body.contains(ng)) { ng.classList.add(cls); return; }
        if (++tries < 60) setTimeout(look, 50);
      })();
    }, { passive: true });
  })();

  // lifeplus-admin-day-swipe-v1: 予約表（その日）を左右にスワイプしても日を変えられる（‹ › を押したのと同じ。左へ＝次の日）
  //   ★横に大きく動かしたときだけ。縦のスクロールや、予約・空き枠を押すのはこれまでどおり
  //   ★下から出る画面（予約の中身など）・入力欄・月のカレンダーの上では動かない
  (function () {
    var x0 = 0, y0 = 0, t0 = 0, on = false;
    document.addEventListener("touchstart", function (e) {
      on = false;
      if (A.tab !== "day" || e.touches.length !== 1 || !e.target || !e.target.closest) return;
      var tg = e.target;
      if (!tg.closest("main") && !tg.closest("header .day")) return;
      if (tg.closest(".cal-grid, .sheet, input, select, textarea")) return;
      if (!$sheet.hidden || tg.closest(".sheet")) return;   // 下から出る画面が開いているとき
      on = true; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now();
    }, { passive: true });
    document.addEventListener("touchend", function (e) {
      if (!on) return;
      on = false;
      var t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
      if (Date.now() - t0 > 800 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      var btn = document.getElementById(dx < 0 ? "dn" : "dp");
      if (!btn) return;
      var cls = dx < 0 ? "sl-in-r" : "sl-in-l", old = document.querySelector("main");
      btn.click();
      // 次の日の表が出たら、その向きから入ってくるように見せる
      var tries = 0;
      (function look() {
        var m = document.querySelector("main");
        if (m && m !== old) { m.classList.add(cls); return; }
        if (++tries < 60) setTimeout(look, 50);
      })();
    }, { passive: true });
  })();

  boot();
})();
