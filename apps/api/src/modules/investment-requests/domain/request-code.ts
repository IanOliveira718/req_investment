const CODE_PREFIX = 'REQ';
const SEQUENCE_DIGITS = 6;
const BUSINESS_TIME_ZONE = 'America/Sao_Paulo';

const yearFormatter = new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: BUSINESS_TIME_ZONE });

/** Número amigável exibido ao usuário: REQ-2026-000123 (ano no fuso de São Paulo). */
export function formatRequestCode(seq: number, createdAt: Date): string {
  return `${CODE_PREFIX}-${yearFormatter.format(createdAt)}-${String(seq).padStart(SEQUENCE_DIGITS, '0')}`;
}

/** Extrai a sequência de uma busca como "REQ-2026-000123", "000123" ou "123". */
export function parseRequestCodeSearch(search: string): number | null {
  const digits = /(\d+)\s*$/.exec(search.trim())?.[1];
  if (!digits) {
    return null;
  }
  const seq = Number(digits);
  return Number.isSafeInteger(seq) && seq > 0 ? seq : null;
}
