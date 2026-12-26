"use client";

import { useState } from "react";
import type { FeedPost } from "@/lib/db";
import { FEED_MAX_CHARS } from "@/lib/feedValidation";

interface FeedSectionProps {
  initialItems: FeedPost[];
  initialTotal: number;
  initialHasMore: boolean;
  dbConfigured: boolean;
  dbError: string | null;
  isOwner: boolean;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("en-IN", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function FeedSection({
  initialItems,
  initialTotal,
  initialHasMore,
  dbConfigured,
  dbError,
  isOwner,
}: FeedSectionProps) {
  const [items, setItems] = useState<FeedPost[]>(initialItems);
  const [total, setTotal] = useState<number>(initialTotal);
  const [hasMore, setHasMore] = useState<boolean>(initialHasMore);

  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [savingId, setSavingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    setPosting(true);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch("/api/feed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: draft }),
      });
      const data = (await response.json()) as {
        item?: FeedPost;
        error?: string;
      };

      if (!response.ok || !data.item) {
        setError(data.error ?? "Could not publish post.");
        return;
      }

      setItems((prev) => [data.item!, ...prev]);
      setTotal((prev) => prev + 1);
      setDraft("");
      setNotice("Posted.");
    } catch {
      setError("Network error while posting.");
    } finally {
      setPosting(false);
    }
  }

