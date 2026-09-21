export type AdminActionResult = { ok: true } | { ok: false; error: string };

export const GENERIC_ADMIN_ERROR = "No se pudo completar la acción. Inténtalo nuevamente.";
