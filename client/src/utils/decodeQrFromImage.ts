import jsQR from 'jsqr';
import { Html5Qrcode } from 'html5-qrcode';
import { extractQrToken } from './qrToken';

async function loadImage(file: File): Promise<CanvasImageSource & { width: number; height: number }> {
  // Prefer createImageBitmap so EXIF orientation from phone cameras is applied.
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: 'from-image',
      } as ImageBitmapOptions);
      return bitmap as unknown as HTMLImageElement;
    } catch {
      // fall through to Image element
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not load camera photo'));
      el.src = url;
    });
    // Keep object URL alive until callers finish drawing from this image.
    (img as HTMLImageElement & { __blobUrl?: string }).__blobUrl = url;
    return img;
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

function releaseImage(img: CanvasImageSource) {
  if (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) {
    img.close();
    return;
  }
  const anyImg = img as HTMLImageElement & { __blobUrl?: string };
  if (anyImg.__blobUrl) {
    URL.revokeObjectURL(anyImg.__blobUrl);
    anyImg.__blobUrl = undefined;
  }
}

function sourceSize(img: CanvasImageSource & { width: number; height: number }): { w: number; h: number } {
  const el = img as HTMLImageElement;
  const w = el.naturalWidth || el.width || (img as ImageBitmap).width || 0;
  const h = el.naturalHeight || el.height || (img as ImageBitmap).height || 0;
  return { w: Math.max(1, w), h: Math.max(1, h) };
}

type Prep = 'none' | 'gray' | 'contrast' | 'invert';

function prepareImageData(data: ImageData, mode: Prep): ImageData {
  if (mode === 'none') return data;
  const out = new ImageData(new Uint8ClampedArray(data.data), data.width, data.height);
  const d = out.data;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];
    if (mode === 'gray' || mode === 'contrast' || mode === 'invert') {
      const y = (r * 0.299 + g * 0.587 + b * 0.114) | 0;
      r = g = b = y;
    }
    if (mode === 'contrast') {
      // Boost contrast around mid-gray so faint QR modules stand out.
      const y = r;
      const boosted = y < 128 ? Math.max(0, y - 40) : Math.min(255, y + 40);
      r = g = b = boosted;
    }
    if (mode === 'invert') {
      r = 255 - r;
      g = 255 - g;
      b = 255 - b;
    }
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }
  return out;
}

function tryJsQR(data: ImageData): string | null {
  for (const mode of ['none', 'gray', 'contrast', 'invert'] as Prep[]) {
    const prepared = prepareImageData(data, mode);
    const result = jsQR(prepared.data, prepared.width, prepared.height, {
      inversionAttempts: 'attemptBoth',
    });
    if (result?.data) {
      const token = extractQrToken(result.data);
      if (token) return token;
    }
  }
  return null;
}

function drawRotated(
  img: CanvasImageSource & { width: number; height: number },
  maxSide: number,
  rotationDeg: 0 | 90 | 180 | 270,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  const { w: srcW, h: srcH } = sourceSize(img);
  const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
  const drawW = Math.max(1, Math.round(srcW * scale));
  const drawH = Math.max(1, Math.round(srcH * scale));
  const swap = rotationDeg === 90 || rotationDeg === 270;
  const canvas = document.createElement('canvas');
  canvas.width = swap ? drawH : drawW;
  canvas.height = swap ? drawW : drawH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.save();
  if (rotationDeg === 90) {
    ctx.translate(canvas.width, 0);
    ctx.rotate(Math.PI / 2);
  } else if (rotationDeg === 180) {
    ctx.translate(canvas.width, canvas.height);
    ctx.rotate(Math.PI);
  } else if (rotationDeg === 270) {
    ctx.translate(0, canvas.height);
    ctx.rotate(-Math.PI / 2);
  }
  ctx.drawImage(img, 0, 0, drawW, drawH);
  ctx.restore();
  return { canvas, ctx };
}

