import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Silkscreen } from "next/font/google";
import { getViewerState } from "@/auth";
import { FallingBlocks } from "@/components/FallingBlocks";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { SITE_PROFILE } from "@/lib/siteConfig";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

const silkscreen = Silkscreen({
  weight: "700",
  variable: "--font-silkscreen",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: `${SITE_PROFILE.name} — AI & CS Portfolio`,
  description: SITE_PROFILE.intro,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const viewer = await getViewerState();

  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} ${silkscreen.variable} h-full antialiased`}
    >
      {/* No background here on purpose: <html> paints the page background so
          the fixed FallingBlocks canvas (-z-10) stays visible beneath content. */}
      <body className="flex min-h-full flex-col font-sans text-[#f2f2f2]">
        {/* One fixed ambient canvas behind every page (Home, Feed, Me). */}
        <FallingBlocks className="fixed inset-0 -z-10 h-full w-full" />
        <Navbar />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
        <Footer viewer={viewer} />
      </body>
    </html>
  );
}
