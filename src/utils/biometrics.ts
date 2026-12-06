export interface FrameQualityResult {
  ok: boolean;
  reason?: string;
  brightness: number;
  contrast: number;
  vector: number[];
  rawGrid: number[];
}

export interface LivenessChallenge {
  id: string;
  prompt: string;
  instruction: string;
}

export const LIVENESS_CHALLENGES: LivenessChallenge[] = [
  {
    id: 'head-turn',
    prompt: 'Turn head slightly left, then back to center',
    instruction: 'Perform a slow, smooth head turn while AI scans 3 frames.',
  },
  {
    id: 'blink-hold',
    prompt: 'Turn slightly right, then look center and blink',
    instruction: 'Keep your face inside the frame as AI verifies live movement.',
  },
  {
    id: 'nod-gentle',
    prompt: 'Give a clear nod forward and back up',
    instruction: 'Tilt your chin smoothly down and up for AI movement verification.',
  },
];

export function pickRandomLivenessChallenge(): LivenessChallenge {
  const index = Math.floor(Math.random() * LIVENESS_CHALLENGES.length);
  return LIVENESS_CHALLENGES[index];
}

/**
 * Captures a compact transient JPEG snapshot (320x240) from the live video
 * element for server-side AI face movement detection. Discarded after analysis.
 */
export function captureVideoSnapshot(video: HTMLVideoElement): string | null {
  if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
    return null;
  }
  const width = 320;
  const height = 240;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const targetRatio = width / height;
  const sourceRatio = vw / vh;
  let sx = 0;
  let sy = 0;
  let sw = vw;
  let sh = vh;
  if (sourceRatio > targetRatio) {
    sw = vh * targetRatio;
    sx = (vw - sw) / 2;
  } else {
    sh = vw / targetRatio;
    sy = (vh - sh) / 2;
  }

  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', 0.72);
}

/**
 * Extracts a 64-dimension normalized numeric descriptor (8x8 center-weighted
 * luminance + local gradient profile) directly from the live video element.
 * Raw pixels are immediately discarded and never persisted.
 */
export function analyzeVideoFrame(video: HTMLVideoElement): FrameQualityResult {
  if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
    return {
      ok: false,
      reason: 'Camera stream is not ready yet.',
      brightness: 0,
      contrast: 0,
      vector: [],
      rawGrid: [],
    };
  }

  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  if (!ctx) {
    return {
      ok: false,
      reason: 'Unable to access 2D frame analyzer.',
      brightness: 0,
      contrast: 0,
      vector: [],
      rawGrid: [],
    };
  }

  // Crop center square of the camera frame where the face guide sits
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const cropSide = Math.min(vw, vh) * 0.68;
  const sx = (vw - cropSide) / 2;
  const sy = (vh - cropSide) / 2;

  ctx.drawImage(video, sx, sy, cropSide, cropSide, 0, 0, size, size);
  const imgData = ctx.getImageData(0, 0, size, size).data;

  const gray = new Float32Array(size * size);
  let sum = 0;
  for (let i = 0; i < size * size; i++) {
    const r = imgData[i * 4];
    const g = imgData[i * 4 + 1];
    const b = imgData[i * 4 + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    gray[i] = lum;
    sum += lum;
  }

  const mean = sum / (size * size);
  let varianceSum = 0;
  for (let i = 0; i < gray.length; i++) {
    const diff = gray[i] - mean;
    varianceSum += diff * diff;
  }
  const stdDev = Math.sqrt(varianceSum / gray.length);

  if (mean < 32) {
    return {
      ok: false,
      reason: 'Frame is too dark. Move into classroom lighting.',
      brightness: Math.round(mean),
      contrast: Math.round(stdDev),
      vector: [],
      rawGrid: [],
    };
  }

  if (mean > 238) {
    return {
      ok: false,
      reason: 'Frame is overexposed. Avoid direct backlight behind your face.',
      brightness: Math.round(mean),
      contrast: Math.round(stdDev),
      vector: [],
      rawGrid: [],
    };
  }

  if (stdDev < 12) {
    return {
      ok: false,
      reason: 'Insufficient facial detail or covered lens. Center one clear face.',
      brightness: Math.round(mean),
      contrast: Math.round(stdDev),
      vector: [],
      rawGrid: [],
    };
  }

  // Build 8x8 = 64 numeric descriptor combining normalized luminance & edge delta
  const vector: number[] = [];
  const rawGrid: number[] = [];
  const blockSize = 8;

  for (let by = 0; by < 8; by++) {
    for (let bx = 0; bx < 8; bx++) {
      let blockLum = 0;
      let edgeEnergy = 0;
      for (let py = 0; py < blockSize; py++) {
        for (let px = 0; px < blockSize; px++) {
          const y = by * blockSize + py;
          const x = bx * blockSize + px;
          const idx = y * size + x;
          blockLum += gray[idx];
          if (x + 1 < size) {
            edgeEnergy += Math.abs(gray[idx] - gray[idx + 1]);
          }
          if (y + 1 < size) {
            edgeEnergy += Math.abs(gray[idx] - gray[idx + size]);
          }
        }
      }
      const avgLum = blockLum / (blockSize * blockSize);
      const avgEdge = edgeEnergy / (blockSize * blockSize);
      rawGrid.push(avgLum);
      // Zero-mean centered descriptor weighted with structural edge energy
      vector.push(Number(((avgLum - mean) / (stdDev || 1) + avgEdge * 0.04).toFixed(5)));
    }
  }

  // L2 normalize
  const norm = Math.sqrt(vector.reduce((acc, v) => acc + v * v, 0)) || 1;
  const normalized = vector.map((v) => Number((v / norm).toFixed(5)));

  return {
    ok: true,
    brightness: Math.round(mean),
    contrast: Math.round(stdDev),
    vector: normalized,
    rawGrid,
  };
}

export function averageVectors(vectors: number[][]): number[] {
  if (vectors.length === 0) return [];
  const dims = vectors[0].length;
  const summed = new Array<number>(dims).fill(0);
  for (const vec of vectors) {
    for (let i = 0; i < dims; i++) {
      summed[i] += vec[i] || 0;
    }
  }
  const averaged = summed.map((v) => v / vectors.length);
  const norm = Math.sqrt(averaged.reduce((acc, v) => acc + v * v, 0)) || 1;
  return averaged.map((v) => Number((v / norm).toFixed(5)));
}

export function computeMotionDelta(gridA: number[], gridB: number[]): number {
  if (gridA.length === 0 || gridA.length !== gridB.length) return 0;
  let totalDiff = 0;
  for (let i = 0; i < gridA.length; i++) {
    totalDiff += Math.abs(gridA[i] - gridB[i]);
  }
  return Number((totalDiff / gridA.length).toFixed(2));
}

export function cosineSimilarityScore(vecA: number[], vecB: number[]): number {
  if (vecA.length === 0 || vecA.length !== vecB.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  const cos = Math.max(-1, Math.min(1, dot / denom));
  // Map cosine similarity [-1, 1] -> realistic 0..100 confidence score
  const score = Math.round(((cos + 1) / 2) * 100);
  return Math.max(0, Math.min(100, score));
}

export async function hashTemplateVector(vector: number[], uid: string): Promise<string> {
  const payload = `${uid}:${vector.map((n) => n.toFixed(4)).join(',')}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(payload);
    const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  let fallback = 0;
  for (let i = 0; i < payload.length; i++) {
    fallback = (fallback * 31 + payload.charCodeAt(i)) >>> 0;
  }
  return `tpl_${fallback.toString(16).padStart(16, '0')}`;
}
