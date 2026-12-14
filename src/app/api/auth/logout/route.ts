import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { eq, desc } from "drizzle-orm";
import { db } from "@/db";
import { loginRecords } from "@/db/schema";
import {
  deleteSessionCookie,
  verifySessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { recordEvent } from "@/lib/events";

export async function POST(request: NextRequest) {
  let loc: {
    latitude?: number | string | null;
    longitude?: number | string | null;
    accuracyMeters?: number | null;
    locationStatus?: "captured" | "denied" | "unavailable" | "not_captured";
  } = {};

  try {
    const text = await request.text();
    if (text) loc = JSON.parse(text);
  } catch {
    // ignore empty or invalid body
  }

  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME);

    if (sessionCookie?.value) {
      const session = await verifySessionToken(sessionCookie.value);
      if (session?.userId) {
        let targetRecordId = session.loginRecordId;
        if (!targetRecordId) {
          const cookieRecordId = cookieStore.get("gcs_latest_login_id")?.value;
          if (cookieRecordId) {
            targetRecordId = cookieRecordId;
          } else {
            const [latest] = await db
              .select({ id: loginRecords.id })
              .from(loginRecords)
              .where(eq(loginRecords.userId, session.userId))
              .orderBy(desc(loginRecords.signedInAt))
              .limit(1);
            targetRecordId = latest?.id || null;
          }
        }

        const now = new Date();
        const hasCoords =
          loc.latitude !== undefined &&
          loc.latitude !== null &&
          loc.longitude !== undefined &&
          loc.longitude !== null;
        const status =
          loc.locationStatus || (hasCoords ? "captured" : "not_captured");

        const tasks: Promise<unknown>[] = [];

        if (targetRecordId) {
          tasks.push(
            db
              .update(loginRecords)
              .set({
                loggedOutAt: now,
                signedOutAt: now,
                signOutLatitude: hasCoords ? String(loc.latitude) : null,
                signOutLongitude: hasCoords ? String(loc.longitude) : null,
                signOutAccuracyMeters: loc.accuracyMeters
                  ? Math.round(Number(loc.accuracyMeters))
                  : null,
                signOutLocationStatus: status,
              })
              .where(eq(loginRecords.id, targetRecordId))
          );
        }

        if (session.role === "therapist") {
          tasks.push(
            recordEvent(db, {
              eventType: "therapist_signed_out",
              actorId: session.userId,
              actorRole: session.role,
              targetUserId: session.userId,
              metadata: {
                loginRecordId: targetRecordId,
                signOutLocationStatus: status,
                timestamp: now.toISOString(),
              },
            })
          );
        }

        tasks.push(
          recordEvent(db, {
            eventType: "user_logged_out",
            actorId: session.userId,
            actorRole: session.role,
            targetUserId: session.userId,
            metadata: {
              timestamp: now.toISOString(),
            },
          })
        );

        await Promise.all(tasks);
      }
    }

    cookieStore.delete("gcs_latest_login_id");
  } catch (error) {
    console.error("Error in REST logout:", error);
  }

  await deleteSessionCookie();
  return NextResponse.json({ success: true, message: "Logged out successfully" });
}

export async function GET(request: NextRequest) {
  await deleteSessionCookie();
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    request.nextUrl.origin ||
    "https://guildclub-services.vercel.app";
  return NextResponse.redirect(new URL("/login", baseUrl));
}
