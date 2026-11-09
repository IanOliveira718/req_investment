import { Pipe, PipeTransform } from '@angular/core';
import { Money } from '@reqinv/br-utils';

/** "1234.5" → "R$ 1.234,50" (sem ponto flutuante). */
@Pipe({ name: 'brl' })
export class BrlPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    if (!value || !Money.isValidDecimalString(value)) {
      return '—';
    }
    return Money.fromDecimalString(value).formatBrl();
  }
}

const dateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});
const dateFormatter = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' });

/** ISO (UTC) → data/hora em São Paulo. */
@Pipe({ name: 'dateTimeBr' })
export class DateTimeBrPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return value ? dateTimeFormatter.format(new Date(value)) : '—';
  }
}

@Pipe({ name: 'dateBr' })
export class DateBrPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return value ? dateFormatter.format(new Date(value)) : '—';
  }
}

/** Data de calendário "AAAA-MM-DD" → "dd/MM/aaaa" (sem conversão de fuso). */
@Pipe({ name: 'calendarDate' })
export class CalendarDatePipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    if (!value) {
      return '—';
    }
    const [year, month, day] = value.split('-');
    return `${day}/${month}/${year}`;
  }
}
