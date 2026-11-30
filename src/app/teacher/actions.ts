"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole, requireUser } from "@/lib/auth-helpers";
import { MIN_BIO_LENGTH } from "@/lib/teacher";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_PHOTO_BYTES,
  getBrokenImageUrlReason,
} from "@/lib/avatars";

export type ActionState = { error?: string; ok?: boolean };

const profileSchema = z.object({
  bio: z.string().trim().min(MIN_BIO_LENGTH, `Bio must be at least ${MIN_BIO_LENGTH} characters`),
  qualifications: z.string().trim().min(1, "Please add your qualifications"),
  experienceYears: z.coerce.number().int().min(0).max(70),
  hourlyRate: z.coerce.number().min(0).max(100000),
  mode: z.enum(["online", "in-person", "both"]),
  location: z.string().trim().max(120).optional(),
  photoUrl: z.string().trim().url("Enter a valid image URL").or(z.literal("")).optional(),
  responseTime: z.string().trim().max(60).optional(),
});

export async function updateTeacherProfile(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await requireRole(["TEACHER", "ADMIN"]);

  const parsed = profileSchema.safeParse({
    bio: formData.get("bio"),
    qualifications: formData.get("qualifications"),
    experienceYears: formData.get("experienceYears"),
    hourlyRate: formData.get("hourlyRate"),
    mode: formData.get("mode"),
    location: formData.get("location") ?? "",
    photoUrl: formData.get("photoUrl") ?? "",
    responseTime: formData.get("responseTime") ?? "",
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const subjectNames = formData.getAll("subjects").map(String).filter(Boolean);
  const subjects = await prisma.subject.findMany({
    where: { name: { in: subjectNames } },
    select: { id: true },
  });

  const existingProfile = await prisma.teacherProfile.findUnique({
    where: { userId: user.id },
    select: { photoUrl: true },
  });

  const photoFile = formData.get("photo") as File | null;
  const removePhoto = String(formData.get("removePhoto") ?? "") === "true";
  const submittedPhotoUrl = parsed.data.photoUrl?.trim() || "";

  let resolvedPhotoUrl: string | null | undefined;
  if (photoFile && photoFile.size > 0) {
    if (photoFile.size > MAX_PHOTO_BYTES) {
      return { error: "Profile photo must be less than 2MB" };
    }
    const mimeType = (photoFile.type || "").toLowerCase();
    if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
      return { error: "Please upload a JPG, PNG, WebP, GIF, or AVIF image" };
    }
    const buffer = Buffer.from(await photoFile.arrayBuffer());
    resolvedPhotoUrl = `data:${mimeType};base64,${buffer.toString("base64")}`;
  } else if (removePhoto) {
    resolvedPhotoUrl = null;
  } else if (submittedPhotoUrl) {
    const brokenReason = getBrokenImageUrlReason(submittedPhotoUrl);
    if (brokenReason) {
      return { error: brokenReason };
    }
    resolvedPhotoUrl = submittedPhotoUrl;
  } else if (existingProfile?.photoUrl?.startsWith("data:image/")) {
    // Preserve existing uploaded photo when editing other profile fields.
    resolvedPhotoUrl = existingProfile.photoUrl;
  } else {
    resolvedPhotoUrl = null;
  }

  const base: {
    bio: string;
    qualifications: string;
    experienceYears: number;
    hourlyRate: number;
    mode: string;
    location: string | null;
    photoUrl: string | null;
    responseTime: string | null;
    videoUrl?: string;
  } = {
    bio: parsed.data.bio,
    qualifications: parsed.data.qualifications,
    experienceYears: parsed.data.experienceYears,
    hourlyRate: parsed.data.hourlyRate,
    mode: parsed.data.mode,
    location: parsed.data.location || null,
    photoUrl: resolvedPhotoUrl,
    responseTime: parsed.data.responseTime || null,
  };

  const youtubeUrl = String(formData.get("youtubeUrl") || "").trim();
  const videoFile = formData.get("video") as File | null;

  if (youtubeUrl) {
    base.videoUrl = youtubeUrl;
  } else if (videoFile && videoFile.size > 0) {
    if (videoFile.size > 5 * 1024 * 1024) {
      return { error: "Video must be less than 5MB" };
    }
    const buffer = Buffer.from(await videoFile.arrayBuffer());
    const mimeType = videoFile.type || "video/mp4";
    base.videoUrl = `data:${mimeType};base64,${buffer.toString("base64")}`;
  }

  const subjectRefs = subjects.map((s) => ({ id: s.id }));

  await prisma.teacherProfile.upsert({
    where: { userId: user.id },
    update: { ...base, subjects: { set: subjectRefs } },
    create: { userId: user.id, ...base, subjects: { connect: subjectRefs } },
  });

  revalidatePath("/");
  revalidatePath("/search");
  revalidatePath("/teacher");
  revalidatePath("/teacher/profile");
  revalidatePath(`/tutors/${user.id}`);
  return { ok: true };
}

const accountSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(100),
  phone: z.string().trim().max(30).optional(),
});

export async function updateTeacherAccount(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await requireUser();
  const parsed = accountSchema.safeParse({
    name: formData.get("name"),
    phone: formData.get("phone") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };

  await prisma.user.update({
    where: { id: user.id },
    data: { name: parsed.data.name, phone: parsed.data.phone || null },
  });
  revalidatePath("/teacher/settings");
  return { ok: true };
}
