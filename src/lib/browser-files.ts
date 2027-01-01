// Browser helpers for the admin upload pages.
export async function gzip(text: string): Promise<Blob> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Response(stream).blob();
}

export async function gunzipJson(res: Response): Promise<unknown> {
  const stream = (await res.blob()).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).json();
}

export function downloadCsv(name: string, header: string[], rows: Array<Array<string | number>>) {
  const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const csv = [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
