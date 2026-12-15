import { unmaskDocument } from '@reqinv/br-utils';

/**
 * Máscara de entrada: separa o texto exibido (com pontuação) do valor gravado no formulário
 * (sem máscara, no formato que o contrato/backend já espera).
 */
export interface InputMask {
  /** Texto digitado ou colado → valor gravado (sem máscara, já limitado ao tamanho máximo). */
  normalize(text: string, maxLength?: number): string;
  /** Valor gravado → texto exibido. */
  format(raw: string): string;
  /** Caracteres que fazem parte do valor (a pontuação da máscara não conta para o cursor). */
  isSignificant(character: string): boolean;
  readonly inputMode: 'numeric' | 'text';
  /** Tamanho máximo do valor sem máscara. */
  readonly maxRawLength: number;
}

const CPF_LENGTH = 11;
const CNPJ_LENGTH = 14;
const ACCESS_KEY_LENGTH = 44;
const ACCESS_KEY_GROUP = 4;
/** Sem limite próprio: vale o maxLength do contrato, quando houver. */
const UNBOUNDED = Number.MAX_SAFE_INTEGER;

const CPF_PATTERN = '###.###.###-##';
const CNPJ_PATTERN = '##.###.###/####-##';
const ONLY_DIGITS = /^\d*$/;

/**
 * Aplica um padrão progressivamente: os separadores só aparecem quando há caracteres depois deles,
 * para o usuário não precisar apagar pontuação ao corrigir o final do campo.
 */
export function applyPattern(raw: string, pattern: string): string {
  let output = '';
  let position = 0;
  for (const slot of pattern) {
    if (position >= raw.length) {
      break;
    }
    if (slot === '#') {
      output += raw[position];
      position += 1;
    } else {
      output += slot;
    }
  }
  return output + raw.slice(position);
}

const limit = (value: string, own: number, contract?: number) => value.slice(0, Math.min(own, contract ?? UNBOUNDED));

/**
 * CPF (11 dígitos) ou CNPJ (14 posições, numérico ou alfanumérico — Receita Federal, 07/2026).
 * Enquanto houver até 11 dígitos, exibe como CPF; a partir do 12º caractere (ou com letras), como CNPJ.
 */
export const CPF_CNPJ_MASK: InputMask = {
  inputMode: 'text',
  maxRawLength: CNPJ_LENGTH,
  normalize: (text, maxLength) => limit(unmaskDocument(text).replace(/[^0-9A-Z]/g, ''), CNPJ_LENGTH, maxLength),
  format: (raw) => {
    const value = unmaskDocument(raw);
    const isCpf = value.length <= CPF_LENGTH && ONLY_DIGITS.test(value);
    return applyPattern(value, isCpf ? CPF_PATTERN : CNPJ_PATTERN);
  },
  isSignificant: (character) => /[0-9a-z]/i.test(character),
};

/** Chave de acesso de NF-e/NFC-e: 44 dígitos exibidos em blocos de 4. */
export const NFE_ACCESS_KEY_MASK: InputMask = {
  inputMode: 'numeric',
  maxRawLength: ACCESS_KEY_LENGTH,
  normalize: (text, maxLength) => limit(text.replace(/\D/g, ''), ACCESS_KEY_LENGTH, maxLength),
  format: (raw) => {
    const digits = raw.replace(/\D/g, '');
    return (digits.match(new RegExp(`.{1,${ACCESS_KEY_GROUP}}`, 'g')) ?? []).join(' ');
  },
  isSignificant: (character) => /\d/.test(character),
};

/** Somente números, sem pontuação (número de NF, final do cartão). */
export const DIGITS_MASK: InputMask = {
  inputMode: 'numeric',
  maxRawLength: UNBOUNDED,
  normalize: (text, maxLength) => limit(text.replace(/\D/g, ''), UNBOUNDED, maxLength),
  format: (raw) => raw.replace(/\D/g, ''),
  isSignificant: (character) => /\d/.test(character),
};

/** Posição do cursor no texto formatado que corresponde a `significantCount` caracteres do valor. */
export function caretPositionFor(formatted: string, significantCount: number, mask: InputMask): number {
  if (significantCount <= 0) {
    return 0;
  }
  let seen = 0;
  for (let index = 0; index < formatted.length; index += 1) {
    if (mask.isSignificant(formatted[index] ?? '')) {
      seen += 1;
      if (seen === significantCount) {
        return index + 1;
      }
    }
  }
  return formatted.length;
}
