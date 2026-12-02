export async function register() {
  // On Vercel there is no long-running server; /api/cron runs the jobs instead
  if (process.env.NEXT_RUNTIME === "nodejs" && !process.env.VERCEL) {
    const { syncSchedulerState } = await import("@/lib/scheduler");
    await syncSchedulerState();
  }
}
