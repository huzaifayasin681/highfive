import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ALLOWED_IMAGE_MIME_TYPES } from "@/lib/avatars";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      image: true,
      teacherProfile: { select: { photoUrl: true } },
    },
  });

  const dataUri =
    (user?.teacherProfile?.photoUrl?.startsWith("data:image/")
      ? user.teacherProfile.photoUrl
      : null) ??
    (user?.image?.startsWith("data:image/") ? user.image : null);

  if (!dataUri) {
    return new NextResponse("Not found", { status: 404 });
  }

  const match = dataUri.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    return new NextResponse("Invalid image format", { status: 400 });
  }

  const mimeType = match[1].toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    return new NextResponse("Unsupported image type", { status: 415 });
  }

  const buffer = Buffer.from(match[2], "base64");
  const hasVersion = new URL(request.url).searchParams.has("v");

  return new NextResponse(buffer, {
    headers: {
      "Content-Type": mimeType,
      "Content-Length": buffer.length.toString(),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": hasVersion
        ? "public, max-age=31536000, immutable"
        : "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
}
