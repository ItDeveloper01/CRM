// Release V9 · Quote requests (2026-12-26): sending and downloading files, for Sales and Operations
export const toForm = (values, files) => {
  const form = new FormData();
  Object.entries(values).forEach(([name, value]) => form.append(name, value));
  files.forEach((file) => form.append("files", file, file.name));
  return form;
};

/** Saves the file on the user's computer. The server checks whether the user may open it. */
export async function downloadQuoteFile(url, fileName, token) {
  if (!token) throw new Error("Please log in again.");
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.message || `The file could not be downloaded (${response.status}).`);
  }
  const objectUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
}
