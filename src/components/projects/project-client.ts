type WorkspaceEnvelope<T> = { ok: true; data: T } | { ok: false; error: { message: string } };

export async function workspaceRequest<T>(
  url: string,
  method: 'GET' | 'POST' | 'PATCH',
  input?: object,
) {
  const response = await fetch(url, {
    method,
    ...(input
      ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }
      : {}),
  });
  const result: WorkspaceEnvelope<T> | null = await response.json().catch(() => null);
  if (result?.ok && response.ok) return result.data;
  throw new Error(result?.ok === false ? result.error.message : 'Không thể kết nối với Workspace.');
}
