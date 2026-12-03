type WorkspaceEnvelope<T> =
  | { ok: true; data: T }
  | { ok: false; error: { message: string; details?: { field: string; issue: string }[] } };

export class WorkspaceRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly details?: { field: string; issue: string }[],
  ) {
    super(message);
  }
}

export async function workspaceRequest<T>(
  url: string,
  method: 'GET' | 'POST' | 'PATCH',
  input?: object,
  headers?: Record<string, string>,
) {
  const response = await fetch(url, {
    method,
    headers: { ...(input ? { 'Content-Type': 'application/json' } : {}), ...headers },
    ...(input ? { body: JSON.stringify(input) } : {}),
  });
  const result: WorkspaceEnvelope<T> | null = await response.json().catch(() => null);
  if (result?.ok && response.ok) return result.data;
  throw new WorkspaceRequestError(
    result?.ok === false ? result.error.message : 'Không thể kết nối với Workspace.',
    response.status,
    result?.ok === false ? result.error.details : undefined,
  );
}
