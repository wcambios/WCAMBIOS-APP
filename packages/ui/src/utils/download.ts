/**
 * Dispara la descarga de un Blob manteniendo viva la URL el tiempo suficiente para
 * gestores de descarga móviles (Android Chrome / iOS Safari / HTTP local), evitando
 * cancelaciones silenciosas por revocación prematura.
 */
export function triggerBlobDownload(blob: Blob, filename: string): void {
  if (typeof document === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    a.remove();
  }, 1000);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
}
