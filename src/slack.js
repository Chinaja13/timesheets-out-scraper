// src/slack.js
export async function postToSlack({ token, channel, text }) {
  if (!token) throw new Error("Missing SLACK_BOT_TOKEN.");
  if (!channel) throw new Error("Missing Slack channel id.");

  const res = await fetch("https://slack.com/api/chat.postMessage", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json; charset=utf-8",
    },
    body: JSON.stringify({ channel, text }),
  });

  const data = await res.json().catch(() => null);
  if (!data || data.ok !== true) {
    throw new Error(`Slack API error: ${data?.error || "unknown_error"}`);
  }
  return data;
}


// Slack owns the delivery clock. Reconcile only our own pending message for
// this channel, target time and exact heading; never touch unrelated messages.
import { stillOpen } from "./lib/notificationSchedule.js";

async function slackCall(token, method, args) {
  const list = method === "chat.scheduledMessages.list";
  const url = "https://slack.com/api/" + method + (list ? "?" + new URLSearchParams(args) : "");
  const res = await fetch(url, {
    method: list ? "GET" : "POST",
    headers: { Authorization: "Bearer " + token, ...(list ? {} : { "Content-Type": "application/json; charset=utf-8" }) },
    ...(list ? {} : { body: JSON.stringify(args) }),
    signal: AbortSignal.timeout(20000)
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) throw new Error("Slack " + method + ": " + (data?.error || res.status));
  return data;
}

export async function reconcileScheduledMessage({ token, channel, text, heading, plan }) {
  if (!stillOpen(plan)) {
    console.log("Scheduled delivery window closed; no Slack post.");
    return;
  }
  const matches = [];
  let cursor;
  do {
    const data = await slackCall(token, "chat.scheduledMessages.list", {
      channel, oldest: String(plan.postAt - 1), latest: String(plan.postAt + 1),
      limit: 100, ...(cursor ? { cursor } : {})
    });
    for (const msg of data.scheduled_messages || []) {
      if (msg.channel_id === channel && Number(msg.post_at) === plan.postAt &&
          String(msg.text || "").split("\n")[0] === heading) matches.push(msg);
    }
    cursor = data.response_metadata?.next_cursor;
  } while (cursor);

  if (!stillOpen(plan)) return;
  // Keep one identical pending message, and remove any obsolete copies.
  const keep = text ? matches.find(m => m.text === text) : undefined;
  for (const msg of matches) {
    if (msg === keep) continue;
    if (!stillOpen(plan)) return;
    await slackCall(token, "chat.deleteScheduledMessage", {
      channel, scheduled_message_id: msg.id
    });
  }
  if (!text || keep) {
    console.log(text ? "Delivery already scheduled; no duplicate." : "No one out; no delivery scheduled.");
    return;
  }
  if (!stillOpen(plan)) return;
  const data = await slackCall(token, "chat.scheduleMessage", {
    channel, text, post_at: plan.postAt
  });
  console.log("Slack delivery scheduled for " + new Date(plan.postAt * 1000).toISOString() +
    " (id " + data.scheduled_message_id + ")");
}
