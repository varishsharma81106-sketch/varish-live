import Link from "next/link";
import { SITE_PROFILE } from "@/lib/siteConfig";

const SECTION_LINKS = [
  { label: "Feed", href: "/#feed" },
  { label: "GitHub", href: "/#github" },
  { label: "LeetCode", href: "/#leetcode" },
  { label: "LinkedIn", href: "/#linkedin" },
] as const;

export function Navbar() {
  return (
    <header className="border-b border-[#2e2e2e] bg-[#0e0e0e]">
      <nav
        aria-label="Primary navigation"
        className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-4 px-4 sm:px-6"
      >
        <Link
          href="/"
          className="whitespace-nowrap text-sm font-semibold tracking-tight text-[#f2f2f2] transition-colors duration-150 hover:text-[#ffb800] sm:text-base"
        >
          {SITE_PROFILE.name}
        </Link>

        <div className="flex items-center gap-3 sm:gap-6">
          {SECTION_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="whitespace-nowrap text-xs font-medium text-[#999999] transition-colors duration-150 hover:text-[#ffb800] sm:text-sm"
            >
              {item.label}
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}
