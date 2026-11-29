export const formatDateTime = (isoString, timeZone = "Asia/Kolkata") => {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat("en-IN", {
    timeZone,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    // second: "2-digit",
    hour12: true,
  }).format(date);
};

export const formatNsToMsString = (timeNs, decimals = 3) => {
  if (timeNs === null || timeNs === undefined || timeNs === "") {
    return "0.000 ms";
  }

  try {
    const bigNs =
      typeof timeNs === "bigint" ? timeNs : BigInt(Math.trunc(Number(timeNs)));
    const scale = 10n ** BigInt(decimals);
    const msScaled = (bigNs * scale) / 1_000_000n;
    const sign = msScaled < 0n ? "-" : "";
    const absScaled = msScaled < 0n ? -msScaled : msScaled;

    const whole = absScaled / scale;
    const frac = (absScaled % scale).toString().padStart(decimals, "0");

    return `${sign}${whole}.${frac} ms`;
  } catch {
    const num = Number(timeNs);
    return Number.isFinite(num)
      ? `${(num / 1_000_000).toFixed(decimals)} ms`
      : "0.000 ms";
  }
};
// Example:
// formatDateTime("2026-11-26T15:58:01.706737+05:30")
// -> "26 Nov 2026, 03:58:01 pm"
