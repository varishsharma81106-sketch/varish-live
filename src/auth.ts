import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import {
  authorizeOwnerEmail,
  isAuthConfigured,
  isOwnerEmail,
  type OwnerAuthorizationResult,
} from "@/lib/owner";

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  secret: process.env.AUTH_SECRET || undefined,
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID ?? "",
      clientSecret: process.env.AUTH_GOOGLE_SECRET ?? "",
    }),
  ],
  pages: {
    error: "/auth/error",
  },
  callbacks: {
    signIn({ user, profile }) {
      const candidateEmail =
        user?.email ??
        (profile && typeof profile.email === "string" ? profile.email : null);
      const emailVerified =
        profile && "email_verified" in profile
          ? Boolean(profile.email_verified)
          : true;

      return emailVerified && isOwnerEmail(candidateEmail);
    },
    session({ session }) {
      if (session.user) {
        session.user.isOwner = isOwnerEmail(session.user.email);
      }
      return session;
    },
  },
});

export interface OwnerViewerState {
  authConfigured: boolean;
  isSignedIn: boolean;
  isOwner: boolean;
  email: string | null;
}

export async function getViewerState(): Promise<OwnerViewerState> {
  const configured = isAuthConfigured();
  if (!configured) {
    return {
      authConfigured: false,
      isSignedIn: false,
      isOwner: false,
      email: null,
    };
  }

  try {
    const session = await auth();
    const email = session?.user?.email ?? null;
    return {
      authConfigured: true,
      isSignedIn: Boolean(email),
      isOwner: isOwnerEmail(email),
      email,
    };
  } catch {
    return {
      authConfigured: true,
      isSignedIn: false,
      isOwner: false,
      email: null,
    };
  }
}

export async function requireOwnerOnServer(): Promise<OwnerAuthorizationResult> {
  if (!isAuthConfigured()) {
    return authorizeOwnerEmail(null, { authConfigured: false });
  }

  try {
    const session = await auth();
    return authorizeOwnerEmail(session?.user?.email, { authConfigured: true });
  } catch {
    return authorizeOwnerEmail(null, { authConfigured: true });
  }
}
