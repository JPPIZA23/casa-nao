import "server-only";

const REQUIRED = [
  "DATABASE_URL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "ADMIN_EMAILS",
] as const;

const NOTIFICATIONS = ["RESEND_API_KEY", "RESEND_FROM", "RESERVATION_NOTIFICATION_EMAIL"] as const;

function missing(names: readonly string[]): string[] {
  return names.filter((n) => !process.env[n]?.trim());
}

/** Env names whose absence keeps notifications queued instead of sent. */
export function missingNotificationEnv(): string[] {
  return missing(NOTIFICATIONS);
}

export function missingCronEnv(): string[] {
  return missing(["CRON_SECRET"]);
}

/**
 * Startup check (see `src/instrumentation.ts`). Core configuration is fatal in
 * production; notification/cron configuration is logged and surfaced in the
 * admin dashboard so the site keeps accepting requests.
 */
export function assertServerEnv() {
  const core = missing(REQUIRED);
  if (core.length) {
    const msg = `[env] Missing required environment variables: ${core.join(", ")}`;
    if (process.env.NODE_ENV === "production") throw new Error(msg);
    console.warn(msg);
  }
  const optional = [...missingNotificationEnv(), ...missingCronEnv()];
  if (optional.length) {
    console.warn(
      `[env] Notifications will stay queued until configured: ${optional.join(", ")}`,
    );
  }
}
