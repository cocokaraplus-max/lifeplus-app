# お客さまが予約の日時を変える を本物のブラウザで確かめる（LINE だけ偽物）  marker: lifeplus-cust-reschedule-v1
import json, sys, urllib.request, subprocess
from playwright.sync_api import sync_playwright, expect

BASE = "http://127.0.0.1:8765"
SHOTS = sys.argv[1] if len(sys.argv) > 1 else "."
DB = ["psql", "-h", "127.0.0.1", "-p", "5544", "-U", "postgres", "-q", "-c"]
FAKE_LIFF = """
window.liff = {
  init: () => Promise.resolve(), isLoggedIn: () => true, isInClient: () => false,
  getIDToken: () => 'tok-' + (localStorage.getItem('u') || 'hiro'),
  login: () => {}, logout: () => {}, closeWindow: () => {},
};
"""
CONFIG = "window.LP_CONFIG = { LIFF_ID: 'test', API_URL: '/api' };"

def api(user, action, **kw):
    req = urllib.request.Request(BASE + "/api", method="POST",
        data=json.dumps({"action": action, "idToken": "tok-" + user, **kw}).encode(), headers={"content-type": "application/json"})
    try:
        return json.load(urllib.request.urlopen(req))
    except urllib.error.HTTPError as e:
        return json.load(e)

results = []
def check(name, cond):
    results.append(("OK" if cond else "NG", name)); print(("OK " if cond else "NG ") + name)
subprocess.run(DB + ["delete from bookings; delete from closures; delete from extra_hours; delete from app_settings where key in ('cancel_minutes','cancel_notice'); update app_settings set value='Uhiro' where key='admin_line_user_ids'; update app_settings set value='120' where key='lead_minutes';"], check=True)
api("pat", "init")
api("pat", "profile", name="テスト 一郎", nameKana="てすと いちろう", phone="09011112222")
subprocess.run(DB + ["update customers set is_returning = true;"], check=True)
mid = [m for m in api("pat", "init")["menus"] if m["businessId"] == "bodycare" and m["durationMin"] == 60][0]["id"]
bk = api("pat", "book", menuId=mid, startsAt="2026-10-19T08:00:00.000Z")["booking"]   # 10/19（月）17:00
api("hiro", "admin_extra_add", date="2026-10-16", **{"from": "12:00", "to": "18:00"})   # 今日も臨時で受付

