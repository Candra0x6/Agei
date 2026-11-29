const DAY_LABEL = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function niceCeiling(value: number): number {
  if (!(value > 0)) {
    return 1;
  }
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const normalized = value / magnitude;
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
}

export function axisTicks(max: number, integer: boolean): number[] {
  const middle = max / 2;
  if (integer && !Number.isInteger(middle)) {
    return [0, max];
  }
  return [0, middle, max];
}

export function roundedTopBarPath(
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): string {
  const r = Math.max(0, Math.min(radius, height, width / 2));
  const bottom = y + height;
  const right = x + width;
  return [
    `M${x},${bottom}`,
    `V${y + r}`,
    `Q${x},${y} ${x + r},${y}`,
    `H${right - r}`,
    `Q${right},${y} ${right},${y + r}`,
    `V${bottom}`,
    "Z",
  ].join(" ");
}

export function formatDay(date: string): string {
  const milliseconds = Date.parse(`${date}T00:00:00Z`);
  return Number.isNaN(milliseconds) ? date : DAY_LABEL.format(milliseconds);
}

export function atomicToQusdc(atomic: string): number {
  return Number(atomic) / 1_000_000;
}

export function formatTick(value: number, max: number): string {
  if (max >= 10) {
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
  }
  return value.toFixed(max < 1 ? 3 : max < 10 ? 2 : 1);
}

export function formatPercent(rate: number): string {
  return `${(rate * 100).toFixed(1)}`;
}
