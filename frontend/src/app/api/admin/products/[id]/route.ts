import { NextResponse } from "next/server";
import type PocketBase from "pocketbase";
import { createAuditLog } from "@/lib/audit-log";
import { getAdminPb } from "@/lib/pocketbase";
import { verifyRequestAuth } from "@/lib/server-auth";
import { parseOrderItemsArray } from "@/lib/server-order-pricing";
import { escapePbFilterValue } from "@/lib/sms-auth-store";

export const runtime = "nodejs";

function itemsReferenceProduct(rawItems: unknown, productId: string): boolean {
  const items = parseOrderItemsArray(rawItems);
  return items.some((item) => {
    const pid = String(
      item?.productId || item?.id || item?.product || "",
    ).trim();
    return pid === productId;
  });
}

async function checkProductHasSalesHistory(
  adminPb: PocketBase,
  productId: string,
): Promise<boolean> {
  const safeId = escapePbFilterValue(productId);

  // ۱. بررسی رابطه مستقیم در فاکتورها
  try {
    const directInv = await adminPb.collection("invoices").getList(1, 1, {
      filter: `product = "${safeId}"`,
      requestKey: null,
    });
    if (directInv.totalItems > 0) return true;
  } catch {
    // فیلد product ممکن است خالی باشد؛ بررسی JSON اقلام در ادامه انجام می‌شود
  }

  // ۲. بررسی جدول order_items در صورت وجود
  try {
    const orderItems = await adminPb.collection("order_items").getList(1, 1, {
      filter: `product = "${safeId}"`,
      requestKey: null,
    });
    if (orderItems.totalItems > 0) return true;
  } catch {
    // نادیده گرفتن در صورت عدم استفاده از جدول order_items
  }

  // ۳. بررسی هم‌زمان آرایه JSON اقلام در سفارش‌ها و فاکتورها
  try {
    const [allOrders, allInvoices] = await Promise.all([
      adminPb.collection("orders").getFullList({
        fields: "id,items",
        requestKey: null,
      }),
      adminPb.collection("invoices").getFullList({
        fields: "id,items,product",
        requestKey: null,
      }),
    ]);

    if (allOrders.some((ord) => itemsReferenceProduct(ord.items, productId))) {
      return true;
    }

    if (
      allInvoices.some(
        (inv) =>
          String(inv.product || "") === productId ||
          itemsReferenceProduct(inv.items, productId),
      )
    ) {
      return true;
    }
  } catch {
    return true; // احتیاط: در صورت خطای بررسی مالی اجازه حذف فیزیکی داده نمی‌شود
  }

  return false;
}

