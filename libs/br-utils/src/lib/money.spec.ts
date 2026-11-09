import { InvalidMoneyError, Money } from './money';

describe('Money', () => {
  it('deve converter string decimal em centavos sem ponto flutuante', () => {
    // Arrange
    const value = '0.1';

    // Act
    const money = Money.fromDecimalString(value).add(Money.fromDecimalString('0.2'));

    // Assert
    expect(money.toDecimalString()).toBe('0.30');
  });

  it('deve formatar em reais com separador de milhar', () => {
    const money = Money.fromDecimalString('1234567.8');

    expect(money.formatBrl()).toBe('R$ 1.234.567,80');
  });

  it('deve interpretar a digitação brasileira', () => {
    expect(Money.fromBrlString('R$ 1.234,56').toDecimalString()).toBe('1234.56');
    expect(Money.fromBrlString('15').toDecimalString()).toBe('15.00');
  });

  it('deve rejeitar valor com mais de duas casas decimais', () => {
    expect(() => Money.fromDecimalString('10.123')).toThrow(InvalidMoneyError);
  });

  it('deve calcular a variação percentual com uma casa decimal', () => {
    const budgeted = Money.fromDecimalString('1000.00');
    const current = Money.fromDecimalString('1155.55');

    expect(current.percentageChangeFrom(budgeted)).toBe('15.6');
    expect(Money.fromDecimalString('900').percentageChangeFrom(budgeted)).toBe('-10.0');
  });

  it('deve retornar null na variação percentual quando a base é zero', () => {
    expect(Money.fromDecimalString('10').percentageChangeFrom(Money.zero())).toBeNull();
  });
});
