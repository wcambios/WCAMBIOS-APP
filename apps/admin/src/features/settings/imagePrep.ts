export interface PreparedImageAsset {
  blob: Blob;
  previewUrl: string;
  sizeKb: number;
  width: number;
  height: number;
}

function loadFileAsImage(file: File): Promise<{ img: HTMLImageElement; objectUrl: string }> {
  const objectUrl = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ img, objectUrl });
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo leer la imagen seleccionada'));
    };
    img.src = objectUrl;
  });
}

async function canvasToOptimizedBlob(canvas: HTMLCanvasElement, quality = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) {
          resolve(b);
          return;
        }
        canvas.toBlob(
          (fallback) => (fallback ? resolve(fallback) : reject(new Error('Error codificando imagen'))),
          'image/png',
        );
      },
      'image/webp',
      quality,
    );
  });
}

/** Optimiza una imagen manteniendo su relación de aspecto dentro de maxW × maxH. */
export async function optimizeContainedImage(
  file: File,
  maxW: number,
  maxH: number,
  quality = 0.91,
): Promise<PreparedImageAsset> {
  const { img, objectUrl } = await loadFileAsImage(file);
  try {
    const ratio = Math.min(1, maxW / img.naturalWidth, maxH / img.naturalHeight);
    const width = Math.max(1, Math.round(img.naturalWidth * ratio));
    const height = Math.max(1, Math.round(img.naturalHeight * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas no disponible');

    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await canvasToOptimizedBlob(canvas, quality);
    return {
      blob,
      previewUrl: URL.createObjectURL(blob),
      sizeKb: Math.max(1, Math.round(blob.size / 1024)),
      width,
      height,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Renderiza en 256x256 el encuadre elegido dentro del editor magnético 1:1. */
export async function renderCroppedSquareLogo(
  sourceUrl: string,
  crop: { x: number; y: number; scale: number; rotation?: number },
): Promise<PreparedImageAsset> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('No se pudo leer la imagen para recorte'));
    el.src = sourceUrl;
  });

  const targetSize = 256;
  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas no disponible');

  ctx.clearRect(0, 0, targetSize, targetSize);

  const containScale = Math.min(targetSize / img.naturalWidth, targetSize / img.naturalHeight);
  const factor = crop.scale / 100;
  const drawW = img.naturalWidth * containScale * factor;
  const drawH = img.naturalHeight * containScale * factor;
  const centerX = (crop.x / 100) * targetSize;
  const centerY = (crop.y / 100) * targetSize;

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate(((crop.rotation ?? 0) * Math.PI) / 180);
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  const blob = await canvasToOptimizedBlob(canvas, 0.93);
  return {
    blob,
    previewUrl: URL.createObjectURL(blob),
    sizeKb: Math.max(1, Math.round(blob.size / 1024)),
    width: targetSize,
    height: targetSize,
  };
}
