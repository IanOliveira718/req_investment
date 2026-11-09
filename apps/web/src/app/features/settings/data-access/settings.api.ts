import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type {
  AreaDto,
  AuditEntityType,
  AuditLogDto,
  ChangePasswordRequest,
  CostCenterDto,
  CreateUserRequest,
  CursorPage,
  DirectorateDto,
  LookupOptionDto,
  UpdateUserRequest,
  UpsertAreaRequest,
  UpsertCostCenterRequest,
  UpsertDirectorateRequest,
  UpsertLookupOptionRequest,
  UserDto,
  UserOptionDto,
} from '@reqinv/contracts';
import { firstValueFrom } from 'rxjs';

const API = '/api/v1';

@Injectable({ providedIn: 'root' })
export class SettingsApi {
  private readonly http = inject(HttpClient);

  updateProfile(name: string): Promise<void> {
    return firstValueFrom(this.http.patch<void>(`${API}/profile`, { name }));
  }

  changePassword(body: ChangePasswordRequest): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${API}/profile/password`, body));
  }

  listUsers(search: string, cursor: string | null): Promise<CursorPage<UserDto>> {
    let params = new HttpParams().set('limit', 20);
    if (search.trim()) {
      params = params.set('search', search.trim());
    }
    if (cursor) {
      params = params.set('cursor', cursor);
    }
    return firstValueFrom(this.http.get<CursorPage<UserDto>>(`${API}/users`, { params }));
  }

  userOptions(): Promise<UserOptionDto[]> {
    return firstValueFrom(this.http.get<UserOptionDto[]>(`${API}/users/options`));
  }

  createUser(body: CreateUserRequest): Promise<{ id: string }> {
    return firstValueFrom(this.http.post<{ id: string }>(`${API}/users`, body));
  }

  updateUser(id: string, body: UpdateUserRequest): Promise<void> {
    return firstValueFrom(this.http.put<void>(`${API}/users/${id}`, body));
  }

  resendInvite(id: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${API}/users/${id}/invite`, null));
  }

  areas(): Promise<AreaDto[]> {
    return firstValueFrom(this.http.get<AreaDto[]>(`${API}/areas`));
  }

  saveArea(id: string | null, body: UpsertAreaRequest): Promise<{ id: string }> {
    return firstValueFrom(
      id
        ? this.http.put<{ id: string }>(`${API}/areas/${id}`, body)
        : this.http.post<{ id: string }>(`${API}/areas`, body),
    );
  }

  directorates(): Promise<DirectorateDto[]> {
    return firstValueFrom(this.http.get<DirectorateDto[]>(`${API}/directorates`));
  }

  saveDirectorate(id: string | null, body: UpsertDirectorateRequest): Promise<{ id: string }> {
    return firstValueFrom(
      id
        ? this.http.put<{ id: string }>(`${API}/directorates/${id}`, body)
        : this.http.post<{ id: string }>(`${API}/directorates`, body),
    );
  }

  costCenters(): Promise<CostCenterDto[]> {
    return firstValueFrom(this.http.get<CostCenterDto[]>(`${API}/cost-centers`));
  }

  saveCostCenter(id: string | null, body: UpsertCostCenterRequest): Promise<{ id: string }> {
    return firstValueFrom(
      id
        ? this.http.put<{ id: string }>(`${API}/cost-centers/${id}`, body)
        : this.http.post<{ id: string }>(`${API}/cost-centers`, body),
    );
  }

  lookupOptions(): Promise<LookupOptionDto[]> {
    return firstValueFrom(this.http.get<LookupOptionDto[]>(`${API}/lookup-options`));
  }

  saveLookupOption(id: string | null, body: UpsertLookupOptionRequest): Promise<{ id: string }> {
    return firstValueFrom(
      id
        ? this.http.put<{ id: string }>(`${API}/lookup-options/${id}`, body)
        : this.http.post<{ id: string }>(`${API}/lookup-options`, body),
    );
  }

  auditLogs(filter: {
    entityType?: AuditEntityType;
    entityId?: string;
    cursor: string | null;
  }): Promise<CursorPage<AuditLogDto>> {
    let params = new HttpParams().set('limit', 30);
    if (filter.entityType) {
      params = params.set('entityType', filter.entityType);
    }
    if (filter.entityId) {
      params = params.set('entityId', filter.entityId);
    }
    if (filter.cursor) {
      params = params.set('cursor', filter.cursor);
    }
    return firstValueFrom(this.http.get<CursorPage<AuditLogDto>>(`${API}/audit-logs`, { params }));
  }
}
