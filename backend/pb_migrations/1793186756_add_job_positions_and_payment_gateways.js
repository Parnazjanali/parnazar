/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  // ۱. به‌روزرسانی قوانین و فیلدهای کالکشن job_applications
  const jobApps = app.findCollectionByNameOrId("job_applications");
  if (jobApps) {
    jobApps.listRule = "";
    jobApps.viewRule = "";
    jobApps.createRule = "";
    jobApps.updateRule = "";
    jobApps.deleteRule = "";

    jobApps.fields.add(new Field({
      "name": "email",
      "type": "email",
      "required": false,
      "presentable": false,
      "system": false
    }));

    jobApps.fields.add(new Field({
      "name": "experience_years",
      "type": "text",
      "required": false,
      "presentable": false,
      "system": false
    }));

    jobApps.fields.add(new Field({
      "name": "admin_notes",
      "type": "text",
      "required": false,
      "presentable": false,
      "system": false
    }));

    app.save(jobApps);
  }

  // ۲. ایجاد کالکشن فرصت‌های شغلی (job_positions)
  const jobPositions = new Collection({
    "name": "job_positions",
    "type": "base",
    "listRule": "",
    "viewRule": "",
    "createRule": "",
    "updateRule": "",
    "deleteRule": "",
    "fields": [
      {
        "autogeneratePattern": "[a-z0-9]{15}",
        "id": "text3208210256",
        "name": "id",
        "primaryKey": true,
        "required": true,
        "system": true,
        "type": "text"
      },
      {
        "name": "title",
        "type": "text",
        "required": true,
        "system": false
      },
      {
        "name": "department",
        "type": "text",
        "required": false,
        "system": false
      },
      {
        "name": "employment_type",
        "type": "text",
        "required": false,
        "system": false
      },
      {
        "name": "location",
        "type": "text",
        "required": false,
        "system": false
      },
      {
        "name": "salary_range",
        "type": "text",
        "required": false,
        "system": false
      },
      {
        "name": "experience_level",
        "type": "text",
        "required": false,
        "system": false
      },
      {
        "name": "description",
        "type": "text",
        "required": false,
        "system": false
      },
      {
        "name": "requirements",
        "type": "text",
        "required": false,
        "system": false
      },
      {
        "name": "benefits",
        "type": "text",
        "required": false,
        "system": false
      },
      {
        "name": "is_active",
        "type": "bool",
        "required": false,
        "system": false
      },
      {
        "name": "sort_order",
        "type": "number",
        "required": false,
        "system": false
      }
    ]
  });
  app.save(jobPositions);

  // ثبت دو موقعیت شغلی پیش‌فرض
  const pos1 = new Record(jobPositions);
  pos1.set("title", "طراح طلا و جواهرات (Matrix / Rhino)");
  pos1.set("department", "طراحی و توسعه محصول");
  pos1.set("employment_type", "تمام‌وقت");
  pos1.set("location", "تهران، شعبه مرکزی / آتلیه");
  pos1.set("salary_range", "توافقی (حقوق ثابت + پاداش طرح)");
  pos1.set("experience_level", "حداقل ۲ سال سابقه کار تخصصی");
  pos1.set("description", "طراحی و مدلسازی سه‌بعدی زیورآلات و طلا با نرم‌افزارهای تخصصی ماتریکس و راینو، آشنایی با استانداردهای ریخته‌گری طلا و مخراج‌کاری سنگ.");
  pos1.set("requirements", "تسلط به نرم‌افزارهای MatrixGold یا RhinoGold، خلاقیت در طراحی کالکشن‌های مدرن و مینیمال، نمونه‌کارهای حرفه‌ای.");
  pos1.set("benefits", "بیمه تأمین اجتماعی، پاداش فروش هر کالکشن، محیط کاری حرفه‌ای و پویا، ناهار و تسهیلات رفاهی.");
  pos1.set("is_active", true);
  pos1.set("sort_order", 1);
  app.save(pos1);

  const pos2 = new Record(jobPositions);
  pos2.set("title", "کارشناس فروش و ارتباط با مشتریان گالری");
  pos2.set("department", "فروشگاه و خدمات مشتریان");
  pos2.set("employment_type", "تمام‌وقت");
  pos2.set("location", "تهران، شعبه مرکزی");
  pos2.set("salary_range", "حقوق ثابت + پورسانت فروش");
  pos2.set("experience_level", "حداقل ۱ سال سابقه فروش طلا و کالای لوکس");
  pos2.set("description", "پاسخگویی، مشاوره تخصصی انتخاب طلا و هدایا به مشتریان حضوری و آنلاین، ثبت فاکتورهای رسمی و هماهنگی ارسال.");
  pos2.set("requirements", "روابط عمومی بسیار بالا، آراستگی، فن بیان قوی، آشنایی با مظنه و محاسبات پایه طلا و اصول مشتری‌مداری.");
  pos2.set("benefits", "بیمه، پورسانت فروش عالی، دوره‌های آموزشی تخصصی طلا و سنگ‌شناسی.");
  pos2.set("is_active", true);
  pos2.set("sort_order", 2);
  app.save(pos2);

  // ۳. ایجاد کالکشن درگاه‌های پرداخت (payment_gateways)
  const paymentGateways = new Collection({
    "name": "payment_gateways",
    "type": "base",
    "listRule": "",
    "viewRule": "",
    "createRule": "",
    "updateRule": "",
    "deleteRule": "",
    "fields": [
      {
        "autogeneratePattern": "[a-z0-9]{15}",
        "id": "text3208210256",
        "name": "id",
        "primaryKey": true,
        "required": true,
        "system": true,
        "type": "text"
      },
      {
        "name": "name",
        "type": "text",
        "required": true,
        "system": false
      },
      {
        "name": "provider",
        "type": "text",
        "required": true,
        "system": false
      },
      {
        "name": "merchant_id",
        "type": "text",
        "required": false,
        "system": false
      },
      {
        "name": "terminal_id",
        "type": "text",
        "required": false,
        "system": false
      },
      {
        "name": "api_key",
        "type": "text",
        "required": false,
        "system": false
      },
      {
        "name": "username",
        "type": "text",
        "required": false,
        "system": false
      },
      {
        "name": "password",
        "type": "text",
        "required": false,
        "system": false
      },
      {
        "name": "is_sandbox",
        "type": "bool",
        "required": false,
        "system": false
      },
      {
        "name": "is_active",
        "type": "bool",
        "required": false,
        "system": false
      },
      {
        "name": "is_default",
        "type": "bool",
        "required": false,
        "system": false
      },
      {
        "name": "description",
        "type": "text",
        "required": false,
        "system": false
      },
      {
        "name": "min_amount",
        "type": "number",
        "required": false,
        "system": false
      },
      {
        "name": "max_amount",
        "type": "number",
        "required": false,
        "system": false
      },
      {
        "name": "sort_order",
        "type": "number",
        "required": false,
        "system": false
      }
    ]
  });
  app.save(paymentGateways);

  // ثبت درگاه‌های پیش‌فرض
  const gwZarinpal = new Record(paymentGateways);
  gwZarinpal.set("name", "زرین‌پال (ZarinPal)");
  gwZarinpal.set("provider", "zarinpal");
  gwZarinpal.set("merchant_id", "12345678-1234-1234-1234-123456789012");
  gwZarinpal.set("is_sandbox", true);
  gwZarinpal.set("is_active", true);
  gwZarinpal.set("is_default", true);
  gwZarinpal.set("description", "پرداخت آنلاین و امن با کلیه کارت‌های بانکی عضو شتاب از طریق درگاه پرداخت زرین‌پال");
  gwZarinpal.set("min_amount", 10000);
  gwZarinpal.set("max_amount", 500000000);
  gwZarinpal.set("sort_order", 1);
  app.save(gwZarinpal);

  const gwMellat = new Record(paymentGateways);
  gwMellat.set("name", "به‌پرداخت ملت (Mellat)");
  gwMellat.set("provider", "mellat");
  gwMellat.set("terminal_id", "");
  gwMellat.set("username", "");
  gwMellat.set("password", "");
  gwMellat.set("is_sandbox", false);
  gwMellat.set("is_active", false);
  gwMellat.set("is_default", false);
  gwMellat.set("description", "درگاه پرداخت الکترونیک بانک ملت (به‌پرداخت)");
  gwMellat.set("min_amount", 10000);
  gwMellat.set("max_amount", 500000000);
  gwMellat.set("sort_order", 2);
  app.save(gwMellat);

  const gwSadad = new Record(paymentGateways);
  gwSadad.set("name", "سداد بانک ملی (Sadad)");
  gwSadad.set("provider", "sadad");
  gwSadad.set("merchant_id", "");
  gwSadad.set("terminal_id", "");
  gwSadad.set("api_key", "");
  gwSadad.set("is_sandbox", false);
  gwSadad.set("is_active", false);
  gwSadad.set("is_default", false);
  gwSadad.set("description", "درگاه پرداخت اینترنتی شرکت پرداخت الکترونیک سداد بانک ملی ایران");
  gwSadad.set("min_amount", 10000);
  gwSadad.set("max_amount", 500000000);
  gwSadad.set("sort_order", 3);
  app.save(gwSadad);
}, (app) => {
  try {
    const jobPositions = app.findCollectionByNameOrId("job_positions");
    if (jobPositions) app.delete(jobPositions);
  } catch (e) {}

  try {
    const paymentGateways = app.findCollectionByNameOrId("payment_gateways");
    if (paymentGateways) app.delete(paymentGateways);
  } catch (e) {}
});
