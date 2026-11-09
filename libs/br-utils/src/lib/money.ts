/**
 * Value Object monetário em BRL.
 * Internamente usa centavos em BigInt para nunca depender de ponto flutuante (Seção 9).
 * Trafega no JSON como string decimal com ponto: "1234.56".
 */
const DECIMAL_PATTERN = /^(-)?(\d+)(?:\.(\d{1,2}))?$/;
const BRL_INPUT_PATTERN = /^(-)?[\d.]*\d(?:,(\d{1,2}))?$/;
const CENTS_PER_UNIT = 100n;
const THOUSANDS_GROUP = /\B(?=(\d{3})+(?!\d))/g;

export class InvalidMoneyError extends Error {
  constructor(value: string) {
    super(`Invalid money value: "${value}"`);
    this.name = 'InvalidMoneyError';
  }
}

export class Money {
  private constructor(private readonly cents: bigint) {}

  static zero(): Money {
    return new Money(0n);
  }

  static fromCents(cents: bigint): Money {
    return new Money(cents);
  }

  /** Aceita "1234", "1234.5" ou "1234.56". */
  static fromDecimalString(value: string): Money {
    const match = DECIMAL_PATTERN.exec(value.trim());
    if (!match) {
      throw new InvalidMoneyError(value);
    }
    const [, sign, integerPart, fractionPart = ''] = match;
    const cents = BigInt(integerPart) * CENTS_PER_UNIT + BigInt(fractionPart.padEnd(2, '0'));
    return new Money(sign ? -cents : cents);
  }

  static isValidDecimalString(value: string): boolean {
    return DECIMAL_PATTERN.test(value.trim());
  }

  /** Aceita a digitação brasileira: "1.234,56", "1234,5", "1234". */
  static fromBrlString(value: string): Money {
    const normalized = value.replace(/R\$/g, '').replace(/\s/g, '');
    const match = BRL_INPUT_PATTERN.exec(normalized);
    if (!match) {
      throw new InvalidMoneyError(value);
    }
    const [integerWithSign, fraction = ''] = normalized.split(',');
    const integerDigits = integerWithSign.replace(/[-.]/g, '');
    return Money.fromDecimalString(
      `${match[1] ?? ''}${integerDigits}${fraction ? `.${fraction}` : ''}`,
    );
  }

  toCents(): bigint {
    return this.cents;
  }

  toDecimalString(): string {
    const absolute = this.cents < 0n ? -this.cents : this.cents;
    const integerPart = absolute / CENTS_PER_UNIT;
    const fractionPart = (absolute % CENTS_PER_UNIT).toString().padStart(2, '0');
    return `${this.cents < 0n ? '-' : ''}${integerPart}.${fractionPart}`;
  }

  /** Formata como "R$ 1.234,56" sem passar por Number. */
  formatBrl(): string {
    const absolute = this.cents < 0n ? -this.cents : this.cents;
    const integerPart = (absolute / CENTS_PER_UNIT).toString().replace(THOUSANDS_GROUP, '.');
    const fractionPart = (absolute % CENTS_PER_UNIT).toString().padStart(2, '0');
    return `${this.cents < 0n ? '-' : ''}R$ ${integerPart},${fractionPart}`;
  }

  add(other: Money): Money {
    return new Money(this.cents + other.cents);
  }

  subtract(other: Money): Money {
    return new Money(this.cents - other.cents);
  }

  isPositive(): boolean {
    return this.cents > 0n;
  }

  isZero(): boolean {
    return this.cents === 0n;
  }

  equals(other: Money): boolean {
    return this.cents === other.cents;
  }

  /**
   * Variação percentual desta quantia em relação à base, com 1 casa decimal (arredondamento half-up).
   * Retorna null quando a base é zero.
   */
  percentageChangeFrom(base: Money): string | null {
    if (base.cents === 0n) {
      return null;
    }
    const PERCENT_SCALE = 1000n; // 100% * 10 para obter 1 casa decimal
    const numerator = (this.cents - base.cents) * PERCENT_SCALE;
    const denominator = base.cents < 0n ? -base.cents : base.cents;
    const isNegative = numerator < 0n;
    const absoluteNumerator = isNegative ? -numerator : numerator;
    const rounded = (absoluteNumerator * 2n + denominator) / (denominator * 2n);
    const integerPart = rounded / 10n;
    const decimalPart = rounded % 10n;
    return `${isNegative && rounded !== 0n ? '-' : ''}${integerPart}.${decimalPart}`;
  }
}
