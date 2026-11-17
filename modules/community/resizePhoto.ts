// [커뮤니티] 올리기 전에 브라우저에서 사진 줄이기. (2026-11-17) — 브라우저 전용.
//
// 왜 다시 그리나
//   ① 위치 정보 지우기: 폰 사진의 EXIF 에는 찍은 곳 GPS 가 들어 있다. canvas 로 다시 그리면 픽셀만 남는다.
//   ② 용량: 폰 원본(3~8MB)은 서버 상한(2MB)·Vercel 본문 상한(4.5MB)을 넘는다. 긴 변 1600px JPEG 면 보통 300~600KB.
//   ③ 방향: imageOrientation "from-image" 로 세로 사진이 눕지 않게.
import { PHOTO_LONG_EDGE, PHOTO_MAX_BYTES } from "./post";

/** 긴 변이 limit 를 넘으면 비율대로 줄인 크기. */
export function fitSize(w: number, h: number, limit: number = PHOTO_LONG_EDGE): { w: number; h: number } {
  const long = Math.max(w, h);
  if (long <= limit) return { w, h };
  const k = limit / long;
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

/** 사진 파일 → 줄인 JPEG. 읽을 수 없는 형식(일부 HEIC 등)이면 throw. */
export async function resizePhoto(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("이 사진 형식은 읽을 수 없어요. JPG·PNG 로 골라 주세요.");
  }
  const { w, h } = fitSize(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("사진을 줄이지 못했어요.");
  // 투명 PNG 가 JPEG 로 바뀌며 까맣게 되지 않게 흰 바탕
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  for (const q of [0.82, 0.7, 0.55]) {
    const blob = await toBlob(canvas, q);
    if (blob && blob.size <= PHOTO_MAX_BYTES) return blob;
  }
  throw new Error("사진이 너무 커요.");
}
