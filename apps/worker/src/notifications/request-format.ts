/** Mesma regra de numeração da API (REQ-AAAA-NNNNNN, ano no fuso de São Paulo). */
const yearFormatter = new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'America/Sao_Paulo' });
const SEQUENCE_DIGITS = 6;

export const CONTROLADORIA_KEY = 'CONTROLADORIA';

export function formatRequestCode(seq: number, createdAt: Date): string {
  return `REQ-${yearFormatter.format(createdAt)}-${String(seq).padStart(SEQUENCE_DIGITS, '0')}`;
}
