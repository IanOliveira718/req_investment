import type { CostCenterDto } from '@reqinv/contracts';
import { emptyExpenseRow, parseAmount, parseExcelRows, splitNf } from './topup-form.model';

const COST_CENTERS: CostCenterDto[] = [
  { id: '0193a000-0000-7000-8000-000000000001', code: '3001', name: 'Linha de Produção 1', areaId: 'area', isActive: true },
];

describe('topup-form.model', () => {
  it('deve copiar portador e centro de custo da linha anterior ao adicionar linha', () => {
    // Arrange
    const previous = { ...emptyExpenseRow(), holderName: 'Maria', costCenterId: 'cc-1', amount: '10.00' };

    // Act
    const row = emptyExpenseRow(previous);

    // Assert
    expect(row).toMatchObject({ holderName: 'Maria', costCenterId: 'cc-1', amount: '' });
  });

  it('deve interpretar valores em reais sem ponto flutuante', () => {
    // Arrange / Act / Assert
    expect(parseAmount('R$ 1.234,56')).toBe('1234.56');
    expect(parseAmount('99,9')).toBe('99.90');
    expect(parseAmount('150.00')).toBe('150.00');
    expect(parseAmount('abc')).toBe('');
  });

  it('deve separar número e série da NF', () => {
    // Arrange / Act / Assert
    expect(splitNf('90628-1')).toEqual({ nfNumber: '90628', nfSeries: '1' });
    expect(splitNf('123')).toEqual({ nfNumber: '123', nfSeries: '' });
  });

  it('deve converter linhas coladas do Excel na ordem da grade', () => {
    // Arrange
    const text = [
      '02/12/2026\t90628-1\tMaria\tR$ 150,00\tPosto Exemplo\t\t3001\t11.222.333/0001-81\tNF-e\t3524 1211\tcombustível\tAbastecimento',
      '03/12/2026\t777-2\t\t100,00\tHotel\tdiária\t\t\tRecibo\t\tHospedagem\tViagem',
    ].join('\n');

    // Act
    const rows = parseExcelRows(text, { costCenters: COST_CENTERS, categories: ['Combustível', 'Hospedagem'] });

    // Assert
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      issueDate: '2026-12-02',
      nfNumber: '90628',
      nfSeries: '1',
      holderName: 'Maria',
      amount: '150.00',
      costCenterId: COST_CENTERS[0].id,
      supplierDocument: '11.222.333/0001-81',
      documentType: 'NFE',
      accessKey: '35241211',
      category: 'Combustível',
    });
    // Linha seguinte herda portador e centro de custo da anterior quando vazios.
    expect(rows[1]).toMatchObject({ holderName: 'Maria', costCenterId: COST_CENTERS[0].id, documentType: 'RECIBO', category: 'Hospedagem' });
  });
});
