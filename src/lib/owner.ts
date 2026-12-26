export function isOwnerEmail(
  email: string | null | undefined,
  configuredOwnerEmail: string | undefined = process.env.OWNER_EMAIL
): boolean {
  const owner = configuredOwnerEmail?.trim().toLowerCase();
  const candidate = email?.trim().toLowerCase();
  if (!owner || !candidate) {
    return false;
  }
  return candidate === owner;
}

export function isAuthConfigured(): boolean {
  return Boolean(
    process.env.AUTH_SECRET?.trim() &&
      process.env.AUTH_GOOGLE_ID?.trim() &&
      process.env.AUTH_GOOGLE_SECRET?.trim() &&
      process.env.OWNER_EMAIL?.trim()
  );
}

export type OwnerAuthorizationResult =
  | { authorized: true; email: string }
  | { authorized: false; status: 401 | 403 | 503; error: string };

export function authorizeOwnerEmail(
  sessionEmail: string | null | undefined,
  options?: {
    authConfigured?: boolean;
    configuredOwnerEmail?: string;
  }
): OwnerAuthorizationResult {
  const authConfigured = options?.authConfigured ?? isAuthConfigured();
  if (!authConfigured) {
    return {
      authorized: false,
      status: 503,
      error: "Authentication is not configured on the server yet.",
    };
  }

  if (!sessionEmail) {
    return {
      authorized: false,
      status: 401,
      error: "Sign in required.",
    };
  }

  const ownerEmail = options?.configuredOwnerEmail ?? process.env.OWNER_EMAIL;
  if (!isOwnerEmail(sessionEmail, ownerEmail)) {
    return {
      authorized: false,
      status: 403,
      error: "Forbidden: only the site owner can perform this action.",
    };
  }

  return {
    authorized: true,
    email: sessionEmail.trim().toLowerCase(),
  };
}
