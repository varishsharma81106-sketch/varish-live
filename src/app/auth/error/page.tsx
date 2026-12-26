import Link from "next/link";

interface AuthErrorPageProps {
  searchParams: Promise<{ error?: string }>;
}

export default async function AuthErrorPage({ searchParams }: AuthErrorPageProps) {
  const { error } = await searchParams;

  const isAccessDenied = error === "AccessDenied";

  return (
    <div className="mx-auto max-w-xl rounded border border-[#2e2e2e] bg-[#1a1a1a] p-6 space-y-4">
      <p className="font-mono text-xs uppercase tracking-wider text-[#ffb800]">
        Authentication
      </p>
      <h1 className="text-xl font-semibold text-[#f2f2f2]">
        {isAccessDenied
          ? "Only the site owner can sign in."
          : "Sign-in could not be completed."}
      </h1>
      <p className="text-sm leading-6 text-[#999999]">
        {isAccessDenied
          ? "This Google account does not match OWNER_EMAIL. Everyone can still read posts and view progress without signing in."
          : "Check that AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET, AUTH_SECRET, and OWNER_EMAIL are set properly."}
      </p>
      <div>
        <Link
          href="/"
          className="inline-block rounded border border-[#2e2e2e] bg-[#0e0e0e] px-4 py-2 text-sm font-medium text-[#f2f2f2] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800]"
        >
          Back to Home
        </Link>
      </div>
    </div>
  );
}
