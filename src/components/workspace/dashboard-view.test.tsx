// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  cleanup();
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: vi.fn(),
  }),
}));

import { DashboardView } from './dashboard-view';

describe('DashboardView', () => {
  it('links to workspace quick actions and shows empty states without fake numbers', () => {
    render(
      <DashboardView
        displayName="Thảo"
        email="thao@example.com"
        experienceMode="technical"
        recentPrompts={[]}
        recentProjects={[]}
        dataLoadError={null}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByText('Advanced Mode')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mở Prompt Studio' })).toHaveAttribute('href', '/studio');
    expect(screen.getByRole('link', { name: 'Tạo dự án' })).toHaveAttribute('href', '/projects#new-project');
    expect(screen.getByRole('link', { name: 'Mở Prompt Library' })).toHaveAttribute('href', '/library');
    expect(
      screen.getByText('Chưa có prompt nào được lưu trong tài khoản của bạn.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Chưa có project nào trong Development Workspace của bạn.'),
    ).toBeInTheDocument();
  });

  it('renders error alert with retry button when dataLoadError is present', () => {
    render(
      <DashboardView
        displayName={null}
        email="user@example.com"
        experienceMode="general"
        recentPrompts={[]}
        recentProjects={[]}
        dataLoadError="Database unavailable"
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Database unavailable');
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeEnabled();
  });
});
