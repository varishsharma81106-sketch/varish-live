"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SITE_PROFILE } from "@/lib/siteConfig";

const NAV_LINKS = [
  { label: "Home", href: "/" },
  { label: "Feed", href: "/feed" },
  { label: "Me", href: "/me" },
] as const;

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Navbar() {
  const pathname = usePathname();

  return (
    <header className="border-b border-[#2e2e2e] bg-[#0e0e0e]">
      <nav
        aria-label="Primary navigation"
        className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6"
      >
        <Link
          href="/"
          className="whitespace-nowrap text-sm font-semibold tracking-tight text-[#f2f2f2] transition-colors duration-150 hover:text-[#ffb800] sm:text-base"
        >
          {SITE_PROFILE.name}
        </Link>

        <div className="flex items-center gap-4 sm:gap-6">
          {NAV_LINKS.map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`whitespace-nowrap text-sm font-medium transition-colors duration-150 hover:text-[#ffb800] ${
                  active ? "text-[#ffb800]" : "text-[#999999]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
