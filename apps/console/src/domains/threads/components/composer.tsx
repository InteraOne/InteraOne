import { useEffect, useRef, useState } from "react";
import type { ClipboardEvent, KeyboardEvent, ReactNode } from "react";
import { Paperclip, X } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { Loader } from "@/shared/ui/loader";
import { threadsApi } from "../api/threads.api";

type AttachedFile = {
  key: string;
  name: string;
  previewUrl?: string;
};

const IMAGE_MIME_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

function isImageFile(file: File) {
  return (
    file.type.startsWith("image/") ||
    /\.(png|jpe?g|webp|gif)$/i.test(file.name)
  );
}

export function Composer({
  base,
  token,
  focusKey,
  reply = false,
  action,
  replyContext,
  placeholder,
}: {
  base: string;
  token: string;
  focusKey?: string;
  reply?: boolean;
  action?: ReactNode;
  replyContext?: ReactNode;
  placeholder?: string;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<AttachedFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const previewUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    if (focusKey) input.current?.focus();
  }, [focusKey]);

  useEffect(() => {
    return () => {
      for (const url of previewUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  async function uploadFiles(incoming: File[]) {
    if (!incoming.length) return;
    const remainingSlots = Math.max(0, 5 - files.length);
    if (remainingSlots === 0) {
      setError("You can attach up to 5 files per message.");
      return;
    }

    const batch = incoming.slice(0, remainingSlots);
    setUploading(true);
    setError("");

    try {
      for (const file of batch) {
        const mimeType = file.type || "application/zip";
        const ext = IMAGE_MIME_EXT[mimeType];
        const fileName =
          file.name && file.name !== "image.png"
            ? file.name
            : ext
              ? `pasted-image-${Date.now()}.${ext}`
              : file.name || `attachment-${Date.now()}`;

        const uploaded = await threadsApi.requestAttachmentUpload(base, token, {
          fileName,
          mimeType,
          size: file.size,
        });
        const result = await fetch(uploaded.uploadUrl, {
          method: "PUT",
          body: file,
          headers: { "Content-Type": mimeType },
        });
        if (!result.ok) throw new Error("Upload failed. Try again.");

        let previewUrl: string | undefined;
        if (isImageFile(file)) {
          previewUrl = URL.createObjectURL(file);
          previewUrlsRef.current.push(previewUrl);
        }

        setFiles((previous) => [
          ...previous,
          { key: uploaded.key, name: uploaded.name, previewUrl },
        ]);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  function removeFile(target: AttachedFile) {
    if (target.previewUrl) {
      URL.revokeObjectURL(target.previewUrl);
      previewUrlsRef.current = previewUrlsRef.current.filter(
        (url) => url !== target.previewUrl,
      );
    }
    setFiles((previous) => previous.filter((item) => item.key !== target.key));
  }

  function handlePaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const items = Array.from(e.clipboardData?.items ?? []);
    const pastedImages: File[] = [];
    for (const item of items) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) pastedImages.push(file);
      }
    }

    if (!pastedImages.length && e.clipboardData?.files?.length) {
      for (const file of Array.from(e.clipboardData.files)) {
        if (file.type.startsWith("image/")) pastedImages.push(file);
      }
    }

    if (!pastedImages.length) return;

    if (!e.clipboardData?.getData("text/plain")) {
      e.preventDefault();
    }
    void uploadFiles(pastedImages);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      (e.metaKey || e.ctrlKey) &&
      e.key === "Enter" &&
      (text.trim() || (reply && files.length > 0))
    ) {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
    }
  }

  const imageFiles = files.filter((file) => Boolean(file.previewUrl));
  const otherFiles = files.filter((file) => !file.previewUrl);

  return (
    <div className="overflow-hidden rounded-[12px] border border-border bg-background/80 transition-all hover:border-foreground/25 focus-within:border-primary focus-within:bg-card focus-within:ring-2 focus-within:ring-primary/15 dark:border-white/[0.14] dark:bg-white/[0.04] dark:hover:border-white/[0.24] dark:focus-within:border-primary dark:focus-within:bg-white/[0.06]">
      {replyContext}

      <label className="block">
        <span className="sr-only">Message</span>
        <textarea
          ref={input}
          name="text"
          required={!reply || files.length === 0}
          maxLength={12000}
          value={text}
          onPaste={handlePaste}
          onKeyDown={handleKeyDown}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            placeholder ??
            (reply
              ? "Write a reply or paste an image…"
              : "Write the details or paste an image…")
          }
          className={cn(
            "block w-full resize-y bg-transparent px-4 pt-4 pb-2.5 text-[15px] leading-relaxed text-foreground placeholder:text-muted-foreground outline-none",
            reply ? "min-h-[100px]" : "min-h-[144px]",
          )}
        />
      </label>

      {imageFiles.length > 0 && (
        <div className="flex flex-wrap gap-2.5 px-4 pb-3">
          {imageFiles.map((file) => (
            <div
              key={file.key}
              className="group relative overflow-hidden rounded-[9px] border border-border bg-muted/30"
            >
              <a
                href={file.previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block"
                title={`Open ${file.name}`}
              >
                <img
                  src={file.previewUrl}
                  alt={file.name}
                  className="h-20 w-24 object-cover transition-opacity hover:opacity-90"
                />
              </a>
              <input type="hidden" name="attachments" value={file.key} />
              <button
                type="button"
                aria-label={`Remove ${file.name}`}
                onClick={() => removeFile(file)}
                className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-black/70 text-white transition-opacity hover:bg-black cursor-pointer"
              >
                <X className="size-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {otherFiles.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-3.5 pb-2.5">
          {otherFiles.map((file) => (
            <div
              key={file.key}
              className="inline-flex max-w-full items-center gap-1.5 rounded-[7px] border border-border bg-muted/60 px-2.5 py-1 text-[12px] text-foreground"
            >
              <Paperclip className="size-3 shrink-0 text-muted-foreground" />
              <span className="max-w-[200px] truncate">{file.name}</span>
              <input type="hidden" name="attachments" value={file.key} />
              <button
                type="button"
                aria-label={`Remove ${file.name}`}
                onClick={() => removeFile(file)}
                className="grid size-4 place-items-center rounded-[4px] text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
              >
                <X className="size-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1">
        <div className="flex items-center gap-2">
          <label
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-[7px] px-2.5 text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer",
              (uploading || files.length >= 5) &&
                "pointer-events-none opacity-40",
            )}
            title="Attach file or paste an image (max 5, 10 MB each)"
          >
            {uploading ? (
              <Loader size="sm" />
            ) : (
              <Paperclip className="size-3.5" />
            )}
            <span>{uploading ? "Uploading…" : "Attach"}</span>
            <input
              type="file"
              multiple
              className="sr-only"
              disabled={uploading || files.length >= 5}
              accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.zip"
              onChange={(e) => {
                const selected = Array.from(e.target.files ?? []);
                e.target.value = "";
                void uploadFiles(selected);
              }}
            />
          </label>
          {files.length > 0 && (
            <span className="text-[12px] tabular-nums text-muted-foreground">
              {files.length}/5
            </span>
          )}
        </div>

        {reply && <div className="ml-auto flex items-center gap-2">{action}</div>}
      </div>

      {uploading && (
        <input
          className="sr-only"
          required
          value=""
          readOnly
          aria-label="Wait for upload to finish"
        />
      )}

      {error && (
        <p
          role="alert"
          className="border-t border-destructive/20 bg-destructive/5 px-4 py-2 text-[12.5px] text-destructive"
        >
          {error}
        </p>
      )}
    </div>
  );
}
