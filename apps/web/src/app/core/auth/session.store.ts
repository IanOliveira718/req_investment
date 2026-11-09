import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import type { LoginRequest, MeResponse, PublicConfigResponse } from '@reqinv/contracts';
import { firstValueFrom } from 'rxjs';

const AUTH_API = '/api/v1/auth';

/**
 * Estado da sessão. O front nunca lê tokens (cookies HttpOnly): a sessão vem de GET /auth/me.
 */
@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly http = inject(HttpClient);
  private loadPromise: Promise<MeResponse | null> | null = null;

  readonly me = signal<MeResponse | null>(null);
  readonly pendingApprovals = signal(0);
  readonly isAuthenticated = computed(() => this.me() !== null);
  readonly isAdmin = computed(() => (this.me()?.adminRole ?? 'NONE') !== 'NONE');
  readonly canAdminEdit = computed(() => this.me()?.adminRole === 'EDITOR');
  readonly isApprover = computed(() => (this.me()?.areas.length ?? 0) > 0);

  /** Carrega a sessão uma vez (usado pelos guards). */
  ensureLoaded(): Promise<MeResponse | null> {
    this.loadPromise ??= firstValueFrom(this.http.get<MeResponse>(`${AUTH_API}/me`))
      .then((me) => {
        this.me.set(me);
        void this.refreshPendingApprovals();
        return me;
      })
      .catch(() => {
        this.me.set(null);
        return null;
      });
    return this.loadPromise;
  }

  async login(request: LoginRequest): Promise<void> {
    const me = await firstValueFrom(this.http.post<MeResponse>(`${AUTH_API}/login`, request));
    this.me.set(me);
    this.loadPromise = Promise.resolve(me);
    void this.refreshPendingApprovals();
  }

  async reload(): Promise<void> {
    this.loadPromise = null;
    await this.ensureLoaded();
  }

  async logout(allDevices = false): Promise<void> {
    try {
      await firstValueFrom(this.http.post(`${AUTH_API}/logout`, { allDevices }));
    } finally {
      this.me.set(null);
      this.loadPromise = null;
      this.pendingApprovals.set(0);
    }
  }

  async refreshPendingApprovals(): Promise<void> {
    if (!this.isApprover()) {
      this.pendingApprovals.set(0);
      return;
    }
    try {
      const result = await firstValueFrom(this.http.get<{ count: number }>('/api/v1/approvals/pending-count'));
      this.pendingApprovals.set(result.count);
    } catch {
      // Contador é auxiliar: falha não bloqueia a navegação.
    }
  }

  publicConfig(): Promise<PublicConfigResponse> {
    return firstValueFrom(this.http.get<PublicConfigResponse>(`${AUTH_API}/public-config`));
  }
}
