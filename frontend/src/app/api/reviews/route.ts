import { NextResponse } from "next/server";
import { getAdminPb } from "@/lib/pocketbase";
import { checkRateLimit, getClientIp } from "@/lib/rate-limiter";
import { verifyRequestAuth } from "@/lib/server-auth";
import { escapePbFilterValue } from "@/lib/sms-auth-store";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const productId = String(searchParams.get("productId") || "").trim();

    if (!productId || !/^[a-zA-Z0-9_-]{5,30}$/.test(productId)) {
      return NextResponse.json(
        { success: false, message: "شناسه محصول معتبر نیست." },
        { status: 400 },
      );
    }

    const adminPb = await getAdminPb();
    const safeProductId = escapePbFilterValue(productId);
    const result = await adminPb.collection("product_reviews").getList(1, 50, {
      filter: `product = "${safeProductId}"`,
      sort: "-created",
      requestKey: null,
    });

    const reviews = result.items.map((r) => ({
      id: r.id,
      product: String(r.product || productId),
      authorName: String(r.authorName || "کاربر پرنا زر"),
      rating: Number(r.rating) || 5,
      comment: String(r.comment || ""),
      created: String(r.created || ""),
    }));

    return NextResponse.json({ success: true, reviews });
  } catch (error) {
    console.error("GET /api/reviews error:", error);
    return NextResponse.json({ success: true, reviews: [] }, { status: 200 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await verifyRequestAuth(request);
    if (!auth) {
      return NextResponse.json(
        {
          success: false,
          message: "برای ثبت دیدگاه ابتدا باید وارد حساب کاربری خود شوید.",
        },
        { status: 401 },
      );
    }

    const ip = getClientIp(request);
    const userId = String(auth.record.id || "");
    const limit = checkRateLimit(`review:${ip}:${userId}`, 5, 10 * 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: `تعداد دیدگاه‌های ارسالی بیش از حد مجاز است. لطفاً ${limit.retryAfterSec} ثانیه دیگر تلاش کنید.`,
        },
        { status: 429 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const productId = String(body?.productId || "").trim();
    const rating = Number(body?.rating);
    const comment = String(body?.comment || "").trim();

    if (!productId || !/^[a-zA-Z0-9_-]{5,30}$/.test(productId)) {
      return NextResponse.json(
        { success: false, message: "شناسه محصول معتبر نیست." },
        { status: 400 },
      );
    }

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json(
        {
          success: false,
          message: "امتیاز دیدگاه باید بین ۱ تا ۵ ستاره باشد.",
        },
        { status: 400 },
      );
    }

    if (comment.length < 3 || comment.length > 1000) {
      return NextResponse.json(
        {
          success: false,
          message: "متن دیدگاه باید بین ۳ تا ۱۰۰۰ کاراکتر باشد.",
        },
        { status: 400 },
      );
    }

    const adminPb = await getAdminPb();
    const product = await adminPb
      .collection("products")
      .getOne(productId, { requestKey: null })
      .catch(() => null);

    if (!product) {
      return NextResponse.json(
        { success: false, message: "محصول مورد نظر یافت نشد." },
        { status: 404 },
      );
    }

    const authorName = String(
      auth.record.name || auth.record.username || "کاربر پرنا زر",
    ).trim();

    const created = await adminPb.collection("product_reviews").create(
      {
        product: productId,
        user: userId,
        authorName,
        rating,
        comment,
      },
      { requestKey: null },
    );

    return NextResponse.json({
      success: true,
      message: "دیدگاه شما با موفقیت ثبت شد.",
      review: {
        id: created.id,
        product: productId,
        authorName,
        rating,
        comment,
        created: String(created.created || new Date().toISOString()),
      },
    });
  } catch (error: unknown) {
    console.error("POST /api/reviews error:", error);
    return NextResponse.json(
      { success: false, message: "خطا در ثبت دیدگاه. لطفاً دوباره تلاش کنید." },
      { status: 500 },
    );
  }
}
