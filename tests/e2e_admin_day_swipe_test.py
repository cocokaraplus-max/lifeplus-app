# 管理画面の予約表（その日）をスワイプで日送り を本物のブラウザで確かめる（LINE だけ偽物）  marker: lifeplus-admin-day-swipe-v1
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
subprocess.run(DB + ["delete from bookings; delete from closures; delete from extra_hours; update app_settings set value='Uhiro' where key='admin_line_user_ids';"], check=True)
SWIPE = """([x0, x1, y0, y1, sel]) => {
  const el = document.querySelector(sel);
  const mk = (x, y) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
  el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [mk(x0, y0)], changedTouches: [mk(x0, y0)] }));
  el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [mk(x1, y1)] }));
}"""
with sync_playwright() as p:
    b = p.chromium.launch()
    c = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ja-JP", has_touch=True, is_mobile=True)
    c.route("https://static.line-scdn.net/**", lambda r: r.fulfill(body=FAKE_LIFF, content_type="text/javascript"))
    c.route("**/config.js*", lambda r: r.fulfill(body=CONFIG, content_type="text/javascript"))
    c.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(body="", content_type="text/css"))
    c.clock.set_fixed_time("2026-10-16T12:00:00+09:00")
    c.add_init_script("localStorage.setItem('u', 'hiro')")
    pg = c.new_page(); errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE + "/admin/")
    h1 = pg.locator("header .day h1")
    expect(h1).to_contain_text("10月16日")
    pg.evaluate(SWIPE, [320, 80, 500, 510, "main"])
    expect(h1).to_contain_text("10月17日")
    check("左へスワイプで次の日", "10月17日" in h1.inner_text())
    try:
        pg.wait_for_selector("main.sl-in-r", timeout=3000); ok = True
    except Exception:
        ok = False
    check("入ってくる動き（右から）", ok)
    pg.evaluate(SWIPE, [80, 320, 500, 510, "main"])
    expect(h1).to_contain_text("10月16日")
    check("右へスワイプで前の日", "10月16日" in h1.inner_text())
    pg.evaluate(SWIPE, [80, 320, 60, 70, "header .day"])
    expect(h1).to_contain_text("10月15日")
    check("日付の帯の上でもスワイプできる（過ぎた日へも）", "10月15日" in h1.inner_text())
    pg.locator("#dn").click(); expect(h1).to_contain_text("10月16日")
    pg.evaluate(SWIPE, [320, 280, 500, 510, "main"]); pg.wait_for_timeout(500)
    check("少し動かしただけでは変わらない", "10月16日" in h1.inner_text())
    pg.evaluate(SWIPE, [320, 200, 300, 600, "main"]); pg.wait_for_timeout(500)
    check("縦に大きく動かしたとき（スクロール）は変わらない", "10月16日" in h1.inner_text())
    # 月のカレンダー（下から出る画面）ではそちらの月送りだけ
    pg.locator("#dm").click()
    expect(pg.locator(".sheet .cal-grid")).to_be_visible()
    t0 = pg.locator(".sheet .cal-title, .sheet .cal-head").first.inner_text()
    pg.evaluate(SWIPE, [320, 80, 500, 510, ".sheet .cal-grid"]); pg.wait_for_timeout(700)
    check("月のカレンダーの上では日は変わらない（月が変わる）", "10月16日" in h1.inner_text() and pg.locator(".sheet .cal-head").first.inner_text() != t0)
    pg.keyboard.press("Escape")
    # 予約を手で入れる画面などが開いているときは動かない
    pg.locator("#fab").click(); pg.wait_for_timeout(300)
    pg.evaluate(SWIPE, [320, 80, 500, 510, ".sheet"]); pg.wait_for_timeout(500)
    check("下から出る画面が開いているときは変わらない", "10月16日" in h1.inner_text())
    pg.keyboard.press("Escape")
    pg.locator("#dn").click(); expect(h1).to_contain_text("10月17日")
    check("‹ › もこれまでどおり", "10月17日" in h1.inner_text())
    pg.screenshot(path=f"{SHOTS}/d01_day.png")
    check("画面のエラーなし", not errors); print(errors[:3])
    b.close()
ng = [r for r in results if r[0] == "NG"]
print(f"OK {len(results) - len(ng)} NG {len(ng)}")
sys.exit(1 if ng else 0)