  async function handleSaveEdit(id: number) {
    setSavingId(id);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch(`/api/feed/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: editDraft }),
      });
      const data = (await response.json()) as {
        item?: FeedPost;
        error?: string;
      };

      if (!response.ok || !data.item) {
        setError(data.error ?? "Could not update post.");
        return;
      }

      setItems((prev) =>
        prev.map((post) => (post.id === id ? data.item! : post))
      );
      setEditingId(null);
      setEditDraft("");
      setNotice("Updated.");
    } catch {
      setError("Network error while updating.");
    } finally {
      setSavingId(null);
    }
  }

  async function handleDelete(id: number) {
    setDeletingId(id);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch(`/api/feed/${id}`, { method: "DELETE" });
      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(data.error ?? "Could not delete post.");
        return;
      }

      setItems((prev) => prev.filter((post) => post.id !== id));
      setTotal((prev) => Math.max(0, prev - 1));
      if (editingId === id) {
        setEditingId(null);
        setEditDraft("");
      }
      setNotice("Deleted.");
    } catch {
      setError("Network error while deleting.");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleLoadMore() {
    setLoadingMore(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/feed?offset=${items.length}&limit=10`
      );
      const data = (await response.json()) as {
        items?: FeedPost[];
        total?: number;
        hasMore?: boolean;
        error?: string;
      };

      if (!response.ok) {
        setError(data.error ?? "Could not load more posts.");
        return;
      }

      const nextItems = data.items ?? [];
      setItems((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const merged = [...prev];
        for (const item of nextItems) {
          if (!seen.has(item.id)) {
            merged.push(item);
          }
        }
        return merged;
      });
      if (typeof data.total === "number") {
        setTotal(data.total);
      }
      setHasMore(Boolean(data.hasMore));
    } catch {
      setError("Network error while loading more posts.");
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <section id="feed" aria-labelledby="feed-heading" className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h2
          id="feed-heading"
          className="font-mono text-xs font-medium uppercase tracking-wider text-[#ffb800]"
        >
          Feed
        </h2>
        {dbConfigured && !dbError && (
          <span className="font-mono text-xs tabular-nums text-[#999999]">
            {total} {total === 1 ? "note" : "notes"}
          </span>
        )}
      </div>

      {isOwner && (
        <form
          onSubmit={handlePost}
          className="space-y-3 rounded border border-[#2e2e2e] bg-[#1a1a1a] p-4"
        >
          <label htmlFor="feed-compose" className="sr-only">
            Write a short update about your day or plans
          </label>
          <textarea
            id="feed-compose"
            rows={3}
            maxLength={FEED_MAX_CHARS}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write about your day or plans (500 characters max)..."
            disabled={!dbConfigured || posting}
            className="w-full resize-y rounded border border-[#2e2e2e] bg-[#0e0e0e] px-3 py-2 text-sm leading-6 text-[#f2f2f2] placeholder-[#999999] disabled:opacity-50"
            required
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-xs tabular-nums text-[#999999]">
              {draft.length} / {FEED_MAX_CHARS}
            </span>
            <button
              type="submit"
              disabled={!dbConfigured || posting || !draft.trim()}
              className="cursor-pointer rounded bg-[#ffb800] px-4 py-1.5 text-xs font-semibold text-[#0e0e0e] transition-colors duration-150 hover:bg-[#e5a600] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {posting ? "Posting..." : "Post"}
            </button>
          </div>
        </form>
      )}

      {notice && <p className="text-xs text-[#22c55e]">{notice}</p>}
      {error && <p className="text-xs text-[#ffb800]">{error}</p>}

      {!dbConfigured ? (
        <div className="rounded border border-[#2e2e2e] bg-[#1a1a1a] p-4">
          <p className="text-sm text-[#999999]">
            Connect TiDB Cloud (
            <code className="font-mono text-xs text-[#f2f2f2]">DATABASE_URL</code>
            ) to post and view your feed.
          </p>
        </div>
      ) : dbError ? (
        <div className="rounded border border-[#2e2e2e] bg-[#1a1a1a] p-4">
          <p className="text-sm text-[#ffb800]">
            Could not load feed: {dbError}
          </p>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded border border-[#2e2e2e] bg-[#1a1a1a] p-4">
          <p className="text-sm text-[#999999]">No updates posted yet.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const isEditing = isOwner && editingId === item.id;

            return (
              <article
                key={item.id}
                className="rounded border border-[#2e2e2e] bg-[#1a1a1a] p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <time
                    dateTime={item.createdAt}
                    suppressHydrationWarning
                    className="font-mono text-xs tabular-nums text-[#999999]"
                  >
                    {formatDateTime(item.createdAt)}
                  </time>

                  {isOwner && !isEditing && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(item.id);
                          setEditDraft(item.content);
                          setError(null);
                          setNotice(null);
                        }}
                        className="cursor-pointer rounded border border-[#2e2e2e] bg-[#0e0e0e] px-2.5 py-1 text-xs text-[#f2f2f2] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === item.id}
                        onClick={() => handleDelete(item.id)}
                        className="cursor-pointer rounded border border-[#2e2e2e] bg-[#0e0e0e] px-2.5 py-1 text-xs text-[#999999] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800] disabled:opacity-50"
                      >
                        {deletingId === item.id ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  )}
                </div>

                {isEditing ? (
                  <div className="space-y-2 pt-1">
                    <textarea
                      rows={3}
                      maxLength={FEED_MAX_CHARS}
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="w-full resize-y rounded border border-[#2e2e2e] bg-[#0e0e0e] px-3 py-2 text-sm leading-6 text-[#f2f2f2]"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs tabular-nums text-[#999999]">
                        {editDraft.length} / {FEED_MAX_CHARS}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={savingId === item.id || !editDraft.trim()}
                          onClick={() => handleSaveEdit(item.id)}
                          className="cursor-pointer rounded bg-[#ffb800] px-3 py-1 text-xs font-semibold text-[#0e0e0e] transition-colors duration-150 hover:bg-[#e5a600] disabled:opacity-50"
                        >
                          {savingId === item.id ? "Saving..." : "Save"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditDraft("");
                          }}
                          className="cursor-pointer rounded border border-[#2e2e2e] bg-[#0e0e0e] px-3 py-1 text-xs text-[#999999] transition-colors duration-150 hover:text-[#f2f2f2]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap break-words text-sm leading-6 text-[#f2f2f2]">
                    {item.content}
                  </p>
                )}
              </article>
            );
          })}

          {hasMore && (
            <div className="pt-1">
              <button
                type="button"
                disabled={loadingMore}
                onClick={handleLoadMore}
                className="w-full cursor-pointer rounded border border-[#2e2e2e] bg-[#1a1a1a] px-4 py-2 text-xs font-medium text-[#f2f2f2] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800] disabled:opacity-50"
              >
                {loadingMore ? "Loading..." : "Load more"}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
