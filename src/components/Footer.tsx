import { signIn, signOut, type OwnerViewerState } from "@/auth";
import { SITE_PROFILE } from "@/lib/siteConfig";

interface FooterProps {
  viewer: OwnerViewerState;
}

export function Footer({ viewer }: FooterProps) {
  async function handleSignIn() {
    "use server";
    await signIn("google");
  }

  async function handleSignOut() {
    "use server";
    await signOut();
  }

  return (
    <footer className="mt-auto border-t border-[#2e2e2e] bg-[#0e0e0e]">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-[#999999] sm:px-6">
        <p>
          {SITE_PROFILE.name} · {SITE_PROFILE.education}
        </p>

        <div className="flex items-center gap-4">
          {!viewer.authConfigured ? (
            <span>Owner login pending setup</span>
          ) : viewer.isOwner ? (
            <div className="flex items-center gap-3">
              <span className="text-[#22c55e]">Signed in as owner</span>
              <form action={handleSignOut}>
                <button
                  type="submit"
                  className="cursor-pointer rounded border border-[#2e2e2e] bg-[#1a1a1a] px-2.5 py-1 text-xs text-[#f2f2f2] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800]"
                >
                  Sign out
                </button>
              </form>
            </div>
          ) : (
            <form action={handleSignIn}>
              <button
                type="submit"
                className="cursor-pointer rounded border border-[#2e2e2e] bg-[#1a1a1a] px-2.5 py-1 text-xs text-[#999999] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800]"
              >
                Owner sign in
              </button>
            </form>
          )}
        </div>
      </div>
    </footer>
  );
}
