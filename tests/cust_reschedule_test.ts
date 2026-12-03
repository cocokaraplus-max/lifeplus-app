// お客さまが予約の日時を変える を本物の Postgres（テスト用）で確かめる  marker: lifeplus-cust-reschedule-v1
//   ★テスト用DBは now() を 2026-10-16（金）12:00 にそろえてある
import postgres from "npm:postgres@3.4.5";
import { deepStrictEqual as eq } from "node:assert/strict";
import { ApiError, handle } from "../supabase/functions/booking/index.ts";

const sql = postgres(Deno.env.get("TEST_DB_URL")!, { prepare: false, max: 2, onnotice: () => {} });
const verifyIdToken = (t: string) => Promise.resolve(t.startsWith("tok-") ? { sub: "U" + t.slice(4), name: "LINE" + t.slice(4) } : null);
const NOW = new Date("2026-10-16T12:00:00+09:00");
const sent: string[] = [];
const notify = (_to: string[], text: string) => { sent.push(text); return Promise.resolve(); };
const call = (tok: string, body: Record<string, unknown>) => handle({ ...body, idToken: "tok-" + tok }, { sql, verifyIdToken, now: () => NOW, notify });
const code = async (p: Promise<unknown>) => { try { await p; return "ok"; } catch (e) { return e instanceof ApiError ? e.code : String(e); } };
const at = (d: string, hm: string) => new Date(`${d}T${hm}:00+09:00`).toISOString();
// deno-lint-ignore no-explicit-any
type Any = any;

