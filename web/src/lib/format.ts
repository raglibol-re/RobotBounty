// Stellar asset contracts use 7 decimals.
const UNIT = 10_000_000n;

export function toStroops(amount: string): bigint {
  const match = amount.trim().match(/^(\d+)(?:\.(\d{1,7}))?$/);
  if (!match) throw new Error("Enter an amount like 10 or 2.5 (at most 7 decimals).");
  return BigInt(match[1]) * UNIT + BigInt((match[2] ?? "").padEnd(7, "0"));
}

export function fromStroops(value: bigint): string {
  const sign = value < 0n ? "-" : "";
  const abs = value < 0n ? -value : value;
  const fraction = (abs % UNIT).toString().padStart(7, "0").replace(/0+$/, "");
  return `${sign}${abs / UNIT}${fraction ? "." + fraction : ""}`;
}

export const short = (value: string, size = 6) =>
  value.length > size * 2 + 1 ? `${value.slice(0, size)}…${value.slice(-size)}` : value;

export const formatDate = (unixSeconds: bigint | number) =>
  new Date(Number(unixSeconds) * 1000).toLocaleString();

export const toHex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");

export function fromHex(hex: string): Uint8Array {
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("Expected a 64-character hex SHA-256 hash.");
  return Uint8Array.from(hex.match(/../g)!.map((b) => parseInt(b, 16)));
}
