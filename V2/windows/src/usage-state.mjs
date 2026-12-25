export const WEEK_SECONDS = 7 * 24 * 60 * 60;

function asFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function findWeeklyWindow(rateLimit) {
  return [rateLimit?.primary_window, rateLimit?.secondary_window]
    .filter(Boolean)
    .find((window) => {
      const seconds = asFiniteNumber(window.limit_window_seconds);
      return seconds !== null && Math.abs(seconds - WEEK_SECONDS) <= 60;
    }) ?? null;
}

export function parseUsagePayload(payload) {
  const weekly = findWeeklyWindow(payload?.rate_limit);
  const used = asFiniteNumber(weekly?.used_percent);
  const resetAtSeconds = asFiniteNumber(weekly?.reset_at);
  if (used === null || resetAtSeconds === null) return null;

  const five = [payload.rate_limit.primary_window, payload.rate_limit.secondary_window]
    .find(window => window?.limit_window_seconds === 18000 && Number.isFinite(window.used_percent));
  const rawCount = payload?.rate_limit_reset_credits?.available_count;
  const resetCount = Number.isInteger(rawCount) && rawCount >= 0 ? rawCount : null;

  return {
    ...(five ? { five: { remaining: Math.max(0, Math.min(100, Math.round(100 - five.used_percent))),
      reset: five.reset_at * 1000, minutes: 300 } } : {}),
    accountKey: typeof payload?.account_id === "string" ? payload.account_id : null,
    remainingPercent: Math.min(Math.max(Math.round(100 - used), 0), 100),
    resetAtMs: resetAtSeconds * 1000,
    resetCount,
  };
}

export function parseResetCreditsPayload(payload, nowMs) {
  const expiresAtMs = payload?.credits
    ?.filter((credit) => credit?.status === "available")
    .map((credit) => Date.parse(credit.expires_at))
    .filter((expiresAt) => Number.isFinite(expiresAt) && expiresAt > nowMs) ?? [];
  return expiresAtMs.length ? Math.min(...expiresAtMs) : null;
}

export function mergeObservedUsage(current, event) {
  if (event?.type === "clear") return null;
  if (event?.type === "usage") {
    const accountChanged = current?.accountKey !== null
      && event.value?.accountKey !== null
      && current?.accountKey !== event.value?.accountKey;
    return { ...event.value, expiresAtMs: accountChanged ? null : (current?.expiresAtMs ?? null) };
  }
  if (event?.type === "expiry") {
    return current ? { ...current, expiresAtMs: event.value } : null;
  }
  return current;
}


export function buildDisplayText(snapshot, options = {}) {
  const formatter = new Intl.DateTimeFormat("zh-CN", {
    timeZone: options.timeZone || "Asia/Shanghai", month: "numeric", day: "numeric",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  });
  const parts = Object.fromEntries(formatter.formatToParts(snapshot.resetAtMs).map(part => [part.type, part.value]));
  const reset = parts.month + "月" + parts.day + "日 " + parts.hour + ":" + parts.minute;
  const short = (snapshot.five ? "5h " + snapshot.five.remaining + "%　" : "") + "周 " + snapshot.remainingPercent + "%";
  return {
    fullText: short + "（" + reset + "重置）",
    compactText: short,
    limits: [snapshot.five, { minutes: 10080, remaining: snapshot.remainingPercent, reset: snapshot.resetAtMs }].filter(Boolean)
  };
}
