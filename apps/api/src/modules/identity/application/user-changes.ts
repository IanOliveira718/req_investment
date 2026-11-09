import type { FieldChange } from '@reqinv/contracts';
import type { UserProps } from '../domain/user';

const ADMIN_ROLE_LABELS: Record<UserProps['adminRole'], string> = {
  NONE: 'Usuário',
  EDITOR: 'Admin (edição)',
  VIEWER: 'Admin (visualização)',
};

const dateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});

function formatAreas(areaIds: readonly string[], areaNames: Map<string, string>): string | null {
  if (areaIds.length === 0) {
    return null;
  }
  return areaIds
    .map((id) => areaNames.get(id) ?? id)
    .sort((a, b) => a.localeCompare(b, 'pt-BR'))
    .join(', ');
}

/** Diferença legível (antes → depois) entre dois estados de usuário, para a trilha de auditoria. */
export function describeUserChanges(
  before: Readonly<UserProps>,
  after: Readonly<UserProps>,
  areaNames: Map<string, string>,
): FieldChange[] {
  const candidates: FieldChange[] = [
    { field: 'name', label: 'Nome', before: before.name, after: after.name },
    {
      field: 'adminRole',
      label: 'Perfil',
      before: ADMIN_ROLE_LABELS[before.adminRole],
      after: ADMIN_ROLE_LABELS[after.adminRole],
    },
    {
      field: 'adminRoleExpiresAt',
      label: 'Expiração do acesso admin',
      before: before.adminRoleExpiresAt ? dateTimeFormatter.format(before.adminRoleExpiresAt) : null,
      after: after.adminRoleExpiresAt ? dateTimeFormatter.format(after.adminRoleExpiresAt) : null,
    },
    {
      field: 'isActive',
      label: 'Situação',
      before: before.isActive ? 'Ativo' : 'Inativo',
      after: after.isActive ? 'Ativo' : 'Inativo',
    },
    {
      field: 'areas',
      label: 'Áreas',
      before: formatAreas(before.areaIds, areaNames),
      after: formatAreas(after.areaIds, areaNames),
    },
  ];
  return candidates.filter((change) => change.before !== change.after);
}
