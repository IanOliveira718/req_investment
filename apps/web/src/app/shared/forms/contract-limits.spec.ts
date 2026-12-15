import { z } from 'zod';
import { numberRange, textLimits } from './contract-limits';

describe('textLimits', () => {
  it('deve ler mínimo e máximo de um texto obrigatório', () => {
    // Arrange
    const schema = z.string().trim().min(3).max(120);

    // Act / Assert
    expect(textLimits(schema)).toEqual({ min: 3, max: 120 });
  });

  it('deve atravessar nullable e transform', () => {
    const schema = z.string().trim().max(160).nullable().transform((value) => value || null);

    expect(textLimits(schema)).toEqual({ max: 160 });
  });

  it('deve usar o maior limite entre as opções de uma união', () => {
    const schema = z.union([z.literal(''), z.email().max(254)]).nullable();

    expect(textLimits(schema)).toEqual({ max: 254 });
  });

  it('não deve inventar limite para campos sem tamanho (datas, números, listas)', () => {
    expect(textLimits(z.iso.date())).toEqual({});
    expect(textLimits(z.number().max(10))).toEqual({});
    expect(textLimits(z.array(z.string()).max(5))).toEqual({});
  });
});

describe('numberRange', () => {
  it('deve ler a faixa de um campo numérico', () => {
    expect(numberRange(z.number().int().min(1).max(1_000_000))).toEqual({ min: 1, max: 1_000_000 });
  });

  it('não deve devolver faixa para textos', () => {
    expect(numberRange(z.string().max(10))).toEqual({});
  });
});