Deno.test({ name: "お客さまが予約の日時を変える", sanitizeOps: false, sanitizeResources: false, fn: async (t) => {
  await sql`delete from bookings`; await sql`delete from customers`; await sql`delete from staff_members`;
  await sql`update app_settings set value = 'Uhiro' where key = 'admin_line_user_ids'`;
  await sql`insert into staff_members (label, line_user_id, perms) values ('知らせ', 'Unote', '{notify}')`;
  const savedSet = await sql`select key, value from app_settings`;
  try {
    for (const [u, n] of [["pat", "患者 一"], ["sue", "患者 二"]]) {
      await call(u, { action: "init" });
      await call(u, { action: "profile", name: n, nameKana: "かんじゃ", phone: u === "pat" ? "09011112222" : "09033334444" });
    }
    await sql`update customers set is_returning = true`;   // 確定の予約で試す
    const m60 = (await sql`select id from menus where business_id = 'bodycare' and duration_min = 60 and is_active order by sort_order limit 1`)[0].id as string;
    const book = async (u: string, iso: string) => ((await call(u, { action: "book", menuId: m60, startsAt: iso })).booking as Any).id as string;
    const slots = async (u: string, d: string, changeId?: string) =>
      ((await call(u, { action: "slots", menuId: m60, date: d, ...(changeId ? { changeId } : {}) })).slots as Any[]).map((x) => x.time);
    const A = await book("pat", at("2026-10-19", "17:00"));   // 月 17:00〜18:00（あと15分空け）

    await t.step("ふつうの空き枠では、自分の予約が 17:00〜18:15 をふさいでいる", async () => {
      const s = await slots("pat", "2026-10-19");
      eq(s.includes("17:00") || s.includes("17:30") || s.includes("18:00"), false);
    });

    await t.step("変えるときは、自分の予約を無いものとして空き枠を出す（30分ずらすのも選べる）", async () => {
      const s = await slots("pat", "2026-10-19", A);
      eq(["17:00", "17:30", "18:00"].every((x) => s.includes(x)), true);
      eq((await sql`select status from bookings where id = ${A}`)[0].status, "confirmed");   // 調べただけ。何も変わっていない
      const mo = await call("pat", { action: "month", menuId: m60, month: "2026-10", changeId: A });
      eq(((mo.days as Any[]).find((d) => d.date === "2026-10-19")).state === "open" || ((mo.days as Any[]).find((d) => d.date === "2026-10-19")).state === "few", true);
    });

    await t.step("30分あとへ変える（確定のまま・HIROさんに知らせる）", async () => {
      sent.length = 0;
      const r = await call("pat", { action: "reschedule", bookingId: A, startsAt: at("2026-10-19", "17:30") });
      eq([(r.booking as Any).time, (r.booking as Any).status], ["17:30", "confirmed"]);
      const b = (await sql`select starts_at, ends_at, block_until from bookings where id = ${A}`)[0];
      eq([(b.starts_at as Date).toISOString(), (b.ends_at as Date).toISOString(), (b.block_until as Date).toISOString()],
         [at("2026-10-19", "17:30"), at("2026-10-19", "18:30"), at("2026-10-19", "18:45")]);
      eq(sent.length, 1);
      eq(sent[0].includes("変更前 10/19（月）17:00〜") && sent[0].includes("変更後 10/19（月）17:30〜"), true);
    });

    await t.step("ほかの方の予約と重なる時間へは変えられない", async () => {
      await book("sue", at("2026-10-19", "19:00"));
      eq(await code(call("pat", { action: "reschedule", bookingId: A, startsAt: at("2026-10-19", "18:30") })), "slot_not_available");
      eq((await sql`select starts_at from bookings where id = ${A}`)[0].starts_at.toISOString(), at("2026-10-19", "17:30"));
      eq((await slots("pat", "2026-10-19", A)).includes("18:30"), false);
    });

    await t.step("変えた先は今から2時間より後だけ（予約の締め切りが120分のとき）", async () => {
      const HOURS = (await call("hiro", { action: "admin_settings" })).hours;
      await call("hiro", { action: "admin_settings_save", hours: HOURS, leadMinutes: 120, horizonDays: 60, noshowLimit: 2, cancelMinutes: 60 });
      await call("hiro", { action: "admin_extra_add", date: "2026-10-16", from: "12:00", to: "18:00" });   // 今日（金）だけ臨時で受付
      const s = await slots("pat", "2026-10-16", A);
      eq(s[0], "14:00");
      eq(await code(call("pat", { action: "reschedule", bookingId: A, startsAt: at("2026-10-16", "13:30") })), "slot_not_available");
      const r = await call("pat", { action: "reschedule", bookingId: A, startsAt: at("2026-10-16", "14:00") });
      eq((r.booking as Any).time, "14:00");
    });

    await t.step("取り消しの締め切りを過ぎた予約は、お客さまからは変えられない", async () => {
      // 今 12:00・取り消しの締め切り 60分。14:00 の予約はまだ変えられる → 13:00 開始の予約は変えられない
      const near = (await sql`insert into bookings (customer_id, menu_id, business_id, starts_at, ends_at, block_until, status, price_yen)
        select c.id, ${m60}::uuid, 'bodycare', ${at("2026-10-16", "12:45")}::timestamptz, ${at("2026-10-16", "13:45")}::timestamptz, ${at("2026-10-16", "13:45")}::timestamptz, 'confirmed', 0
        from customers c where line_user_id = 'Usue' returning id`)[0].id;
      eq(await code(call("sue", { action: "reschedule", bookingId: near, startsAt: at("2026-10-19", "17:00") })), "change_too_late");
    });

    await t.step("ほかの人の予約は、見ることも変えることもできない", async () => {
      eq(await code(call("sue", { action: "slots", menuId: m60, date: "2026-10-19", changeId: A })), "booking_not_found");
      eq(await code(call("sue", { action: "reschedule", bookingId: A, startsAt: at("2026-10-19", "17:00") })), "booking_not_found");
      eq((await sql`select status from bookings where id = ${A}`)[0].status, "confirmed");
    });

    await t.step("同じ日時を選んだら何も変えない", async () => {
      sent.length = 0;
      const r = await call("pat", { action: "reschedule", bookingId: A, startsAt: at("2026-10-16", "14:00") });
      eq([r.same, sent.length], [true, 0]);
    });

    await t.step("職員の管理画面からは、どの時間へも変えられる（2時間より前でも）", async () => {
      const r = await call("hiro", { action: "admin_reschedule", bookingId: A, menuId: m60, startsAt: at("2026-10-16", "13:45") });
      eq(r.ok, true);
      eq((await sql`select starts_at from bookings where id = ${A}`)[0].starts_at.toISOString(), at("2026-10-16", "13:45"));
    });

    await t.step("過ぎた予約・来院を付けた予約も、管理画面から日時を直せる（lifeplus-past-edit-v1）", async () => {
      const past = (await sql`insert into bookings (customer_id, menu_id, business_id, starts_at, ends_at, block_until, status, price_yen)
        select c.id, ${m60}::uuid, 'bodycare', ${at("2026-10-16", "10:00")}::timestamptz, ${at("2026-10-16", "11:00")}::timestamptz, ${at("2026-10-16", "11:15")}::timestamptz, 'done', 0
        from customers c where line_user_id = 'Usue' returning id`)[0].id;
      const r = await call("hiro", { action: "admin_reschedule", bookingId: past, menuId: m60, startsAt: at("2026-10-16", "10:30") });
      eq(r.ok, true);
      const b = (await sql`select starts_at, status from bookings where id = ${past}`)[0];
      eq([b.starts_at.toISOString(), b.status], [at("2026-10-16", "10:30"), "done"]);   // 記録（来院）はそのまま
    });

    await t.step("一覧に menuId が入る（同じメニューで日時を選び直すため）", async () => {
      const r = await call("pat", { action: "init" });
      eq(((r.bookings as Any[])[0]).menuId, m60);
    });
  } finally {
    await sql`delete from bookings`; await sql`delete from customers`; await sql`delete from staff_members`;
    await sql`delete from extra_hours`;
    await sql`delete from app_settings`;
    for (const r of savedSet) await sql`insert into app_settings (key, value) values (${r.key}, ${r.value})`;
    await sql.end();
  }
} });
