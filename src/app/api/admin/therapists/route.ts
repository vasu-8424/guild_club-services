import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/session";
import { getScope } from "@/lib/scope";
import { createTherapistAction } from "@/lib/actions/therapist-actions";
import { db } from "@/db";
import { users, therapistProfiles } from "@/db/schema";
import { eq, and, isNull, desc, sql } from "drizzle-orm";

export async function GET(req: Request) {
  const auth = await requireApiRole("super_admin", "admin");
  if (auth.errorResponse) return auth.errorResponse;

  const scope = await getScope(auth.user);
  const { searchParams } = new URL(req.url);
  const showDeleted = scope.isSuperAdmin && searchParams.get("showDeleted") === "true";

  const conditions = [eq(users.role, "therapist")];
  if (!showDeleted) {
    conditions.push(isNull(users.deletedAt));
  }

  const branchFilterIds = scope.activeBranchId
    ? [scope.activeBranchId]
    : scope.isSuperAdmin
    ? null
    : scope.allowedBranchIds;

  if (branchFilterIds !== null) {
    if (branchFilterIds.length === 0) {
      conditions.push(sql`1=0`);
    } else {
      conditions.push(
        sql`EXISTS (
          SELECT 1 FROM user_branches ub
          WHERE ub.user_id = ${users.id}
            AND ub.removed_at IS NULL
            AND ub.branch_id IN (${sql.join(branchFilterIds.map((b) => sql`${b}::uuid`), sql`, `)})
        )`
      );
    }
  }

  const rawTherapists = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      phone: users.phone,
      isActive: users.isActive,
      deletedAt: users.deletedAt,
      specialization: therapistProfiles.specialization,
      maxOpenCases: therapistProfiles.maxOpenCases,
      experienceYears: therapistProfiles.experienceYears,
      createdAt: users.createdAt,
    })
    .from(users)
    .leftJoin(therapistProfiles, eq(users.id, therapistProfiles.userId))
    .where(and(...conditions))
    .orderBy(desc(users.createdAt));

  const therapists = rawTherapists.map((th) => ({
    ...th,
    name: th.deletedAt ? `${th.name} (deleted)` : th.name,
  }));

  return NextResponse.json({ therapists });
}

export async function POST(req: Request) {
  const auth = await requireApiRole("super_admin", "admin");
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const result = await createTherapistAction(body);
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json({ success: true, data: result.data });
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }
}
