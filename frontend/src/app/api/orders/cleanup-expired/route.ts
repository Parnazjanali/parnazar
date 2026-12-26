import { type NextRequest, NextResponse } from "next/server";
import { getAdminPb } from "@/lib/pocketbase";

export async function POST(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader =
    req.headers.get("authorization") || req.headers.get("x-cron-secret") || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : authHeader.trim();

  if (!cronSecret || token !== cronSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const pb = await getAdminPb();
    const cutoff = new Date(Date.now() - 15 * 60 * 1000)
      .toISOString()
      .replace("T", " ")
      .slice(0, 19);

    const expiredOrders = await pb.collection("orders").getFullList({
      filter: `paymentStatus = "unpaid" && created < "${cutoff}"`,
      fields: "id,orderNumber,created",
    });

    let cancelledCount = 0;
    for (const order of expiredOrders) {
      await pb.collection("orders").update(order.id, {
        paymentStatus: "cancelled",
        orderStatus: "cancelled",
      });
      cancelledCount++;
    }

    return NextResponse.json({
      success: true,
      cancelledCount,
    });
  } catch (err) {
    console.error("Cleanup expired orders error:", err);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