function decodeOnCanvas(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): string | null {
  const width = canvas.width;
  const height = canvas.height;

  // Full frame + center crops (phone photos usually have lots of background).
  const crops = [
    { sx: 0, sy: 0, sw: width, sh: height },
    { sx: width * 0.1, sy: height * 0.1, sw: width * 0.8, sh: height * 0.8 },
    { sx: width * 0.2, sy: height * 0.2, sw: width * 0.6, sh: height * 0.6 },
    { sx: width * 0.3, sy: height * 0.3, sw: width * 0.4, sh: height * 0.4 },
  ];

  for (const crop of crops) {
    const sx = Math.max(0, Math.round(crop.sx));
    const sy = Math.max(0, Math.round(crop.sy));
    const w = Math.max(1, Math.min(width - sx, Math.round(crop.sw)));
    const h = Math.max(1, Math.min(height - sy, Math.round(crop.sh)));
    if (w < 40 || h < 40) continue;

    try {
      const data = ctx.getImageData(sx, sy, w, h);
      const hit = tryJsQR(data);
      if (hit) return hit;

      // Upscale tiny/cropped regions — jsQR likes ~300–800px QR modules.
      if (w < 500 || h < 500) {
        const up = document.createElement('canvas');
        const scale = Math.min(3, 700 / Math.max(w, h));
        up.width = Math.max(1, Math.round(w * scale));
        up.height = Math.max(1, Math.round(h * scale));
        const upCtx = up.getContext('2d', { willReadFrequently: true });
        if (upCtx) {
          upCtx.imageSmoothingEnabled = false;
          upCtx.drawImage(canvas, sx, sy, w, h, 0, 0, up.width, up.height);
          const upData = upCtx.getImageData(0, 0, up.width, up.height);
          const upHit = tryJsQR(upData);
          if (upHit) return upHit;
        }
      }
    } catch {
      // getImageData can throw on tainted/oversized canvases — skip crop
    }
  }
  return null;
}

function decodeWithJsQR(img: CanvasImageSource & { width: number; height: number }, maxSide: number): string | null {
  for (const rotation of [0, 90, 180, 270] as const) {
    const drawn = drawRotated(img, maxSide, rotation);
    if (!drawn) continue;
    const hit = decodeOnCanvas(drawn.canvas, drawn.ctx);
    if (hit) return hit;
  }
  return null;
}

async function decodeWithHtml5(file: File): Promise<string | null> {
  const helperId = 'boarding-qr-file-helper';
  let helper = document.getElementById(helperId);
  if (!helper) {
    helper = document.createElement('div');
    helper.id = helperId;
    helper.style.display = 'none';
    document.body.appendChild(helper);
  }
  helper.innerHTML = '';
  const scanner = new Html5Qrcode(helperId, { verbose: false });
  try {
    let decoded = '';
    try {
      decoded = await scanner.scanFile(file, true);
    } catch {
      decoded = await scanner.scanFile(file, false);
    }
    return extractQrToken(decoded) || null;
  } finally {
    try {
      scanner.clear();
    } catch {
      // ignore
    }
  }
}

/** Robust QR decode for phone camera photos (jsQR multi-pass + html5-qrcode fallback). */
export async function decodeQrFromImage(file: File): Promise<string> {
  if (!file || !file.size) {
    throw new Error('Empty photo. Take the picture again.');
  }

  const img = await loadImage(file);
  try {
    // Multiple resolutions help with high-MP phone cameras and small on-screen QRs.
    for (const maxSide of [1400, 1000, 700, 500, 1800, 2400]) {
      const token = decodeWithJsQR(img, maxSide);
      if (token) return token;
    }
  } finally {
    releaseImage(img);
  }

  const fallback = await decodeWithHtml5(file).catch(() => null);
  if (fallback) return fallback;

  throw new Error(
    'QR not readable in this photo. Fill the frame with the QR, avoid glare, hold steady, then retake.',
  );
}
