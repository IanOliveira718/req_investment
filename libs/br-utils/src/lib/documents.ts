/**
 * Validadores puros de documentos brasileiros (sem dependências).
 * CPF e CNPJ trafegam e são armazenados sem máscara, como string (zeros à esquerda importam).
 */
const CPF_LENGTH = 11;
const CNPJ_LENGTH = 14;
const CNPJ_BASE_LENGTH = 12;
const NFE_ACCESS_KEY_LENGTH = 44;
const MODULUS = 11;
/** Código do caractere "0": no CNPJ alfanumérico cada caractere vale (código ASCII − 48). */
const ZERO_CHAR_CODE = 48;
const CNPJ_FIRST_WEIGHTS = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const CNPJ_SECOND_WEIGHTS = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const CNPJ_PATTERN = /^[0-9A-Z]{12}\d{2}$/;
const DIGITS_ONLY = /^\d+$/;
const MASK_CHARACTERS = /[.\-/\s]/g;
/** Posição (0-based) do modelo do documento na chave de acesso: 55 = NF-e, 65 = NFC-e. */
const ACCESS_KEY_MODEL_START = 20;
const ACCESS_KEY_MODEL_END = 22;
const MIN_ACCESS_KEY_WEIGHT = 2;
const MAX_ACCESS_KEY_WEIGHT = 9;

export type NfeModel = '55' | '65';

/** Remove máscara (pontos, traço, barra, espaços) e normaliza letras para maiúsculas. */
export function unmaskDocument(value: string): string {
  return value.replace(MASK_CHARACTERS, '').toUpperCase();
}

function isRepeatedSequence(value: string): boolean {
  return value.split('').every((character) => character === value[0]);
}

function modulo11CheckDigit(sum: number): number {
  const remainder = sum % MODULUS;
  return remainder < 2 ? 0 : MODULUS - remainder;
}

export function isValidCpf(value: string): boolean {
  const cpf = unmaskDocument(value);
  if (cpf.length !== CPF_LENGTH || !DIGITS_ONLY.test(cpf) || isRepeatedSequence(cpf)) {
    return false;
  }
  const digits = cpf.split('').map(Number);
  const checkDigit = (length: number) =>
    modulo11CheckDigit(digits.slice(0, length).reduce((sum, digit, index) => sum + digit * (length + 1 - index), 0));
  return checkDigit(9) === digits[9] && checkDigit(10) === digits[10];
}

/**
 * CNPJ numérico ou alfanumérico (emitido a partir de 07/2026): 12 posições [0-9A-Z]
 * seguidas de 2 dígitos verificadores numéricos, calculados com o valor (ASCII − 48) de cada posição.
 */
export function isValidCnpj(value: string): boolean {
  const cnpj = unmaskDocument(value);
  if (cnpj.length !== CNPJ_LENGTH || !CNPJ_PATTERN.test(cnpj) || isRepeatedSequence(cnpj)) {
    return false;
  }
  const values = cnpj.split('').map((character) => character.charCodeAt(0) - ZERO_CHAR_CODE);
  const checkDigit = (weights: number[]) =>
    modulo11CheckDigit(weights.reduce((sum, weight, index) => sum + values[index] * weight, 0));
  return (
    checkDigit(CNPJ_FIRST_WEIGHTS) === values[CNPJ_BASE_LENGTH] &&
    checkDigit(CNPJ_SECOND_WEIGHTS) === values[CNPJ_BASE_LENGTH + 1]
  );
}

/** Aceita CPF (11 dígitos) ou CNPJ (14 posições, numérico ou alfanumérico). */
export function isValidCpfOrCnpj(value: string): boolean {
  const document = unmaskDocument(value);
  return document.length === CPF_LENGTH ? isValidCpf(document) : isValidCnpj(document);
}

export function formatCpfOrCnpj(value: string): string {
  const document = unmaskDocument(value);
  if (document.length === CPF_LENGTH) {
    return `${document.slice(0, 3)}.${document.slice(3, 6)}.${document.slice(6, 9)}-${document.slice(9)}`;
  }
  if (document.length === CNPJ_LENGTH) {
    return `${document.slice(0, 2)}.${document.slice(2, 5)}.${document.slice(5, 8)}/${document.slice(8, 12)}-${document.slice(12)}`;
  }
  return value;
}

/** Chave de acesso de NF-e/NFC-e: 44 dígitos, DV (último dígito) em módulo 11 com pesos 2..9. */
export function isValidNfeAccessKey(value: string): boolean {
  const key = value.replace(/\s/g, '');
  if (key.length !== NFE_ACCESS_KEY_LENGTH || !DIGITS_ONLY.test(key)) {
    return false;
  }
  let weight = MIN_ACCESS_KEY_WEIGHT;
  let sum = 0;
  for (let index = NFE_ACCESS_KEY_LENGTH - 2; index >= 0; index -= 1) {
    sum += Number(key[index]) * weight;
    weight = weight === MAX_ACCESS_KEY_WEIGHT ? MIN_ACCESS_KEY_WEIGHT : weight + 1;
  }
  const remainder = sum % MODULUS;
  const checkDigit = remainder < 2 ? 0 : MODULUS - remainder;
  return checkDigit === Number(key[NFE_ACCESS_KEY_LENGTH - 1]);
}

/** Modelo do documento contido na chave (55 = NF-e, 65 = NFC-e), ou null se for outro. */
export function nfeAccessKeyModel(value: string): NfeModel | null {
  const model = value.replace(/\s/g, '').slice(ACCESS_KEY_MODEL_START, ACCESS_KEY_MODEL_END);
  return model === '55' || model === '65' ? model : null;
}
