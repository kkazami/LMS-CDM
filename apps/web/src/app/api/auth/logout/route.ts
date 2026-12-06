import { NextResponse, after } from "next/server";
import { db } from "@/lib/db";
import { getClientIp } from "@/lib/rbac";
import { deleteSession } from "@/lib/auth-session";
import { getSessionFromRequest } from '@/lib/api-auth';
import { getCorsHeaders, handleCorsPreflight } from "@/lib/cors";

export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request) ?? new NextResponse(null, { status: 204 });
}

export async function POST(request: Request) {
  const corsHeaders = getCorsHeaders(request);

  try {
    const session = await getSessionFromRequest(request, { allowUnenrolled: true }); // Pin Cookie precedence / initial Bearer fallback.
    await deleteSession();
    if (session) {
      const userId = session.user.id;
      after(() => db.auditLog.create({ data: { adminId: userId, targetId: userId, action: "LOGOUT", ipAddress: getClientIp(request), metadata: "{}" } }).then(() => undefined, () => undefined));
    }

    return NextResponse.json(
      { message: "Logout successful." },
      { status: 200, headers: corsHeaders }
    );
  } catch (error) {
    console.error('LOGOUT_OPERATION_UNAVAILABLE');
    return NextResponse.json(
      { message: "Something went wrong during logout." },
      { status: 500, headers: corsHeaders }
    );
  }
}
