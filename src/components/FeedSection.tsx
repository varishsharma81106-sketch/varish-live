"use client";

/* eslint-disable @next/next/no-img-element */

import { useRef, useState } from "react";
import { FeedPhotoGallery } from "@/components/FeedPhotoGallery";
import {
  isAllowedPhotoFile,
  preparePhotoForUpload,
} from "@/lib/clientPhoto";
import type { FeedPhoto, FeedPost } from "@/lib/db";
import { FEED_MAX_CHARS, FEED_MAX_PHOTOS } from "@/lib/feedValidation";

interface FeedSectionProps {
  initialItems: FeedPost[];
  initialTotal: number;
  initialHasMore: boolean;
  dbConfigured: boolean;
  photoStorageConfigured: boolean;
  dbError: string | null;
  isOwner: boolean;
}

interface EditablePhoto {
  key: string;
  previewUrl: string;
  photo: FeedPhoto | null;
  uploading: boolean;
  isNew: boolean;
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

function createEntryKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function releasePreview(entry: EditablePhoto): void {
  if (entry.previewUrl.startsWith("blob:")) {
    URL.revokeObjectURL(entry.previewUrl);
  }
}

function discardNewPhoto(entry: EditablePhoto): void {
  releasePreview(entry);
  if (entry.isNew && entry.photo) {
    void fetch(
      `/api/feed/photos?pathname=${encodeURIComponent(entry.photo.pathname)}`,
      { method: "DELETE" }
    ).catch(() => {});
  }
}

async function uploadPhotoFile(file: File): Promise<FeedPhoto> {
  const prepared = await preparePhotoForUpload(file);
  const formData = new FormData();
  formData.append("photo", prepared.blob, prepared.filename);

  let response: Response;
  try {
    response = await fetch("/api/feed/photos", {
      method: "POST",
      body: formData,
    });
  } catch {
    throw new Error("Network error while uploading photo.");
  }

  let data: { photo?: FeedPhoto; error?: string } = {};
  try {
    data = (await response.json()) as { photo?: FeedPhoto; error?: string };
  } catch {
    // Fall through to the generic error below.
  }

  if (!response.ok || !data.photo) {
    throw new Error(data.error ?? "Could not upload photo.");
  }
  return data.photo;
}

interface EditablePhotoGridProps {
  photos: EditablePhoto[];
  onRemove: (key: string) => void;
  removeDisabled: boolean;
}

function EditablePhotoGrid({
  photos,
  onRemove,
  removeDisabled,
}: EditablePhotoGridProps) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {photos.map((entry, index) => (
        <div
          key={entry.key}
          className="relative overflow-hidden rounded border border-[#2e2e2e] bg-[#0e0e0e]"
        >
          <div className="relative aspect-square">
            <img
              src={entry.previewUrl}
              alt={`Selected photo ${index + 1}`}
              className="h-full w-full object-cover"
            />
            {entry.uploading && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#0e0e0e]/80 font-mono text-[11px] text-[#ffb800]">
                Uploading...
              </div>
            )}
          </div>
          {!entry.uploading && (
            <button
              type="button"
              onClick={() => onRemove(entry.key)}
              disabled={removeDisabled}
              aria-label={`Remove photo ${index + 1}`}
              className="absolute right-1 top-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-[#2e2e2e] bg-[#0e0e0e] text-sm leading-none text-[#f2f2f2] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800] disabled:cursor-not-allowed disabled:opacity-50"
            >
              &times;
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

export function FeedSection({
  initialItems,
  initialTotal,
  initialHasMore,
  dbConfigured,
  photoStorageConfigured,
  dbError,
  isOwner,
}: FeedSectionProps) {
  const [items, setItems] = useState<FeedPost[]>(initialItems);
  const [total, setTotal] = useState<number>(initialTotal);
  const [hasMore, setHasMore] = useState<boolean>(initialHasMore);

  const [draft, setDraft] = useState("");
  const [draftPhotos, setDraftPhotos] = useState<EditablePhoto[]>([]);
  const [posting, setPosting] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [editPhotos, setEditPhotos] = useState<EditablePhoto[]>([]);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const composerFileInputRef = useRef<HTMLInputElement>(null);
  const editFileInputRef = useRef<HTMLInputElement>(null);

  const composerUploading = draftPhotos.some((photo) => photo.uploading);
  const editUploading = editPhotos.some((photo) => photo.uploading);

  async function queueUploads(
    files: File[],
    currentCount: number,
    setPhotos: React.Dispatch<React.SetStateAction<EditablePhoto[]>>
  ): Promise<void> {
    if (files.length === 0) {
      return;
    }

    const room = FEED_MAX_PHOTOS - currentCount;
    if (room <= 0) {
      setError(`Up to ${FEED_MAX_PHOTOS} photos are allowed per post.`);
      return;
    }

    const accepted = files.slice(0, room);
    if (files.length > accepted.length) {
      setError(
        `Up to ${FEED_MAX_PHOTOS} photos per post - extra files were skipped.`
      );
    }

    const allowed: File[] = [];
    let skippedInvalid = false;
    for (const file of accepted) {
      if (isAllowedPhotoFile(file)) {
        allowed.push(file);
      } else {
        skippedInvalid = true;
      }
    }
    if (skippedInvalid) {
      setError("Only JPG, PNG and WebP photos are allowed.");
    }
    if (allowed.length === 0) {
      return;
    }

    const queued = allowed.map((file) => ({
      file,
      entry: {
        key: createEntryKey(),
        previewUrl: URL.createObjectURL(file),
        photo: null,
        uploading: true,
        isNew: true,
      } satisfies EditablePhoto,
    }));

    setPhotos((prev) => [...prev, ...queued.map((item) => item.entry)]);

    for (const { file, entry } of queued) {
      try {
        const uploaded = await uploadPhotoFile(file);
        setPhotos((prev) =>
          prev.map((item) =>
            item.key === entry.key
              ? { ...item, photo: uploaded, uploading: false }
              : item
          )
        );
      } catch (err) {
        URL.revokeObjectURL(entry.previewUrl);
        setPhotos((prev) => prev.filter((item) => item.key !== entry.key));
        setError(
          err instanceof Error ? err.message : "Could not upload photo."
        );
      }
    }
  }

  function handleComposerFilesSelected(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const input = e.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = "";
    setError(null);
    setNotice(null);
    void queueUploads(files, draftPhotos.length, setDraftPhotos);
  }

  function handleEditFilesSelected(e: React.ChangeEvent<HTMLInputElement>) {
    if (editUploading) {
      return;
    }
    const input = e.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = "";
    setError(null);
    setNotice(null);
    void queueUploads(files, editPhotos.length, setEditPhotos);
  }

  function handleRemoveDraftPhoto(key: string) {
    const target = draftPhotos.find((entry) => entry.key === key);
    if (!target || target.uploading) {
      return;
    }
    discardNewPhoto(target);
    setDraftPhotos((prev) => prev.filter((entry) => entry.key !== key));
  }

  function handleRemoveEditPhoto(key: string) {
    const target = editPhotos.find((entry) => entry.key === key);
    if (!target || target.uploading) {
      return;
    }
    if (target.isNew) {
      discardNewPhoto(target);
    }
    setEditPhotos((prev) => prev.filter((entry) => entry.key !== key));
  }

  function startEditing(item: FeedPost) {
    if (editUploading) {
      return;
    }
    for (const entry of editPhotos) {
      discardNewPhoto(entry);
    }
    setEditingId(item.id);
    setEditDraft(item.content);
    setEditPhotos(
      item.photos.map((photo) => ({
        key: `existing-${photo.pathname}`,
        previewUrl: photo.url,
        photo,
        uploading: false,
        isNew: false,
      }))
    );
    setError(null);
    setNotice(null);
  }

  function cancelEditing() {
    if (editUploading) {
      return;
    }
    for (const entry of editPhotos) {
      discardNewPhoto(entry);
    }
    setEditingId(null);
    setEditDraft("");
    setEditPhotos([]);
  }

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    if (composerUploading) {
      return;
    }

    const photos = draftPhotos
      .filter(
        (entry): entry is EditablePhoto & { photo: FeedPhoto } =>
          entry.photo !== null
      )
      .map((entry) => entry.photo);

    if (!draft.trim() && photos.length === 0) {
      setError("Write something or add at least one photo.");
      return;
    }

    setPosting(true);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch("/api/feed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: draft, photos }),
      });
      const data = (await response.json()) as {
        item?: FeedPost;
        error?: string;
      };

      if (!response.ok || !data.item) {
        setError(data.error ?? "Could not publish post.");
        return;
      }

      for (const entry of draftPhotos) {
        releasePreview(entry);
      }
      setDraftPhotos([]);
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
    if (editUploading) {
      return;
    }

    const photos = editPhotos
      .filter(
        (entry): entry is EditablePhoto & { photo: FeedPhoto } =>
          entry.photo !== null
      )
      .map((entry) => entry.photo);

    if (!editDraft.trim() && photos.length === 0) {
      setError("Write something or keep at least one photo.");
      return;
    }

    setSavingId(id);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch(`/api/feed/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: editDraft, photos }),
      });
      const data = (await response.json()) as {
        item?: FeedPost;
        error?: string;
      };

      if (!response.ok || !data.item) {
        setError(data.error ?? "Could not update post.");
        return;
      }

      for (const entry of editPhotos) {
        releasePreview(entry);
      }
      setItems((prev) =>
        prev.map((post) => (post.id === id ? data.item! : post))
      );
      setEditingId(null);
      setEditDraft("");
      setEditPhotos([]);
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
        for (const entry of editPhotos) {
          discardNewPhoto(entry);
        }
        setEditingId(null);
        setEditDraft("");
        setEditPhotos([]);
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
    <section
      id="feed"
      aria-labelledby="feed-heading"
      className="rounded border border-[#2e2e2e] bg-[#1a1a1a] p-4 sm:p-6 space-y-4"
    >
      <div className="flex items-center justify-between gap-4 border-b border-[#2e2e2e] pb-3">
        <h2
          id="feed-heading"
          className="font-mono text-xs font-medium uppercase tracking-wider text-[#ffb800]"
        >
          Feed
        </h2>
        {dbConfigured && !dbError && (
          <span className="font-mono text-xs tabular-nums text-[#999999]">
            {total} {total === 1 ? "post" : "posts"}
          </span>
        )}
      </div>

      {isOwner && (
        <form
          onSubmit={handlePost}
          className="space-y-3 rounded border border-[#2e2e2e] bg-[#0e0e0e] p-3"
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
            placeholder="Write about your day or plans, or attach photos..."
            disabled={!dbConfigured || posting}
            className="w-full resize-y rounded border border-[#2e2e2e] bg-[#1a1a1a] px-3 py-2 text-sm leading-6 text-[#f2f2f2] placeholder-[#999999] disabled:opacity-50"
          />

          {draftPhotos.length > 0 && (
            <EditablePhotoGrid
              photos={draftPhotos}
              onRemove={handleRemoveDraftPhoto}
              removeDisabled={posting}
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs tabular-nums text-[#999999]">
                {draft.length} / {FEED_MAX_CHARS}
              </span>
              <input
                ref={composerFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={handleComposerFilesSelected}
                disabled={
                  !dbConfigured ||
                  !photoStorageConfigured ||
                  posting ||
                  composerUploading ||
                  draftPhotos.length >= FEED_MAX_PHOTOS
                }
              />
              <button
                type="button"
                onClick={() => composerFileInputRef.current?.click()}
                disabled={
                  !dbConfigured ||
                  !photoStorageConfigured ||
                  posting ||
                  composerUploading ||
                  draftPhotos.length >= FEED_MAX_PHOTOS
                }
                className="cursor-pointer rounded border border-[#2e2e2e] bg-[#0e0e0e] px-2.5 py-1 text-xs text-[#f2f2f2] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {composerUploading ? "Uploading..." : "Add photos"}
              </button>
              <span className="font-mono text-xs tabular-nums text-[#999999]">
                {draftPhotos.length} / {FEED_MAX_PHOTOS} photos
              </span>
            </div>
            <button
              type="submit"
              disabled={
                !dbConfigured ||
                posting ||
                composerUploading ||
                (!draft.trim() && draftPhotos.length === 0)
              }
              className="cursor-pointer rounded bg-[#ffb800] px-4 py-1.5 text-xs font-semibold text-[#0e0e0e] transition-colors duration-150 hover:bg-[#e5a600] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {posting ? "Posting..." : "Post"}
            </button>
          </div>

          {photoStorageConfigured ? (
            <p className="font-mono text-[11px] leading-5 text-[#999999]">
              JPG, PNG or WebP - up to {FEED_MAX_PHOTOS} photos, resized in
              your browser before upload so the post stays under 4 MB. Text is
              optional when photos are attached.
            </p>
          ) : (
            <p className="text-xs text-[#999999]">
              Photo uploads unavailable - add{" "}
              <code className="font-mono text-[#f2f2f2]">
                BLOB_READ_WRITE_TOKEN
              </code>{" "}
              in{" "}
              <code className="font-mono text-[#f2f2f2]">.env.local</code>.
            </p>
          )}
        </form>
      )}

      {notice && (
        <p role="status" className="text-xs text-[#22c55e]">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-[#ffb800]">
          {error}
        </p>
      )}

      {!dbConfigured ? (
        <p className="text-xs text-[#999999]">
          Feed unavailable - add <code className="font-mono text-[#f2f2f2]">DATABASE_URL</code> in{" "}
          <code className="font-mono text-[#f2f2f2]">.env.local</code>.
        </p>
      ) : dbError ? (
        <p className="text-xs text-[#ffb800]">Could not load feed: {dbError}</p>
      ) : items.length === 0 ? (
        <p className="text-xs text-[#999999]">No posts yet.</p>
      ) : (
        <div className="divide-y divide-[#2e2e2e]">
          {items.map((item) => {
            const isEditing = isOwner && editingId === item.id;

            return (
              <article key={item.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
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
                        disabled={editUploading}
                        onClick={() => startEditing(item)}
                        className="cursor-pointer rounded border border-[#2e2e2e] bg-[#0e0e0e] px-2 py-0.5 text-xs text-[#f2f2f2] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === item.id}
                        onClick={() => handleDelete(item.id)}
                        className="cursor-pointer rounded border border-[#2e2e2e] bg-[#0e0e0e] px-2 py-0.5 text-xs text-[#999999] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800] disabled:opacity-50"
                      >
                        {deletingId === item.id ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  )}
                </div>

                {isEditing ? (
                  <div className="space-y-3 pt-1">
                    <textarea
                      aria-label="Edit post text"
                      rows={3}
                      maxLength={FEED_MAX_CHARS}
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      placeholder="Write something (optional with photos)..."
                      disabled={savingId === item.id}
                      className="w-full resize-y rounded border border-[#2e2e2e] bg-[#0e0e0e] px-3 py-2 text-sm leading-6 text-[#f2f2f2] placeholder-[#999999] disabled:opacity-50"
                    />

                    {editPhotos.length > 0 && (
                      <EditablePhotoGrid
                        photos={editPhotos}
                        onRemove={handleRemoveEditPhoto}
                        removeDisabled={savingId === item.id}
                      />
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs tabular-nums text-[#999999]">
                          {editDraft.length} / {FEED_MAX_CHARS}
                        </span>
                        <input
                          ref={editFileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          className="hidden"
                          onChange={handleEditFilesSelected}
                          disabled={
                            savingId === item.id ||
                            editUploading ||
                            !photoStorageConfigured ||
                            editPhotos.length >= FEED_MAX_PHOTOS
                          }
                        />
                        <button
                          type="button"
                          onClick={() => editFileInputRef.current?.click()}
                          disabled={
                            savingId === item.id ||
                            editUploading ||
                            !photoStorageConfigured ||
                            editPhotos.length >= FEED_MAX_PHOTOS
                          }
                          className="cursor-pointer rounded border border-[#2e2e2e] bg-[#0e0e0e] px-2.5 py-1 text-xs text-[#f2f2f2] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {editUploading ? "Uploading..." : "Add photos"}
                        </button>
                        <span className="font-mono text-xs tabular-nums text-[#999999]">
                          {editPhotos.length} / {FEED_MAX_PHOTOS} photos
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={
                            savingId === item.id ||
                            editUploading ||
                            (!editDraft.trim() && editPhotos.length === 0)
                          }
                          onClick={() => handleSaveEdit(item.id)}
                          className="cursor-pointer rounded bg-[#ffb800] px-3 py-1 text-xs font-semibold text-[#0e0e0e] transition-colors duration-150 hover:bg-[#e5a600] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {savingId === item.id ? "Saving..." : "Save"}
                        </button>
                        <button
                          type="button"
                          disabled={savingId === item.id || editUploading}
                          onClick={cancelEditing}
                          className="cursor-pointer rounded border border-[#2e2e2e] bg-[#0e0e0e] px-3 py-1 text-xs text-[#999999] transition-colors duration-150 hover:text-[#f2f2f2] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>

                    {!photoStorageConfigured && (
                      <p className="text-xs text-[#999999]">
                        Adding photos is unavailable - add{" "}
                        <code className="font-mono text-[#f2f2f2]">
                          BLOB_READ_WRITE_TOKEN
                        </code>{" "}
                        in{" "}
                        <code className="font-mono text-[#f2f2f2]">
                          .env.local
                        </code>
                        .
                      </p>
                    )}
                  </div>
                ) : (
                  <>
                    {item.content && (
                      <p className="whitespace-pre-wrap break-words text-sm leading-6 text-[#f2f2f2]">
                        {item.content}
                      </p>
                    )}
                    {item.photos.length > 0 && (
                      <FeedPhotoGallery
                        photos={item.photos}
                        altPrefix={
                          item.content
                            ? item.content.slice(0, 100)
                            : "Feed post"
                        }
                      />
                    )}
                  </>
                )}
              </article>
            );
          })}

          {hasMore && (
            <div className="pt-3">
              <button
                type="button"
                disabled={loadingMore}
                onClick={handleLoadMore}
                className="w-full cursor-pointer rounded border border-[#2e2e2e] bg-[#0e0e0e] px-4 py-2 text-xs font-medium text-[#f2f2f2] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800] disabled:opacity-50"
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
