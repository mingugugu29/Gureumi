// [커뮤니티] 사진 한 장 올리기 / 올리다 뺀 사진 지우기. (2026-11-17)
//
// 🔒 지키는 것
//   ① 신원은 쿠키뿐. 없으면 지금 발급한다(저장 없이 바로 올리기 — 처음 올리는 사람은 쿠키가 없다).
//   ② 진짜 그림인지 파일 앞 바이트로 본다. 2MB 넘으면 거부(브라우저가 1600px 로 줄여 보낸다).
//   ③ 파일 이름은 서버가 정한 무작위 uuid. 올린 사진은 "안 붙음"으로 기록 → 글에 안 붙이면 6시간 뒤 정리.
//   ④ 한 사람이 안 붙은 사진을 12장 넘게 들고 있을 수 없다(남용 상한).
// 사진을 1장씩 받는 이유: Vercel 함수 본문 상한(4.5MB) — 6장을 한 번에 받으면 넘는다.
import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { deleteMyUnattachedPhoto, sweepMyUnattached, UNATTACHED_MAX, uploadPhoto } from "@/lib/communityDb";
import { EXT_OF, isPhotoPath, PHOTO_MAX_BYTES, sniffImage } from "@/modules/community/post";
import { ensureGuest, readGuestId, setGuestCookie } from "@/modules/party/guestSession";
import { communityErrorResponse, sameOriginOnly } from "../errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UPLOAD_LIMIT = { limit: 20, windowMs: 60_000 };

const NO_GUEST = () => NextResponse.json({ error: "여행을 저장한 기기에서 올려 주세요." }, { status: 403 });
const TOO_BIG = () => NextResponse.json({ error: "사진이 너무 커요(2MB 까지)." }, { status: 413 });

export async function POST(req: Request) {
  const blocked = sameOriginOnly(req);
  if (blocked) return blocked;
  const guest = await ensureGuest();
  const author = guest.id;

  const limited = rateLimit(`community-photo:${clientIp(req)}`, UPLOAD_LIMIT);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "사진을 너무 빨리 올리고 있어요. 잠시 후 다시 해 주세요." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
    );
  }
  // 본문을 읽기 전에 크기부터 — 큰 파일을 메모리에 다 올린 뒤 거절하지 않게
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > PHOTO_MAX_BYTES + 64 * 1024) return TOO_BIG();

  let file: File | null = null;
  try {
    const f = (await req.formData()).get("file");
    file = f instanceof File ? f : null;
  } catch {
    return NextResponse.json({ error: "사진을 읽지 못했어요." }, { status: 400 });
  }
  if (!file) return NextResponse.json({ error: "사진이 없어요." }, { status: 400 });
  if (file.size > PHOTO_MAX_BYTES) return TOO_BIG();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniffImage(bytes);
  if (!mime) return NextResponse.json({ error: "JPG·PNG·WEBP 사진만 올릴 수 있어요." }, { status: 415 });

  try {
    const holding = await sweepMyUnattached(author);
    if (holding >= UNATTACHED_MAX) {
      return NextResponse.json(
        { error: "아직 글에 안 붙인 사진이 많아요. 글을 올리거나 잠시 뒤 다시 해 주세요." },
        { status: 429 },
      );
    }
    const path = `${crypto.randomUUID()}.${EXT_OF[mime]}`;
    const photo = await uploadPhoto({ author, path, bytes, contentType: mime });
    const res = NextResponse.json(photo, { status: 201 });
    return guest.fresh ? setGuestCookie(res, guest.secret) : res;
  } catch (error) {
    return communityErrorResponse(error);
  }
}

export async function DELETE(req: Request) {
  const blocked = sameOriginOnly(req);
  if (blocked) return blocked;
  const author = await readGuestId();
  if (!author) return NO_GUEST();
  const path = new URL(req.url).searchParams.get("path");
  if (!isPhotoPath(path)) return NextResponse.json({ error: "요청 형식 오류" }, { status: 400 });
  try {
    const ok = await deleteMyUnattachedPhoto(author, path);
    return ok
      ? new NextResponse(null, { status: 204 })
      : NextResponse.json({ error: "사진을 찾을 수 없어요." }, { status: 404 });
  } catch (error) {
    return communityErrorResponse(error);
  }
}
