import { BusinessRuleViolationError } from '../../../shared/domain/domain-error';
import { assertValidAreaChange, AreaState } from './area';

function state(overrides: Partial<AreaState> = {}): AreaState {
  return {
    name: 'TI',
    directorateId: null,
    validationKey: 'TI',
    memberIds: ['user-1'],
    isActive: true,
    ...overrides,
  };
}

describe('assertValidAreaChange', () => {
  it('deve exigir ao menos um responsável em área ativa', () => {
    // Arrange
    const next = state({ memberIds: [] });

    // Act
    const act = () => assertValidAreaChange(next, { isControladoria: false, currentName: 'TI' });

    // Assert
    expect(act).toThrow(BusinessRuleViolationError);
  });

  it('deve permitir área inativa sem responsáveis', () => {
    expect(() =>
      assertValidAreaChange(state({ memberIds: [], isActive: false }), { isControladoria: false, currentName: 'TI' }),
    ).not.toThrow();
  });

  it('deve impedir renomear a Controladoria', () => {
    expect(() =>
      assertValidAreaChange(state({ name: 'Financeiro', validationKey: null }), {
        isControladoria: true,
        currentName: 'Controladoria',
      }),
    ).toThrow('não pode ser renomeada');
  });

  it('deve impedir desativar a Controladoria', () => {
    expect(() =>
      assertValidAreaChange(state({ name: 'Controladoria', validationKey: null, isActive: false }), {
        isControladoria: true,
        currentName: 'Controladoria',
      }),
    ).toThrow('não pode ser desativada');
  });

  it('deve impedir vincular a Controladoria a uma validação', () => {
    expect(() =>
      assertValidAreaChange(state({ name: 'Controladoria', validationKey: 'TI' }), {
        isControladoria: true,
        currentName: 'Controladoria',
      }),
    ).toThrow('validação');
  });
});
