"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FaLinkedin } from "react-icons/fa6";
import { LinkedInHint } from "@/components/LinkedInHint";
import type { LinkedInPostItem } from "@/lib/db";
import { SITE_PROFILE } from "@/lib/siteConfig";

interface LinkedInSectionProps {
  posts: LinkedInPostItem[];
  dbConfigured: boolean;
  dbError: string | null;
  isOwner: boolean;
}

export function LinkedInSection({
  posts,
  dbConfigured,
  dbError,
  isOwner,
}: LinkedInSectionProps) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);
  const [embedInput, setEmbedInput] = useState("");
  const [caption, setCaption] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch("/api/linkedin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ embedInput, caption }),
      });
      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(data.error ?? "Could not add LinkedIn embed.");
        return;
      }

      setEmbedInput("");
      setCaption("");
      setShowForm(false);
      setSuccess("LinkedIn post added.");
      router.refresh();
    } catch {
      setError("Network error while saving LinkedIn embed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: number) {
    setDeletingId(id);
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch(`/api/linkedin/${id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Could not delete LinkedIn post.");
        return;
      }
      router.refresh();
    } catch {
      setError("Network error while removing LinkedIn post.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section
      id="linkedin"
      aria-labelledby="linkedin-heading"
      className="scroll-mt-6 rounded border border-[#2e2e2e] bg-[#1a1a1a] p-4 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2e2e2e] pb-3">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <h2
            id="linkedin-heading"
            className="font-mono text-xs font-medium uppercase tracking-wider text-[#ffb800]"
          >
            LinkedIn
          </h2>
          <LinkedInHint />
        </div>

        {isOwner && (
          <button
            type="button"
            onClick={() => {
              setShowForm((prev) => !prev);
              setError(null);
              setSuccess(null);
            }}
            className="cursor-pointer rounded border border-[#2e2e2e] bg-[#0e0e0e] px-2.5 py-1 text-xs font-medium text-[#f2f2f2] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800]"
          >
            {showForm ? "Close" : "Add embed"}
          </button>
        )}
      </div>

      {/* LinkedIn profile summary + View profile button (no iframe of profile page) */}
      <div className="flex flex-col justify-between gap-3 rounded border border-[#2e2e2e] bg-[#0e0e0e] p-4 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <p className="text-sm font-semibold text-[#f2f2f2]">
            {SITE_PROFILE.name}
          </p>
          <p className="text-xs leading-5 text-[#f2f2f2]">
            {SITE_PROFILE.intro}
          </p>
          <p className="font-mono text-xs text-[#999999]">
            {SITE_PROFILE.education}
          </p>
        </div>

        <a
          href={SITE_PROFILE.linkedinUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded bg-[#ffb800] px-3.5 py-2 text-xs font-semibold text-[#0e0e0e] transition-colors duration-150 hover:bg-[#e5a600]"
        >
          <FaLinkedin aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span>View profile</span>
        </a>
      </div>

      {isOwner && showForm && (
        <form
          onSubmit={handleAdd}
          className="space-y-3 rounded border border-[#2e2e2e] bg-[#0e0e0e] p-4"
        >
          <div className="space-y-1">
            <label
              htmlFor="linkedin-embed-input"
              className="block text-xs font-medium text-[#f2f2f2]"
            >
              Paste LinkedIn embed code
            </label>
            <textarea
              id="linkedin-embed-input"
              rows={3}
              value={embedInput}
              onChange={(e) => setEmbedInput(e.target.value)}
              placeholder='<iframe src="https://www.linkedin.com/embed/feed/update/urn:li:share:..." ...></iframe>'
              className="w-full rounded border border-[#2e2e2e] bg-[#1a1a1a] px-3 py-2 font-mono text-xs text-[#f2f2f2] placeholder-[#999999]"
              required
            />
            <p className="text-xs text-[#999999]">
              Only{" "}
              <code className="font-mono text-[#f2f2f2]">
                https://www.linkedin.com/embed/...
              </code>{" "}
              links are accepted; any other HTML is discarded.
            </p>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="linkedin-caption-input"
              className="block text-xs font-medium text-[#f2f2f2]"
            >
              Short note (optional)
            </label>
            <input
              id="linkedin-caption-input"
              type="text"
              maxLength={240}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Optional caption"
              className="w-full rounded border border-[#2e2e2e] bg-[#1a1a1a] px-3 py-2 text-sm text-[#f2f2f2] placeholder-[#999999]"
            />
          </div>

          {error && <p className="text-xs text-[#ffb800]">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="cursor-pointer rounded bg-[#ffb800] px-3 py-1.5 text-xs font-semibold text-[#0e0e0e] transition-colors duration-150 hover:bg-[#e5a600] disabled:opacity-60"
          >
            {submitting ? "Adding..." : "Save embed"}
          </button>
        </form>
      )}

      {success && <p className="text-xs text-[#22c55e]">{success}</p>}
      {error && !showForm && <p className="text-xs text-[#ffb800]">{error}</p>}

      {!dbConfigured ? (
        <p className="text-xs text-[#999999]">
          Embedded posts unavailable — add{" "}
          <code className="font-mono text-[#f2f2f2]">DATABASE_URL</code> in{" "}
          <code className="font-mono text-[#f2f2f2]">.env.local</code>.
        </p>
      ) : dbError ? (
        <p className="text-xs text-[#ffb800]">
          Could not load LinkedIn posts: {dbError}
        </p>
      ) : posts.length === 0 ? (
        <p className="text-xs text-[#999999]">
          No LinkedIn posts embedded yet.
        </p>
      ) : (
        <div className="space-y-4">
          {posts.map((item) => (
            <article
              key={item.id}
              className="overflow-hidden rounded border border-[#2e2e2e] bg-[#0e0e0e] p-3 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs text-[#999999]">
                  {item.createdAt.slice(0, 10)}
                </span>
                {isOwner && (
                  <button
                    type="button"
                    disabled={deletingId === item.id}
                    onClick={() => handleDelete(item.id)}
                    className="cursor-pointer rounded border border-[#2e2e2e] bg-[#1a1a1a] px-2 py-0.5 text-xs text-[#999999] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800] disabled:opacity-60"
                  >
                    {deletingId === item.id ? "Removing..." : "Remove"}
                  </button>
                )}
              </div>

              {item.caption && (
                <p className="text-sm text-[#f2f2f2]">{item.caption}</p>
              )}

              <div className="w-full overflow-hidden rounded border border-[#2e2e2e] bg-[#0e0e0e]">
                <iframe
                  src={item.embedUrl}
                  title={item.caption || `LinkedIn post ${item.id}`}
                  sandbox="allow-scripts allow-same-origin allow-popups"
                  loading="lazy"
                  className="h-[420px] w-full border-0"
                />
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
