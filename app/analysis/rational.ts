export type Ratio = { numerator: string; denominator: string };
export function ratio(n: bigint, d = 1n): Ratio {
  if (d <= 0n) throw new RangeError('Invalid denominator');
  let a = n < 0n ? -n : n, b = d;
  while (b) [a, b] = [b, a % b];
  return { numerator: String(n / a), denominator: String(d / a) };
}
export function compare(a: Ratio, b: Ratio) {
  const difference = BigInt(a.numerator) * BigInt(b.denominator) - BigInt(b.numerator) * BigInt(a.denominator);
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}
export function sum(a: Ratio, b: Ratio) {
  return ratio(BigInt(a.numerator) * BigInt(b.denominator) + BigInt(b.numerator) * BigInt(a.denominator),
    BigInt(a.denominator) * BigInt(b.denominator));
}
