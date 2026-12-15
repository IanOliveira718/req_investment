import { applyPattern, caretPositionFor, CPF_CNPJ_MASK, DIGITS_MASK, NFE_ACCESS_KEY_MASK } from './masks';

describe('masks', () => {
  it('deve aplicar o padrão só até onde há caracteres digitados', () => {
    // Arrange / Act / Assert
    expect(applyPattern('123', '###.###')).toBe('123');
    expect(applyPattern('1234', '###.###')).toBe('123.4');
    expect(applyPattern('', '###.###')).toBe('');
  });

  it('deve formatar CPF enquanto houver até 11 dígitos', () => {
    expect(CPF_CNPJ_MASK.format('52998224725')).toBe('529.982.247-25');
    expect(CPF_CNPJ_MASK.format('5299')).toBe('529.9');
  });

  it('deve formatar CNPJ numérico a partir do 12º dígito', () => {
    expect(CPF_CNPJ_MASK.format('11222333000181')).toBe('11.222.333/0001-81');
    expect(CPF_CNPJ_MASK.format('112223330001')).toBe('11.222.333/0001');
  });

  it('deve aceitar CNPJ alfanumérico em maiúsculas', () => {
    // Arrange
    const typed = '12.abc.345/01de-35';

    // Act
    const raw = CPF_CNPJ_MASK.normalize(typed);

    // Assert
    expect(raw).toBe('12ABC34501DE35');
    expect(CPF_CNPJ_MASK.format(raw)).toBe('12.ABC.345/01DE-35');
  });

  it('deve remover a máscara e limitar o CNPJ/CPF a 14 posições', () => {
    expect(CPF_CNPJ_MASK.normalize('11.222.333/0001-81999')).toBe('11222333000181');
  });

  it('deve agrupar a chave de acesso em blocos de 4 e limitar a 44 dígitos', () => {
    // Arrange
    const typed = '3524 0111 2223 3300 0181 5500 1000 0000 0110 0000 0019 9999';

    // Act
    const raw = NFE_ACCESS_KEY_MASK.normalize(typed);

    // Assert
    expect(raw).toHaveLength(44);
    expect(NFE_ACCESS_KEY_MASK.format(raw.slice(0, 6))).toBe('3524 01');
  });

  it('deve manter só dígitos e respeitar o limite do contrato', () => {
    expect(DIGITS_MASK.normalize('12a3-4', 3)).toBe('123');
    expect(DIGITS_MASK.normalize('00123')).toBe('00123');
  });

  it('deve posicionar o cursor depois do enésimo caractere significativo', () => {
    // "529.982.2" → 7 dígitos terminam depois do "2" que segue o segundo ponto
    expect(caretPositionFor('529.982.2', 7, CPF_CNPJ_MASK)).toBe(9);
    expect(caretPositionFor('529.982.2', 3, CPF_CNPJ_MASK)).toBe(3);
    expect(caretPositionFor('529', 0, CPF_CNPJ_MASK)).toBe(0);
  });
});
