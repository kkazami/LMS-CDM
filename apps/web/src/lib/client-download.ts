"use client";

/**
 * Downloads an authenticated same-origin API file. Uses fetch (so the session
 * cookie and error messages are kept, also inside the Electron desktop shell)
 * and saves through the desktop bridge for text files when available.
 */
export async function downloadApiFile(url: string, fallbackName: string): Promise<{ fileName: string; savedTo?: string }> {
  const res = await fetch(url, { credentials: "same-origin", cache: "no-store" });
  if (!res.ok) {
    let message = `Download failed (${res.status}).`;
    try {
      const body = await res.json();
      message = body?.message ?? body?.error?.message ?? message;
    } catch {}
    throw new Error(message);
  }
  const disposition = res.headers.get("content-disposition") ?? "";
  const fileName = /filename="?([^";]+)"?/i.exec(disposition)?.[1] ?? fallbackName;
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  const blob = await res.blob();

  const bridge = typeof window !== "undefined" ? window.electronAPI : undefined;
  if (bridge?.exportFile && ["csv", "json", "txt"].includes(ext)) {
    const result = await bridge.exportFile({ fileName, content: await blob.text(), fileType: ext });
    if (result.success) {
      bridge.notify?.({ title: "Export complete", body: `Saved ${fileName}` });
      return { fileName, savedTo: result.path };
    }
    return { fileName };
  }

  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
  return { fileName };
}
