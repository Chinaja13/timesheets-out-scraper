import test from "node:test";
import assert from "node:assert/strict";
import { notificationPlan, stillOpen } from "../src/lib/notificationSchedule.js";

const at = iso => new Date(iso);
const iso = p => new Date(p.postAt * 1000).toISOString();

test("winter morning and summer DST use 7 AM Denver", () => {
  assert.equal(iso(notificationPlan("daily", at("2026-12-17T12:00:00Z"))), "2026-12-17T14:00:00.000Z");
  assert.equal(iso(notificationPlan("daily", at("2026-07-06T11:00:00Z"))), "2026-07-06T13:00:00.000Z");
});
test("evening prepares next weekday, Friday and Saturday do not", () => {
  const p = notificationPlan("daily", at("2026-12-21T02:00:00Z"));
  assert.equal(p.dateYmd, "2026-12-21");
  assert.equal(iso(p), "2026-12-21T14:00:00.000Z");
  assert.equal(notificationPlan("daily", at("2026-12-19T02:00:00Z")), null);
  assert.equal(notificationPlan("daily", at("2026-12-19T16:00:00Z")), null);
});
test("late daily runs and deadline crossing cannot post", () => {
  const p = notificationPlan("daily", at("2026-12-16T13:00:00Z"));
  assert.equal(stillOpen(p, at("2026-12-16T13:56:59Z")), true);
  assert.equal(stillOpen(p, at("2026-12-16T13:57:00Z")), false);
  assert.equal(notificationPlan("daily", at("2026-12-16T21:40:00Z")), null);
});
test("weekly target is Sunday 10 AM and next Monday date", () => {
  const p = notificationPlan("weekly", at("2026-12-20T13:00:00Z"));
  assert.equal(p.dateYmd, "2026-12-21");
  assert.equal(iso(p), "2026-12-20T17:00:00.000Z");
  assert.equal(iso(notificationPlan("weekly", at("2026-07-05T13:00:00Z"))), "2026-07-05T16:00:00.000Z");
  assert.equal(notificationPlan("weekly", at("2026-12-21T08:33:00Z")), null);
});
test("prior plan expires even if a new day's preparation window opens", () => {
  const p = notificationPlan("daily", at("2026-12-16T13:00:00Z"));
  assert.equal(stillOpen(p, at("2026-12-17T02:00:00Z")), false);
});