with sync_playwright() as p:
    b = p.chromium.launch()
    c = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ja-JP")
    c.route("https://static.line-scdn.net/**", lambda r: r.fulfill(body=FAKE_LIFF, content_type="text/javascript"))
    c.route("**/config.js*", lambda r: r.fulfill(body=CONFIG, content_type="text/javascript"))
    c.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(body="", content_type="text/css"))
    c.clock.set_fixed_time("2026-10-16T12:00:00+09:00")
    c.add_init_script("localStorage.setItem('u', 'pat')")
    cp = c.new_page(); errors = []; cp.on("pageerror", lambda e: errors.append(str(e)))
    cp.goto(BASE + "/yoyaku/")
    card = cp.locator(".bk").first
    expect(card).to_be_visible()
    check("ご予約に［日時を変更する］が出る（取り消しと並ぶ）", card.locator("[data-change]").count() == 1 and card.locator("[data-cancel]").count() == 1)
    cp.screenshot(path=f"{SHOTS}/r01_home.png", full_page=True)
    card.locator("[data-change]").click()
    expect(cp.get_by_role("heading", name="変更後の日をお選びください")).to_be_visible()
    check("いまのご予約と「今から2時間より後」の案内が出る", "10月19日（月）17:00〜" in cp.locator(".chg-now").inner_text() and "今から2時間より後" in cp.locator(".lead").inner_text())
    expect(cp.locator(".cal-title")).to_have_text("2026年10月")
    check("カレンダーは今のご予約の月から", True)
    cp.locator('[data-day="2026-10-19"]').click()
    expect(cp.locator("#slots .time").first).to_be_visible()
    cur = cp.locator("#slots .time.cur")
    check("今のご予約の時間は「いまの時間」で押せない", cur.count() == 1 and "17:00" in cur.inner_text() and cur.is_disabled())
    check("30分ずらした時間（17:30）も選べる", cp.locator('#slots [data-time="17:30"]').count() == 1)
    cp.screenshot(path=f"{SHOTS}/r02_slots.png", full_page=True)
    # 今日：2時間より後（14:00〜）だけ
    cp.locator('[data-day="2026-10-16"]').click()
    expect(cp.locator("#slots [data-time]").first).to_be_visible()
    check("今日は今から2時間より後（14:00〜）だけ", cp.locator("#slots [data-time]").first.get_attribute("data-time") == "14:00")
    cp.locator('[data-day="2026-10-19"]').click()
    expect(cp.locator('#slots [data-time="17:30"]')).to_be_visible()
    cp.locator('#slots [data-time="17:30"]').click()
    expect(cp.get_by_role("heading", name="この日時に変更しますか？")).to_be_visible()
    s = cp.locator(".summary").inner_text()
    check("確認：変更前と変更後が並ぶ", "17:00" in cp.locator("dd.was").inner_text() and "17:30" in cp.locator("dd.now").inner_text())
    cp.screenshot(path=f"{SHOTS}/r03_confirm.png", full_page=True)
    cp.get_by_role("button", name="この日時に変更する").click()
    expect(cp.get_by_role("heading", name="ご予約の日時を変更しました")).to_be_visible()
    check("変更しました（17:30〜）", "10月19日（月）17:30〜" in cp.locator(".card.center").inner_text())
    cp.screenshot(path=f"{SHOTS}/r04_done.png", full_page=True)
    cp.get_by_role("button", name="ご予約の状況へ").click()
    expect(cp.locator(".bk").first).to_be_visible()
    check("ご予約の状況も 17:30 になる", "17:30" in cp.locator(".bk").first.inner_text())
    # もどる で何もせずに戻れる
    cp.locator(".bk [data-change]").first.click()
    cp.get_by_role("button", name="← もどる").click()
    expect(cp.locator(".bk").first).to_be_visible()
    check("もどるで、ご予約の状況へ戻る（変わらない）", "17:30" in cp.locator(".bk").first.inner_text())
    # 新しい予約の流れは、これまでどおり（症状を選ぶ画面がある）
    cp.get_by_role("button", name="新しく予約する").click()
    cp.locator("[data-biz=mominoki]").click(); cp.locator("[data-menu]").first.click()
    cp.locator('[data-day="2026-10-19"]').click()
    expect(cp.locator("#slots [data-time]").first).to_be_visible()
    check("新しい予約には「いまの時間」の印は出ない", cp.locator("#slots .time.cur").count() == 0)
    cp.locator("#slots [data-time]").first.click()
    check("新しい予約は症状の画面へ（これまでどおり）", cp.get_by_role("heading", name="気になるところはどこですか？").is_visible())
    # 締め切りを過ぎた予約にはボタンが出ない
    subprocess.run(DB + ["""insert into bookings (customer_id, menu_id, business_id, starts_at, ends_at, block_until, status, price_yen)
      select c.id, m.id, m.business_id, '2026-10-16T12:30:00+09:00', '2026-10-16T13:30:00+09:00', '2026-10-16T13:45:00+09:00', 'confirmed', 0
      from customers c, menus m where c.line_user_id = 'Upat' and m.id = '%s'""" % mid], check=True)
    cp.goto(BASE + "/yoyaku/"); expect(cp.locator(".bk").first).to_be_visible()
    first = cp.locator(".bk").first
    check("締め切りを過ぎた予約には変更のボタンが無い", first.locator("[data-change]").count() == 0 and "変更" in first.inner_text())
    # lifeplus-past-edit-v1: 管理画面で、始まりを過ぎた予約にも［日時・内容を変える］が出る
    ap = c.new_page(); ap.on("pageerror", lambda e: errors.append(str(e)))
    ap.add_init_script("localStorage.setItem('u', 'hiro')")
    subprocess.run(DB + ["""insert into bookings (customer_id, menu_id, business_id, starts_at, ends_at, block_until, status, price_yen)
      select c.id, m.id, m.business_id, '2026-10-16T11:00:00+09:00', '2026-10-16T12:00:00+09:00', '2026-10-16T12:15:00+09:00', 'confirmed', 0
      from customers c, menus m where c.line_user_id = 'Upat' and m.id = '%s'""" % mid], check=True)
    ap.goto(BASE + "/admin/")
    bk11 = ap.locator("[data-bk]").filter(has_text="11:00").first
    expect(bk11).to_be_visible()
    bk11.click()
    expect(ap.get_by_text("来院されましたか？")).to_be_visible()
    check("管理画面：過ぎた予約にも［日時・内容を変える］", ap.locator('[data-do="edit"]').count() == 1)
    ap.locator('[data-do="edit"]').click()
    expect(ap.get_by_role("heading", name="予約の内容を変える")).to_be_visible()
    check("管理画面：変える画面が開く", True)
    ap.screenshot(path=f"{SHOTS}/r05_admin_past.png")
    check("画面のエラーなし", not errors); print(errors[:3])
    b.close()
ng = [r for r in results if r[0] == "NG"]
print(f"OK {len(results) - len(ng)} NG {len(ng)}")
sys.exit(1 if ng else 0)
