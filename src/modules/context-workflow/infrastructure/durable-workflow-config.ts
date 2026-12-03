import 'server-only';

export function inngestLocalMode() {
  return process.env.INNGEST_DEV === '1' && !process.env.VERCEL_ENV;
}

export function durableWorkflowsEnabled() {
  return (
    process.env.PROMPTFORGE_DURABLE_WORKFLOWS === 'true' &&
    (inngestLocalMode() || !!process.env.INNGEST_SIGNING_KEY)
  );
}
