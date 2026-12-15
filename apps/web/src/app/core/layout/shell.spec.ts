import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { SessionStore } from '../auth/session.store';
import { Shell } from './shell';

@Component({ template: '' })
class EmptyPage {}

const ROUTES = ['', 'solicitacoes', 'solicitacoes/nova', 'aprovacoes', 'recargas-cartao', 'recargas-cartao/nova', 'configuracoes'].map(
  (path) => ({ path, component: EmptyPage }),
);

function sessionStub(): Partial<SessionStore> {
  return {
    me: signal(null) as SessionStore['me'],
    isAdmin: computed(() => false),
    isApprover: computed(() => true),
    isTopupStageMember: computed(() => false),
    pendingApprovals: signal(3),
    topupQueueCount: signal(0),
    refreshPendingApprovals: () => Promise.resolve(),
    refreshTopupQueue: () => Promise.resolve(),
    logout: () => Promise.resolve(),
  };
}

async function renderShellAt(url: string): Promise<void> {
  const { fixture } = await render(Shell, {
    providers: [provideRouter(ROUTES), { provide: SessionStore, useValue: sessionStub() }],
  });
  await TestBed.inject(Router).navigateByUrl(url);
  await fixture.whenStable();
}

describe('Shell — grupos retráteis do menu', () => {
  it('deve iniciar com os grupos retraídos fora das páginas de cada módulo', async () => {
    // Arrange & Act
    await renderShellAt('/configuracoes');

    // Assert
    const investment = screen.getByRole('button', { name: /Requisição de Investimento/ });
    const topup = screen.getByRole('button', { name: /Recarga de Cartão Pré-pago/ });
    expect(investment.getAttribute('aria-expanded')).toBe('false');
    expect(topup.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('link', { name: 'Nova solicitação' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Nova recarga' })).toBeNull();
  });

  it('deve mostrar no grupo retraído o contador de aprovações pendentes', async () => {
    // Arrange & Act
    await renderShellAt('/configuracoes');

    // Assert
    expect(screen.getByRole('button', { name: /Requisição de Investimento.*3 pendentes/ })).toBeTruthy();
  });

  it('deve expandir o grupo ao clicar e mostrar suas opções', async () => {
    // Arrange
    await renderShellAt('/configuracoes');
    const topup = screen.getByRole('button', { name: /Recarga de Cartão Pré-pago/ });

    // Act
    await userEvent.click(topup);

    // Assert
    expect(topup.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('link', { name: 'Nova recarga' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Minhas recargas' })).toBeTruthy();
  });

  it('deve abrir automaticamente o grupo da página atual', async () => {
    // Arrange & Act
    await renderShellAt('/solicitacoes/nova');

    // Assert
    expect(screen.getByRole('button', { name: /Requisição de Investimento/ }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('link', { name: 'Nova solicitação' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Recarga de Cartão Pré-pago/ }).getAttribute('aria-expanded')).toBe('false');
  });
});
