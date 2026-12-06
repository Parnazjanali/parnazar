/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  // 1. Add metal and fixed_price fields to products collection
  try {
    const productsCol = app.findCollectionByNameOrId("products");
    let changed = false;

    if (!productsCol.fields.getByName("metal")) {
      productsCol.fields.add(new Field({
        name: "metal",
        type: "text",
        required: false,
        presentable: false,
        system: false,
      }));
      changed = true;
    }

    if (!productsCol.fields.getByName("fixed_price")) {
      productsCol.fields.add(new Field({
        name: "fixed_price",
        type: "number",
        required: false,
        presentable: false,
        system: false,
      }));
      changed = true;
    }

    if (changed) {
      app.save(productsCol);
    }
  } catch (err) {
    console.log("Could not update products fields for silver support:", err);
  }

  // 2. Ensure "silver" category exists in categories
  let silverCatId = "";
  let ringCatId = "";
  let necklaceCatId = "";
  let braceletCatId = "";
  let womenCatId = "";
  let menCatId = "";

  const categoriesCol = app.findCollectionByNameOrId("categories");
  const findOrCreateCat = (name, slug, icon) => {
    try {
      const records = app.findRecordsByFilter(categoriesCol, `slug = '${slug}'`, "", 1, 0);
      if (records.length > 0) return records[0].id;
      const rec = new Record(categoriesCol);
      rec.set("name", name);
      rec.set("slug", slug);
      rec.set("icon", icon);
      app.save(rec);
      return rec.id;
    } catch (e) {
      console.log("Category error:", slug, e);
      return "";
    }
  };

  silverCatId = findOrCreateCat("نقره", "silver", "sparkles");
  ringCatId = findOrCreateCat("انگشتر", "ring", "ring");
  necklaceCatId = findOrCreateCat("گردنبند", "necklace", "necklace");
  braceletCatId = findOrCreateCat("دستبند", "bracelet", "bracelet");
  womenCatId = findOrCreateCat("زنانه", "women", "sparkles");
  menCatId = findOrCreateCat("مردانه", "men", "shield");

  // 3. Ensure silver gram rate exists in gold_rates
  try {
    const goldRatesCol = app.findCollectionByNameOrId("gold_rates");
    const existingSilverRate = app.findRecordsByFilter(goldRatesCol, `symbol = 'IR_SILVER_925'`, "", 1, 0);
    if (existingSilverRate.length === 0) {
      const silverRateRec = new Record(goldRatesCol);
      silverRateRec.set("symbol", "IR_SILVER_925");
      silverRateRec.set("name", "نقره ۹۲۵ استرلینگ");
      silverRateRec.set("price", 350000);
      silverRateRec.set("change_percent", 0);
      silverRateRec.set("unit", "تومان");
      app.save(silverRateRec);
    }
  } catch (err) {
    console.log("Silver rate seed error:", err);
  }

  // 4. Seed initial sterling silver 925 products if none exist yet
  try {
    const productsCol = app.findCollectionByNameOrId("products");
    const existingSilverProducts = app.findRecordsByFilter(
      productsCol,
      `metal = 'silver' || sku ~ 'SLV-'`,
      "",
      1,
      0
    );

    if (existingSilverProducts.length === 0) {
      const silverSeeds = [
        {
          title: "انگشتر نقره ۹۲۵ طرح فیروزه نیشابور",
          sku: "SLV-RNG-01",
          weight: 8.4,
          karat: 925,
          metal: "silver",
          wage_percent: 25,
          profit_percent: 7,
          tax_percent: 9,
          stock: 5,
          colour: "سفید",
          lead_time_days: 0,
          isactive: true,
          short_detail: "نقره عیار ۹۲۵ استرلینگ با آبکاری رودیوم ضدحساسیت",
          description: "انگشتر دست‌ساز نقره ۹۲۵ استرلینگ با نگین فیروزه اصل نیشابور و آبکاری رودیوم درخشان جهت جلوگیری از سیاه شدن.",
          categories: [silverCatId, ringCatId, womenCatId].filter(Boolean),
        },
        {
          title: "دستبند نقره ۹۲۵ بافت کارتیر ایتالیایی",
          sku: "SLV-BRC-01",
          weight: 14.2,
          karat: 925,
          metal: "silver",
          wage_percent: 22,
          profit_percent: 7,
          tax_percent: 9,
          stock: 4,
          colour: "سفید",
          lead_time_days: 0,
          isactive: true,
          short_detail: "زنجیر دستبندی نقره ایتالیایی ۹۲۵ با قفل طوطی محکم",
          description: "دستبند کلاسیک بافت کارتیر ساخته شده از نقره خالص ۹۲۵ استرلینگ با تراش آینه‌ای و پوشش محافظ رودیوم.",
          categories: [silverCatId, braceletCatId, womenCatId, menCatId].filter(Boolean),
        },
        {
          title: "گردنبند نقره ۹۲۵ آویز اشک آبکاری رودیوم",
          sku: "SLV-NCK-01",
          weight: 6.5,
          karat: 925,
          metal: "silver",
          wage_percent: 28,
          profit_percent: 7,
          tax_percent: 9,
          stock: 6,
          colour: "سفید",
          lead_time_days: 0,
          isactive: true,
          short_detail: "ظریف و درخشان، مناسب استایل روزمره و هدیه",
          description: "گردنبند نقره ۹۲۵ استرلینگ با آویز اشک ظریف و سنگ زیرکنیای اتریشی، پرداخت‌کاری شده با رودیوم درجه یک.",
          categories: [silverCatId, necklaceCatId, womenCatId].filter(Boolean),
        },
        {
          title: "انگشتر نقره ۹۲۵ مردانه رکاب صفوی عقیق سرخ",
          sku: "SLV-MRNG-01",
          weight: 16.8,
          karat: 925,
          metal: "silver",
          wage_percent: 30,
          profit_percent: 7,
          tax_percent: 9,
          stock: 3,
          colour: "سفید",
          lead_time_days: 2,
          isactive: true,
          short_detail: "رکاب دست‌ساز صفوی نقره ۹۲۵ با عقیق سرخ طبیعی",
          description: "انگشتر فاخر مردانه با رکاب سنگین نقره عیار ۹۲۵ دست‌ساز استادکاران گالری پرنا زر و سنگ عقیق سرخ اصیل.",
          categories: [silverCatId, ringCatId, menCatId].filter(Boolean),
        },
      ];

      for (const item of silverSeeds) {
        const rec = new Record(productsCol);
        rec.set("title", item.title);
        rec.set("sku", item.sku);
        rec.set("weight", item.weight);
        rec.set("karat", item.karat);
        rec.set("metal", item.metal);
        rec.set("wage_percent", item.wage_percent);
        rec.set("profit_percent", item.profit_percent);
        rec.set("tax_percent", item.tax_percent);
        rec.set("stock", item.stock);
        rec.set("colour", item.colour);
        rec.set("lead_time_days", item.lead_time_days);
        rec.set("isactive", item.isactive);
        rec.set("short_detail", item.short_detail);
        rec.set("description", item.description);
        if (item.categories.length > 0) {
          rec.set("category", item.categories);
        }
        app.save(rec);
      }
    }
  } catch (err) {
    console.log("Silver products seed error:", err);
  }
}, (app) => {
  // Revert migration fields if rolled back
  try {
    const productsCol = app.findCollectionByNameOrId("products");
    productsCol.fields.removeByName("metal");
    productsCol.fields.removeByName("fixed_price");
    app.save(productsCol);
  } catch {}
});
