/** PUTs a file straight to storage; resolves true once it has arrived. */
export type FilePut = (
  url: string,
  headers: Record<string, string>,
  body: Blob,
  onProgress: (share: number) => void,
) => Promise<boolean>;

/** fetch can't report upload progress, so the PUT uses XMLHttpRequest. */
export const xhrPut: FilePut = (url, headers, body, onProgress) =>
  new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) onProgress(Math.min(1, e.loaded / e.total));
    };
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => resolve(false);
    xhr.onabort = () => resolve(false);
    xhr.send(body);
  });
