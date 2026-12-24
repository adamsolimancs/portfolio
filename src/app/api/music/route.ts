import { NextResponse } from "next/server";

import { getMusicProfile } from "@/lib/server/statsfm";

export const dynamic = "force-dynamic";

export async function GET() {
  const music = await getMusicProfile();

  return NextResponse.json(
    { music },
    {
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      },
    },
  );
}