async function archiveProductSafely(
  adminPb: PocketBase,
  product: Record<string, unknown>,
  operatorName: string,
) {
  const productId = String(product.id);
  const safeId = escapePbFilterValue(productId);

  await adminPb.collection("products").update(
    productId,
    {
      isactive: false,
      stock: 0,
    },
    { requestKey: null },
  );

  // صفر کردن موجودی تمامی تنوع‌های وزنی محصول
  try {
    const variants = await adminPb.collection("product_variants").getFullList({
      filter: `product = "${safeId}"`,
      requestKey: null,
    });
    for (const v of variants) {
      await adminPb
        .collection("product_variants")
        .update(v.id, { stock: 0 }, { requestKey: null });
    }
  } catch {
    // نادیده گرفتن در صورت نبود واریانت
  }

  void createAuditLog({
    category: "stock",
    title: `آرشیو و غیرفعال‌سازی محصول: ${String(product.title || productId)}`,
    description: `محصول «${String(product.title || productId)}» به دلیل داشتن سابقه فروش، آرشیو و از ویترین فروشگاه مخفی شد (موجودی: ۰).`,
    operator: operatorName,
    level: "warning",
    targetId: productId,
    targetType: "product",
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await verifyRequestAuth(request);
    if (!auth?.isAdmin) {
      return NextResponse.json(
        {
          success: false,
          message: "دسترسی غیرمجاز. فقط مدیر می‌تواند محصول را حذف کند.",
        },
        { status: 401 },
      );
    }

    const { id } = await context.params;
    const productId = String(id || "").trim();
    if (!productId || !/^[a-zA-Z0-9_-]{5,30}$/.test(productId)) {
      return NextResponse.json(
        { success: false, message: "شناسه محصول معتبر نیست." },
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
        { success: false, message: "محصول مورد نظر در دیتابیس یافت نشد." },
        { status: 404 },
      );
    }

    const url = new URL(request.url);
    const archiveMode = url.searchParams.get("archive") === "true";
    const operatorName = String(
      auth.record.name || auth.record.email || "مدیر سیستم",
    );

    const hasSalesHistory = await checkProductHasSalesHistory(
      adminPb,
      productId,
    );

    if (hasSalesHistory) {
      if (archiveMode) {
        await archiveProductSafely(adminPb, product, operatorName);
        return NextResponse.json({
          success: true,
          archived: true,
          deleted: false,
          message:
            "محصول به دلیل سابقه فروش با موفقیت آرشیو و در فروشگاه غیرفعال شد؛ سوابق فاکتورهای قبلی دست‌نخورده باقی ماند.",
        });
      }

      return NextResponse.json(
        {
          success: false,
          hasSalesHistory: true,
          canArchive: true,
          message:
            "این محصول دارای سابقه فروش در سفارش‌ها یا فاکتورهاست و برای حفظ اطلاعات مالی مشتریان قابل حذف فیزیکی نیست. می‌توانید آن را آرشیو (غیرفعال) کنید.",
        },
        { status: 409 },
      );
    }

    // پاکسازی وابستگی‌های غیرمالی (تنوع وزنی و دیدگاه‌ها) پیش از حذف محصول
    const safeId = escapePbFilterValue(productId);

    try {
      const variants = await adminPb
        .collection("product_variants")
        .getFullList({
          filter: `product = "${safeId}"`,
          requestKey: null,
        });
      for (const v of variants) {
        await adminPb
          .collection("product_variants")
          .delete(v.id, { requestKey: null });
      }
    } catch {
      // ادامه در صورت نبود واریانت
    }

    try {
      const reviews = await adminPb.collection("product_reviews").getFullList({
        filter: `product = "${safeId}"`,
        requestKey: null,
      });
      for (const r of reviews) {
        await adminPb
          .collection("product_reviews")
          .delete(r.id, { requestKey: null });
      }
    } catch {
      // ادامه در صورت نبود دیدگاه
    }

    await adminPb
      .collection("products")
      .delete(productId, { requestKey: null });

    void createAuditLog({
      category: "stock",
      title: `حذف کامل محصول: ${String(product.title || productId)}`,
      description: `محصول «${String(product.title || productId)}» بدون سابقه فروش، به همراه تنوع‌های وزنی از دیتابیس حذف شد.`,
      operator: operatorName,
      level: "warning",
      targetId: productId,
      targetType: "product",
    });

    return NextResponse.json({
      success: true,
      deleted: true,
      archived: false,
      message: "محصول و زیرمجموعه‌های آن با موفقیت به صورت کامل حذف شدند.",
    });
  } catch (error: unknown) {
    console.error("DELETE /api/admin/products/[id] error:", error);
    return NextResponse.json(
      { success: false, message: "خطا در پردازش درخواست حذف محصول." },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await verifyRequestAuth(request);
    if (!auth?.isAdmin) {
      return NextResponse.json(
        { success: false, message: "دسترسی غیرمجاز." },
        { status: 401 },
      );
    }

    const { id } = await context.params;
    const productId = String(id || "").trim();
    if (!productId || !/^[a-zA-Z0-9_-]{5,30}$/.test(productId)) {
      return NextResponse.json(
        { success: false, message: "شناسه محصول معتبر نیست." },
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

    const operatorName = String(
      auth.record.name || auth.record.email || "مدیر سیستم",
    );
    await archiveProductSafely(adminPb, product, operatorName);

    return NextResponse.json({
      success: true,
      archived: true,
      message:
        "محصول با موفقیت آرشیو و غیرفعال شد (موجودی ۰ و نمایش در فروشگاه متوقف گردید).",
    });
  } catch (error: unknown) {
    console.error("PATCH /api/admin/products/[id] error:", error);
    return NextResponse.json(
      { success: false, message: "خطا در آرشیو و غیرفعال‌سازی محصول." },
      { status: 500 },
    );
  }
}
