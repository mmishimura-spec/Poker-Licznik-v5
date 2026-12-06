export class WorkLimit extends Error {}

export class WorkMeter {
  used = 0;
  constructor(readonly limit: number) {}

  pay(cost = 1) {
    if (cost > this.limit - this.used) throw new WorkLimit();
    this.used += cost;
  }

  words(value: bigint) {
    let count = 0;
    do {
      count++;
      this.pay();
      value >>= 32n;
    } while (value !== 0n && value !== -1n);
    return count;
  }

  binary(a: bigint, b: bigint, operation: '+' | '-' | '*' | '%' | '/' | '<') {
    // Word discovery uses unsigned magnitudes, including negatives crossing a word boundary.
    const left = this.words(a < 0n ? -a : a), right = this.words(b < 0n ? -b : b);
    this.pay(operation === '+' || operation === '-' || operation === '<' ? Math.max(left, right) : left * right);
    switch (operation) {
      case '+': return a + b;
      case '-': return a - b;
      case '*': return a * b;
      case '%': return a % b;
      case '/': return a / b;
      case '<': return a < b ? -1n : a === b ? 0n : 1n;
    }
  }

  text(value: bigint) {
    if (value === 0n) { this.pay(); return '0'; }
    const negative = value < 0n;
    if (negative) value = this.binary(0n, value, '-');
    let digits = '';
    while (value) {
      const digit = this.binary(value, 10n, '%');
      value = this.binary(value, 10n, '/');
      this.pay();
      digits = String(digit) + digits;
    }
    return negative ? '-' + digits : digits;
  }
}
