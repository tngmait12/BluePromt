// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  cleanup();
});

describe('PromptStudioWorkspace', () => {
  it('shows validation error when raw input is too short', async () => {
    const { PromptStudioWorkspace } = await import('./prompt-studio-workspace');
    render(<PromptStudioWorkspace initialMode="general" initialLanguage="vi" />);

    fireEvent.click(screen.getByRole('button', { name: /Phân tích yêu cầu/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Vui lòng nhập yêu cầu tối thiểu 5 ký tự để phân tích.',
    );
  });

  it('shows provider error and retry button when API fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({
          ok: false,
          error: { message: 'AI provider is temporarily unavailable.', retryable: true },
        }),
      }),
    );

    const { PromptStudioWorkspace } = await import('./prompt-studio-workspace');
    render(<PromptStudioWorkspace initialMode="technical" initialLanguage="en" />);

    fireEvent.change(screen.getByLabelText('Yêu cầu tự nhiên của bạn'), {
      target: { value: 'Summarize weekly engineering incidents in bullet points' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Phân tích yêu cầu/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'AI provider is temporarily unavailable.',
    );
    expect(screen.getByRole('button', { name: /Thử lại/i })).toBeEnabled();

    vi.unstubAllGlobals();
  });
});
