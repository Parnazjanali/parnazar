import fs from "node:fs/promises";
import path from "node:path";
import { type NextRequest, NextResponse } from "next/server";
import { getAdminPb } from "@/lib/pocketbase";
import { verifyRequestAuth } from "@/lib/server-auth";

const MAX_FONT_BYTES = 5 * 1024 * 1024; // حداکثر ۵ مگابایت

function hasValidFontMagicBytes(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 4) return false;

  const b0 = buffer[0];
  const b1 = buffer[1];
  const b2 = buffer[2];
  const b3 = buffer[3];

  if (ext === ".woff2") {
    // 'wOF2'
    return b0 === 0x77 && b1 === 0x4f && b2 === 0x46 && b3 === 0x32;
  }
  if (ext === ".woff") {
    // 'wOFF'
    return b0 === 0x77 && b1 === 0x4f && b2 === 0x46 && b3 === 0x46;
  }
  if (ext === ".otf") {
    // 'OTTO'
    return b0 === 0x4f && b1 === 0x54 && b2 === 0x54 && b3 === 0x4f;
  }
  if (ext === ".ttf") {
    // TrueType (00 01 00 00) or Apple 'true'
    const isSfnt = b0 === 0x00 && b1 === 0x01 && b2 === 0x00 && b3 === 0x00;
    const isAppleTrue =
      b0 === 0x74 && b1 === 0x72 && b2 === 0x75 && b3 === 0x65;
    return isSfnt || isAppleTrue;
  }

  return false;
}

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyRequestAuth(request);

    if (!auth?.isAdmin) {
      return NextResponse.json(
        { error: "دسترسی غیرمجاز. فقط مدیران می‌توانند فونت آپلود کنند." },
        { status: 401 },
      );
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const fontName = (formData.get("name") as string)?.trim() || "";
    const fontFamily = (formData.get("family") as string)?.trim() || "";

    if (!file || typeof file === "string") {
      return NextResponse.json(
        { error: "هیچ فایلی برای آپلود انتخاب نشده است." },
        { status: 400 },
      );
    }

    if (file.size <= 0 || file.size > MAX_FONT_BYTES) {
      return NextResponse.json(
        { error: "حجم فایل فونت باید بین ۱ بایت تا حداکثر ۵ مگابایت باشد." },
        { status: 400 },
      );
    }

    const originalName = file.name || "font.woff2";
    const ext = path.extname(originalName).toLowerCase();
    const allowedExtensions = [".woff2", ".woff", ".ttf", ".otf"];

    if (!allowedExtensions.includes(ext)) {
      return NextResponse.json(
        {
          error: `فرمت فایل غیرمجاز است. فرمت‌های مجاز: ${allowedExtensions.join(", ")}`,
        },
        { status: 400 },
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_FONT_BYTES) {
      return NextResponse.json(
        { error: "حجم فایل از سقف مجاز ۵ مگابایت بیشتر است." },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(arrayBuffer);
    if (!hasValidFontMagicBytes(buffer, ext)) {
      return NextResponse.json(
        {
          error:
            "ساختار باینری فایل فونت نامعتبر است یا با پسوند مطابقت ندارد.",
        },
        { status: 400 },
      );
    }

    const baseName = path
      .basename(originalName, ext)
      .replace(/[^a-zA-Z0-9_\-\u0600-\u06FF]/g, "_");
    const safeFamily = (fontFamily || baseName).replace(/[^a-zA-Z0-9_-]/g, "");
    const safeName = fontName || baseName;

    const timestamp = Date.now();
    const fileName = `${safeFamily.toLowerCase() || "custom-font"}-${timestamp}${ext}`;
    const uploadDir = path.join(process.cwd(), "public", "fonts", "custom");

    await fs.mkdir(uploadDir, { recursive: true });
    const filePath = path.join(uploadDir, fileName);
    await fs.writeFile(filePath, buffer);

    const publicUrl = `/fonts/custom/${fileName}`;
    const formatName =
      ext === ".woff2"
        ? "woff2"
        : ext === ".woff"
          ? "woff"
          : ext === ".otf"
            ? "opentype"
            : "truetype";

    const newFont = {
      id: `font_${timestamp}`,
      name: safeName,
      family: safeFamily || `CustomFont_${timestamp}`,
      url: publicUrl,
      format: formatName,
      createdAt: new Date().toISOString(),
    };

    try {
      const adminPb = await getAdminPb();
      const records = await adminPb.collection("settings").getList(1, 1, {
        sort: "-id",
        requestKey: null,
      });
      if (records.items.length) {
        const settingsRecord = records.items[0];
        let existingCustomFonts: Array<{
          id: string;
          name: string;
          family: string;
          url: string;
          format?: string;
        }> = [];
        try {
          if (Array.isArray(settingsRecord.customFonts)) {
            existingCustomFonts = settingsRecord.customFonts;
          } else if (
            typeof settingsRecord.customFonts === "string" &&
            settingsRecord.customFonts
          ) {
            existingCustomFonts = JSON.parse(settingsRecord.customFonts);
          }
        } catch {
          existingCustomFonts = [];
        }

        const updatedCustomFonts = [...existingCustomFonts, newFont];
        await adminPb.collection("settings").update(settingsRecord.id, {
          customFonts: updatedCustomFonts,
        });
      }
    } catch (pbError) {
      console.warn(
        "Could not save custom font to settings record automatically:",
        pbError,
      );
    }

    return NextResponse.json({
      success: true,
      font: newFont,
    });
  } catch (error) {
    console.error("POST /api/admin/fonts/upload error:", error);
    return NextResponse.json(
      { error: "خطا در آپلود و ذخیره‌سازی فایل فونت." },
      { status: 500 },
    );
  }
}
