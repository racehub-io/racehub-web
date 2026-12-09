const formatters = new Map<string, Intl.NumberFormat>();

function formatter(minimum: number, maximum: number): Intl.NumberFormat {
  const key = `${minimum}:${maximum}`;
  const known = formatters.get(key);
  if (known) return known;
  const created = new Intl.NumberFormat(undefined, { minimumFractionDigits: minimum, maximumFractionDigits: maximum });
  formatters.set(key, created);
  return created;
}

function unsignedZero(value: number, digits: number): number {
  return Number(value.toFixed(digits)) === 0 ? 0 : value;
}

export function formatFixed(value: number, digits: number): string {
  return formatter(digits, digits).format(unsignedZero(value, digits));
}

export function formatUpTo(value: number, digits: number): string {
  return formatter(0, digits).format(unsignedZero(value, digits));
}
