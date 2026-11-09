/** Port de tempo: regras de negócio nunca usam `new Date()` diretamente. */
export abstract class Clock {
  abstract now(): Date;
}
