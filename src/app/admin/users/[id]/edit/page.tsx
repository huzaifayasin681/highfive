import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { adminUpdateUser } from "@/app/admin/actions";
import { getBrokenImageUrlReason, resolveAvatarUrl } from "@/lib/avatars";
import TutorAvatar from "@/components/ui/TutorAvatar";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminEditUserPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("ADMIN");
  const { id } = await params;
  
  const user = await prisma.user.findUnique({
    where: { id },
    include: { teacherProfile: { select: { photoUrl: true } } },
  });

  if (!user) {
    notFound();
  }

  const rawPhoto = user.teacherProfile?.photoUrl ?? "";
  const brokenReason =
    rawPhoto && !rawPhoto.startsWith("data:image/")
      ? getBrokenImageUrlReason(rawPhoto)
      : null;
  const avatarSrc = resolveAvatarUrl(user.id, user.teacherProfile?.photoUrl, user.image);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/users" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900 mb-4 transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back to users
        </Link>
        <h1 className="text-3xl font-extrabold text-slate-900">Edit User</h1>
        <p className="text-slate-500 mt-1">Update details for {user.name}.</p>
      </div>

      <form action={adminUpdateUser} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-4 max-w-xl">
        <input type="hidden" name="id" value={user.id} />
        
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">Full Name</label>
          <input
            name="name"
            defaultValue={user.name}
            required
            className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-highfive-blue text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">Email</label>
          <input
            name="email"
            type="email"
            defaultValue={user.email}
            required
            className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-highfive-blue text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">Phone (optional)</label>
          <input
            name="phone"
            defaultValue={user.phone ?? ""}
            className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-highfive-blue text-sm"
            placeholder="03xx-xxxxxxx"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">Role</label>
          <select
            name="role"
            defaultValue={user.role}
            className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-highfive-blue text-sm bg-white"
          >
            <option value="STUDENT">Student</option>
            <option value="TEACHER">Teacher</option>
            <option value="ADMIN">Admin</option>
          </select>
        </div>

        {user.role === "TEACHER" && (
          <div className="pt-2 border-t border-slate-100 space-y-3">
            <label className="block text-sm font-medium text-slate-700">Teacher Profile Photo</label>
            <div className="flex items-center gap-4">
              <TutorAvatar
                src={avatarSrc}
                name={user.name}
                className="w-16 h-16 rounded-2xl border-2 border-slate-100 shadow-sm flex-shrink-0"
                textClassName="text-lg"
              />
              <div className="text-xs text-slate-500 space-y-1">
                {brokenReason ? (
                  <p className="text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 font-medium">
                    Broken external photo URL: {brokenReason}
                  </p>
                ) : rawPhoto.startsWith("data:image/") ? (
                  <p className="text-emerald-600 font-medium">Uploaded photo stored in database</p>
                ) : (
                  <p>Upload a new profile photo (JPG, PNG, WebP — max 2MB).</p>
                )}
              </div>
            </div>
            <input
              name="photo"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-highfive-blue text-sm bg-white file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-emerald-50 file:text-highfive-blue hover:file:bg-emerald-100 cursor-pointer"
            />
            {rawPhoto && (
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  name="removePhoto"
                  value="true"
                  className="rounded border-slate-300 text-highfive-blue focus:ring-highfive-blue"
                />
                Remove existing photo
              </label>
            )}
          </div>
        )}

        <div className="pt-2">
          <button
            type="submit"
            className="bg-highfive-blue text-white font-semibold px-6 py-3 rounded-xl text-sm hover:bg-emerald-800 transition-colors"
          >
            Save changes
          </button>
        </div>
      </form>
    </div>
  );
}
