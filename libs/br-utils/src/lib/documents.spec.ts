import {
  formatCpfOrCnpj,
  isValidCnpj,
  isValidCpf,
  isValidCpfOrCnpj,
  isValidNfeAccessKey,
  nfeAccessKeyModel,
} from './documents';

const VALID_NFE_KEY = '35241211222333000181550010000906281000000013';
const VALID_NFCE_KEY = '35241211222333000181650010000906281000000016';

describe('documentos brasileiros', () => {
  it('deve aceitar CPF válido com e sem máscara', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true);
    expect(isValidCpf('52998224725')).toBe(true);
  });

  it('deve rejeitar CPF com dígito verificador inválido ou sequência repetida', () => {
    expect(isValidCpf('529.982.247-26')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
  });

  it('deve aceitar CNPJ numérico válido', () => {
    expect(isValidCnpj('11.222.333/0001-81')).toBe(true);
  });

  it('deve aceitar CNPJ alfanumérico válido (exemplo da Receita Federal)', () => {
    expect(isValidCnpj('12.ABC.345/01DE-35')).toBe(true);
    expect(isValidCnpj('12abc34501de35')).toBe(true);
  });

  it('deve rejeitar CNPJ com dígito verificador inválido ou letra no DV', () => {
    expect(isValidCnpj('11.222.333/0001-82')).toBe(false);
    expect(isValidCnpj('12ABC34501DE3A')).toBe(false);
    expect(isValidCnpj('00000000000000')).toBe(false);
  });

  it('deve decidir entre CPF e CNPJ pelo tamanho', () => {
    expect(isValidCpfOrCnpj('52998224725')).toBe(true);
    expect(isValidCpfOrCnpj('11222333000181')).toBe(true);
    expect(isValidCpfOrCnpj('123')).toBe(false);
  });

  it('deve formatar CPF e CNPJ', () => {
    expect(formatCpfOrCnpj('52998224725')).toBe('529.982.247-25');
    expect(formatCpfOrCnpj('12ABC34501DE35')).toBe('12.ABC.345/01DE-35');
  });

  it('deve validar o dígito da chave de acesso e identificar o modelo', () => {
    expect(isValidNfeAccessKey(VALID_NFE_KEY)).toBe(true);
    expect(isValidNfeAccessKey(`${VALID_NFE_KEY.slice(0, 43)}4`)).toBe(false);
    expect(isValidNfeAccessKey('123')).toBe(false);
    expect(nfeAccessKeyModel(VALID_NFE_KEY)).toBe('55');
    expect(nfeAccessKeyModel(VALID_NFCE_KEY)).toBe('65');
  });
});
