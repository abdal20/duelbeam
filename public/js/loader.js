const STALL_MS = 20000;
const TRIES = 4;

async function once(url, onBytes) {
  const abort = new AbortController();
  let timer;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => abort.abort(), STALL_MS);
  };
  alive();
  try {
    const response = await fetch(url, { signal: abort.signal });
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    const total = Number(response.headers.get('X-Full-Size')) || 0;
    if (!response.body) return new Uint8Array(await response.arrayBuffer());
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      alive();
      chunks.push(value);
      size += value.length;
      onBytes(size, total);
    }
    if (total && size !== total) throw new Error(`${url} was cut short`);
    const bytes = new Uint8Array(size);
    let at = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, at);
      at += chunk.length;
    }
    return bytes;
  } finally {
    clearTimeout(timer);
  }
}

export async function download(urls, onProgress = () => {}) {
  const parts = urls.map(() => [0, 0]);
  return Promise.all(urls.map(async (url, i) => {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await once(url, (size, total) => {
          parts[i] = [size, total];
          if (parts.every((p) => p[1])) onProgress(parts.reduce((s, p) => s + p[0], 0) / parts.reduce((s, p) => s + p[1], 0));
        });
      } catch (error) {
        if (attempt >= TRIES) throw error;
        await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
      }
    }
  }));
}
