"use client";

import { useEffect, useState } from "react";
import {
  FileText, Download, LoaderCircle
} from "lucide-react";

import type { Message } from "../../types";
import { fetchAttachment } from "../../lib/attachments";

export default function AttachmentView({
  message,
  onError
}: {
  message: Message;
  onError: (message: string) => void;
}) {
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (message.message_type !== "image") return;

    const controller = new AbortController();
    let url = "";

    fetchAttachment(message.id, controller.signal)
      .then(blob => {
        if (controller.signal.aborted) return;

        url = URL.createObjectURL(blob);
        setPreview(url);
      })
      .catch(() => {});

    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [message.id, message.message_type]);

  async function download() {
    setBusy(true);

    try {
      const blob = await fetchAttachment(message.id);
      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = message.content;

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);

    } catch (error) {
      onError(error instanceof Error
        ? error.message : "Download failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="attachment-card">

      {preview && (
        <img
          className="attachment-image"
          src={preview}
          alt={message.content}
        />
      )}

      <div className="attachment-file">

        {!preview && (
          <div className="attachment-icon">
            <FileText size={25} />
          </div>
        )}

        <div className="attachment-name">
          <strong>{message.content}</strong>
          <small>Download file</small>
        </div>

        <button
          className="attachment-download"
          onClick={download}
          disabled={busy}
          title="Download attachment"
        >
          {busy
            ? <LoaderCircle className="spin" size={20} />
            : <Download size={20} />}
        </button>

      </div>
    </div>
  );
}
