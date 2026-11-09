import type { CursorPage, ListUsersQuery, MeResponse, UserDto, UserOptionDto } from '@reqinv/contracts';

/** Port de leitura (read models) do contexto de identidade. */
export abstract class IdentityQueries {
  abstract getMe(userId: string, now: Date): Promise<MeResponse | null>;
  abstract listUsers(query: ListUsersQuery): Promise<CursorPage<UserDto>>;
  abstract getUser(userId: string): Promise<UserDto | null>;
  abstract listUserOptions(): Promise<UserOptionDto[]>;
}
