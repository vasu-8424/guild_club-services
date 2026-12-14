import Link from "next/link";
import { eq, and, ne, isNotNull, isNull, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { users, therapistProfiles, cases } from "@/db/schema";
import { requireRole } from "@/lib/session";
import { getScope } from "@/lib/scope";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { CreateCaseForm } from "./create-case-form";
import { ArrowLeft } from "lucide-react";

export default async function NewCasePage() {
  const currentUser = await requireRole("admin", "super_admin");
  const scope = await getScope(currentUser);
  const branchFilterIds = scope.activeBranchId
    ? [scope.activeBranchId]
    : scope.isSuperAdmin
    ? null
    : scope.allowedBranchIds;

  const therapistConditions = [
    eq(users.role, "therapist"),
    eq(users.isActive, true),
    isNull(users.deletedAt),
  ];
  if (branchFilterIds !== null) {
    if (branchFilterIds.length === 0) {
      therapistConditions.push(sql`1=0`);
    } else {
      therapistConditions.push(
        sql`EXISTS (
          SELECT 1 FROM user_branches ub
          WHERE ub.user_id = ${users.id}
            AND ub.removed_at IS NULL
            AND ub.branch_id IN (${sql.join(branchFilterIds.map((b) => sql`${b}::uuid`), sql`, `)})
        )`
      );
    }
  }

  // Fetch active therapists in active branch (excluding deleted)
  const activeTherapists = await db
    .select({
      id: users.id,
      name: users.name,
      specialization: therapistProfiles.specialization,
      maxOpenCases: therapistProfiles.maxOpenCases,
    })
    .from(users)
    .innerJoin(therapistProfiles, eq(users.id, therapistProfiles.userId))
    .where(and(...therapistConditions))
    .orderBy(users.name);

  // Fetch their open case count (scoped to active branch)
  const openCountConditions = [
    isNotNull(cases.currentTherapistId),
    ne(cases.status, "completed"),
  ];
  if (branchFilterIds !== null) {
    if (branchFilterIds.length === 0) {
      openCountConditions.push(sql`1=0`);
    } else {
      openCountConditions.push(inArray(cases.branchId, branchFilterIds));
    }
  }

  const openCasesCounts = await db
    .select({
      therapistId: cases.currentTherapistId,
      count: sql<number>`count(*)::int`,
    })
    .from(cases)
    .where(and(...openCountConditions))
    .groupBy(cases.currentTherapistId);

  const openCasesMap = new Map<string, number>();
  for (const row of openCasesCounts) {
    if (row.therapistId) {
      openCasesMap.set(row.therapistId, row.count);
    }
  }

  const therapistsWithCapacity = activeTherapists.map((t) => ({
    id: t.id,
    name: t.name,
    specialization: t.specialization,
    maxOpenCases: t.maxOpenCases,
    openCases: openCasesMap.get(t.id) ?? 0,
  }));

  return (
    <DashboardShell user={currentUser} title="New Case Intake">
      <div className="space-y-6">
        <div>
          <Link
            href="/admin/cases"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Cases Directory</span>
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Client Intake & Case Registration
          </h1>
          <p className="text-sm text-slate-500">
            Register a new client, define presenting symptoms, set triage priority, and assign to a practitioner.
          </p>
        </div>

        <CreateCaseForm therapists={therapistsWithCapacity} />
      </div>
    </DashboardShell>
  );
}
