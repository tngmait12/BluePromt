// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  cleanup();
});

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

import { AppShell } from './app-shell';

describe('AppShell', () => {
  it('renders workspace context, disabled search placeholder, and Guided/Advanced toggle', () => {
    render(
      <AppShell
        userEmail="user@example.com"
        userDisplayName="Minh"
        experienceMode="general"
        workspaceContext="Personal Workspace"
      >
        <div>Workspace Content</div>
      </AppShell>,
    );

    expect(screen.getByText('Personal Workspace')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Tìm kiếm (Sprint 2)...')).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Guided' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'Advanced' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText('Workspace Content')).toBeInTheDocument();
  });

  it('marks unimplemented navigation items as disabled with status labels', () => {
    render(
      <AppShell userEmail="user@example.com" userDisplayName={null} experienceMode="technical">
        <div>Content</div>
      </AppShell>,
    );

    const libraryItem = screen.getByText('Prompt Library').closest('span[aria-disabled="true"]');
    expect(libraryItem).toBeInTheDocument();
    expect(screen.getAllByText('Sprint 2').length).toBeGreaterThan(0);
  });
});
