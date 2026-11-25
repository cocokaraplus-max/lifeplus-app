# 予約カレンダーを左右にスワイプして月を変える を本物のブラウザで確かめる（LINE だけ偽物）  marker: lifeplus-cal-swipe-v1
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
api("pat", "init")
api("pat", "profile", name="テスト 一郎", nameKana="てすと いちろう", phone="09011112222")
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
    c.add_init_script("localStorage.setItem('u', 'pat')")
    cp = c.new_page(); errors = []; cp.on("pageerror", lambda e: errors.append(str(e)))
    cp.goto(BASE + "/yoyaku/")
    cp.get_by_role("button", name="新しく予約する").click()
    cp.locator("[data-biz=mominoki]").click()
    cp.locator("[data-menu]").first.click()
    title = cp.locator(".cal-title")
    expect(title).to_have_text("2026年10月")
    cp.evaluate(SWIPE, [300, 90, 400, 410, ".cal-grid"])
    expect(title).to_have_text("2026年11月")
    check("左へスワイプで次の月", title.inner_text() == "2026年11月")
    check("入ってくる動き（右から）", cp.locator(".cal-grid.sl-in-r").count() == 1)
    cp.evaluate(SWIPE, [90, 300, 400, 410, ".cal-grid"])
    expect(title).to_have_text("2026年10月")
    check("右へスワイプで前の月", title.inner_text() == "2026年10月")
    cp.evaluate(SWIPE, [90, 300, 400, 410, ".cal-grid"])
    cp.wait_for_timeout(500)
    check("前の月が選べない月では動かない", title.inner_text() == "2026年10月")
    cp.evaluate(SWIPE, [300, 260, 400, 410, ".cal-grid"])
    cp.wait_for_timeout(500)
    check("少し動かしただけでは変わらない", title.inner_text() == "2026年10月")
    cp.evaluate(SWIPE, [300, 200, 200, 450, ".cal-grid"])
    cp.wait_for_timeout(500)
    check("縦に大きく動かしたとき（スクロール）は変わらない", title.inner_text() == "2026年10月")
    cp.evaluate(SWIPE, [300, 90, 400, 410, ".cal-head"])
    cp.wait_for_timeout(500)
    check("カレンダーの外（見出し）では変わらない", title.inner_text() == "2026年10月")
    cp.locator("#nm").click(); expect(title).to_have_text("2026年11月")
    check("‹ › もこれまでどおり", title.inner_text() == "2026年11月")
    cp.locator(".cal-grid [data-day]").first.click()
    cp.wait_for_function("document.querySelector('#slots') && document.querySelector('#slots').innerText.trim() !== ''", timeout=5000)
    check("日にちを押すのもこれまでどおり", cp.locator(".cal-d.on").count() == 1 and cp.locator("#slots").inner_text().strip() != "")
    check("画面のエラーなし", not errors); print(errors[:3])
    b.close()
ng = [r for r in results if r[0] == "NG"]
print(f"OK {len(results) - len(ng)} NG {len(ng)}")
sys.exit(1 if ng else 0)
