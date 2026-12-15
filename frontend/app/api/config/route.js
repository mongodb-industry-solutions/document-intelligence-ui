// Next.js API Route - Exposes runtime config the browser needs.
// Read per request so one image serves staging and prod.

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({
    bianModelUrl: process.env.BIAN_MODEL_URL || null,
  });
}
