import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/session";
import { getScope } from "@/lib/scope";
import { createCaseAction } from "@/lib/actions/case-actions";
import { db } from "@/db";
import { cases } from "@/db/schema";
import { desc, eq, inArray, sql } from "drizzle-orm";

export async function GET() {
  const auth = await requireApiRole("super_admin", "admin");
  if (auth.errorResponse) return auth.errorResponse;

  const scope = await getScope(auth.user);
  let allCases;
  if (scope.activeBranchId) {
    allCases = await db
      .select()
      .from(cases)
      .where(eq(cases.branchId, scope.activeBranchId))
      .orderBy(desc(cases.createdAt));
  } else if (scope.isSuperAdmin) {
    allCases = await db.select().from(cases).orderBy(desc(cases.createdAt));
  } else if (scope.allowedBranchIds.length > 0) {
    allCases = await db
      .select()
      .from(cases)
      .where(inArray(cases.branchId, scope.allowedBranchIds))
      .orderBy(desc(cases.createdAt));
  } else {
    allCases = await db.select().from(cases).where(sql`1=0`);
  }

  return NextResponse.json({ cases: allCases });
}

export async function POST(req: Request) {
  const auth = await requireApiRole("super_admin", "admin");
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const result = await createCaseAction(body);
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json({
      success: true,
      caseId: result.data?.id,
      caseNumber: result.data?.caseNumber,
    });
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }
}
