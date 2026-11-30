// Client-side download of an export, so warnings from the server can be shown.

export type DownloadResult = { ok: true; warnings: string[] } | { ok: false; message: string };

export async function downloadExport(url: string): Promise<DownloadResult> {
  const response = await fetch(url);
  if (!response.ok) return { ok: false, message: (await response.text()) || "Export mislukt" };
  const blob = await response.blob();
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/)?.[1];
  const fileName = encoded ? decodeURIComponent(encoded) : "export";
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(link.href);
  const warnings = response.headers.get("X-Export-Warnings");
  return { ok: true, warnings: warnings ? JSON.parse(decodeURIComponent(warnings)) : [] };
}
