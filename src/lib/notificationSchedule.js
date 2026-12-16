// Schedule in Denver local time; never use the delayed cron's nominal date.
import { ymdInDenver, addDaysYmd, weekdayInDenver } from "./date.js";

export const TIME_ZONE = "America/Denver";
const MINUTE = 60_000;
const CUTOFF_MINUTES = 3;

function clock(date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(date);
  const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
  return Number(p.hour) * 60 + Number(p.minute);
}

function localHourEpoch(ymd, hour) {
  const [y, m, d] = ymd.split("-").map(Number);
  // At 7 and 10 AM Denver never has an ambiguous or nonexistent DST time.
  const guess = new Date(Date.UTC(y, m - 1, d, hour + 7));
  return Math.floor((guess.getTime() + (hour * 60 - clock(guess)) * MINUTE) / 1000);
}

export function notificationPlan(kind, now = new Date()) {
  const day = weekdayInDenver(now);
  const minutes = clock(now);
  const today = ymdInDenver(now);
  let dateYmd, postAt;
  if (kind === "daily") {
    if (day >= 1 && day <= 5 && minutes < 420 - CUTOFF_MINUTES) {
      dateYmd = today;
    } else if (day !== 5 && day !== 6 && minutes >= 18 * 60) {
      dateYmd = addDaysYmd(today, 1);
    } else {
      return null;
    }
    postAt = localHourEpoch(dateYmd, 7);
  } else if (kind === "weekly") {
    if (day !== 7 || minutes >= 600 - CUTOFF_MINUTES) return null;
    dateYmd = addDaysYmd(today, 1);
    postAt = localHourEpoch(today, 10);
  } else {
    throw new Error("Unknown notification kind: " + kind);
  }
  return { kind, dateYmd, postAt };
}

export function scheduledRun() {
  return process.env.GITHUB_EVENT_NAME === "schedule";
}

export function stillOpen(plan, now = new Date()) {
  const current = notificationPlan(plan.kind, now);
  return Boolean(current && current.dateYmd === plan.dateYmd &&
    current.postAt === plan.postAt && now.getTime() < plan.postAt * 1000 - CUTOFF_MINUTES * MINUTE);
}
