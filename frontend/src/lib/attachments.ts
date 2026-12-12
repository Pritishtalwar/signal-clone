import { API_URL, getToken } from "./api";
import type { Message } from "../types";

function authHeaders() {
  return {
    Authorization: `Bearer ${getToken() || ""}`
  };
}

export async function uploadAttachment(
  conversationId: number,
  file: File
): Promise<Message> {

  if (file.size > 8 * 1024 * 1024) {
    throw new Error("Maximum file size is 8 MB");
  }

  const form = new FormData();
  form.append("file", file);

  const response = await fetch(
    `${API_URL}/attachments/${conversationId}`,
    {
      method: "POST",
      headers: authHeaders(),
      body: form
    }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));

    throw new Error(
      error.detail || "Unable to upload attachment"
    );
  }

  return response.json();
}

export async function fetchAttachment(
  messageId: number,
  signal?: AbortSignal
): Promise<Blob> {

  const response = await fetch(
    `${API_URL}/attachments/${messageId}`,
    {
      headers: authHeaders(),
      cache: "no-store",
      signal
    }
  );

  if (!response.ok) {
    throw new Error("Unable to download attachment");
  }

  return response.blob();
}
