/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  // 1. Create exclusive_collections collection if not exists
  let col;
  try {
    col = app.findCollectionByNameOrId("exclusive_collections");
  } catch (e) {
    col = new Collection({
      name: "exclusive_collections",
      type: "base",
      listRule: "",
      viewRule: "",
      createRule: '@request.auth.id != "" && @request.auth.role = "admin"',
      updateRule: '@request.auth.id != "" && @request.auth.role = "admin"',
      deleteRule: '@request.auth.id != "" && @request.auth.role = "admin"',
      fields: [
        {
          id: "text3208210256",
          name: "id",
          type: "text",
          system: true,
          required: true,
          primaryKey: true,
          autogeneratePattern: "[a-z0-9]{15}"
        },
        {
          name: "title",
          type: "text",
          required: true
        },
        {
          name: "slug",
          type: "text",
          required: true
        },
        {
          name: "subtitle",
          type: "text"
        },
        {
          name: "description",
          type: "text"
        },
        {
          name: "story",
          type: "text"
        },
        {
          name: "image",
          type: "text"
        },
        {
          name: "featured",
          type: "bool"
        },
        {
          name: "sort_order",
          type: "number"
        },
        {
          name: "created",
          type: "autodate",
          onCreate: true,
          onUpdate: false
        },
        {
          name: "updated",
          type: "autodate",
          onCreate: true,
          onUpdate: true
        }
      ]
    });
    app.save(col);
  }

  // 2. Add collection_slug to products collection if missing
  try {
    const productsCol = app.findCollectionByNameOrId("products");
    if (!productsCol.fields.getByName("collection_slug")) {
      productsCol.fields.add(new Field({
        name: "collection_slug",
        type: "text",
        required: false
      }));
      app.save(productsCol);
    }
  } catch (err) {
    console.log("Could not update products fields:", err);
  }

  // 3. Ensure categories exist
  const categoriesCol = app.findCollectionByNameOrId("categories");
  const ensureCategory = (name, slug, icon) => {
    try {
      const records = app.findRecordsByFilter(categoriesCol, `slug = '${slug}'`, "", 1, 0);
      if (records.length === 0) {
        const catRecord = new Record(categoriesCol);
        catRecord.set("name", name);
        catRecord.set("slug", slug);
        catRecord.set("icon", icon);
        app.save(catRecord);
        return catRecord;
      }
      return records[0];
    } catch (e) {
      return null;
    }
  };

  const catWomen = ensureCategory("زنانه", "women", "sparkles");
  const catMen = ensureCategory("مردانه", "men", "shield");
  const catKids = ensureCategory("کودک و نوزاد", "kids", "baby");
  const catNecklace = ensureCategory("گردنبند", "necklace", "necklace");
  const catRing = ensureCategory("انگشتر", "ring", "ring");
  const catBracelet = ensureCategory("دستبند", "bracelet", "bracelet");
  const catEarring = ensureCategory("گوشواره", "earring", "earring");
  const catBangle = ensureCategory("النگو و تک‌پوش", "bangle", "circle");
  const catPendant = ensureCategory("پلاک و مدال", "pendant", "gem");
  const catChain = ensureCategory("زنجیر طلا", "chain", "link");
  const catSet = ensureCategory("سرویس و نیم‌ست", "set", "crown");
  const catBridal = ensureCategory("کالکشن عروس", "bridal", "heart");
  const catMinimal = ensureCategory("مینیمال روزمره", "minimal", "sun");

  // 4. Seed exclusive collections
  const seedCollections = [
    {
      title: "کالکشن نسیما",
      slug: "nasima",
      subtitle: "لطافت باد ملایم و انحناهای طلایی",
      description: "ترکیب انحناهای ارگانیک و درخشش طلای ۱۸ عیار با الهام از نسیم بهاری بر شاخه‌های سرو.",
      story: "در طراحی کالکشن نسیما، از حرکت سیال و رقص باد در میان شاخه‌های سرو الهام گرفته‌ایم. هر قطعه با ظرافتی مثال‌زدنی و پولیش آینه‌ای ساخته شده تا نوری نرم و دلنشین بازتاب دهد و هویتی مدرن و بی‌تکرار به استایل شما ببخشد.",
      featured: true,
      sort_order: 1,
      image: "/banner.webp"
    },
    {
      title: "کالکشن صحرا",
      slug: "sahra",
      subtitle: "گرما، شکوه و وسعت بیکران افق",
      description: "بافت‌های طلایی مات و خطوط مواج الهام‌گرفته از تپه‌های ماسه‌ای کویر.",
      story: "کالکشن صحرا بازتابی از سکوت و عظمت کویر لوت است. بافت‌های شنی و مات‌کاری‌های دستی در کنار تراش‌های براق طلای زرد، حسی از اصالت خاورمیانه‌ای و گرمای بی‌پایان به همراه دارند.",
      featured: true,
      sort_order: 2,
      image: "/header.webp"
    },
    {
      title: "کالکشن دلبر",
      slug: "delbar",
      subtitle: "عناوین ظریف، عاشقانه و مینیمال",
      description: "قطعات سبک، احساسی و مناسب استفاده روزمره و هدیه‌های خاص.",
      story: "دلبر برای کسانی طراحی شده که زیبایی را در سادگی مطلق جستجو می‌کنند. خطوط مینیمال، نگین‌های درخشان و اتصالات دست‌ساز اختصاصی، این مجموعه را انتخابی جاودانه برای هر روز زندگی بدل کرده است.",
      featured: true,
      sort_order: 3,
      image: "/gold.webp"
    },
    {
      title: "کالکشن آرونا",
      slug: "arona",
      subtitle: "شکوه سنگ‌های اصیل و زرگری کلاسیک",
      description: "هم‌نشینی یاقوت، زمرد و مروارید با طلای ۱۸ عیار و مخراج‌کاری فاخر.",
      story: "آرونا روایت هنر فاخر و سلطنتی است؛ شاهکارهایی با دست‌سازه‌های پرکار و مخراج‌کاری استادانه که پیوندی میان گذشته‌ی پرشکوه ایران و هنر معاصر طلاسازی برقرار می‌سازد.",
      featured: true,
      sort_order: 4,
      image: "/banner.webp"
    },
    {
      title: "کالکشن سرو",
      slug: "sarv",
      subtitle: "نماد استواری، حیات و جاودانگی",
      description: "مجموعه امضا و پرچمدار پرنا زر، با نماد سرو ایرانی.",
      story: "سرو در فرهنگ ایرانی نماد آزادگی، پایداری و جاودانگی است. این کالکشن اختصاصی هویت بصری پرنا زر را در قالب گوشواره‌ها، پلاک‌ها و دستبندهای فاخر به تصویر می‌کشد.",
      featured: true,
      sort_order: 5,
      image: "/header.webp"
    }
  ];

  for (const item of seedCollections) {
    try {
      const existing = app.findRecordsByFilter(col, `slug = '${item.slug}'`, "", 1, 0);
      if (existing.length === 0) {
        const rec = new Record(col);
        rec.set("title", item.title);
        rec.set("slug", item.slug);
        rec.set("subtitle", item.subtitle);
        rec.set("description", item.description);
        rec.set("story", item.story);
        rec.set("featured", item.featured);
        rec.set("sort_order", item.sort_order);
        rec.set("image", item.image);
        app.save(rec);
      }
    } catch (e) {
      console.log("Error seeding collection:", e);
    }
  }

  // 5. Update existing products and seed more products with proper categories & collection_slug
  const productsCol = app.findCollectionByNameOrId("products");

  // Helper to update a product
  const updateProduct = (titleMatch, catSlugs, collectionSlug) => {
    try {
      const records = app.findRecordsByFilter(productsCol, `title ~ '${titleMatch}'`, "", 1, 0);
      if (records.length > 0) {
        const prod = records[0];
        const catIds = [];
        for (const s of catSlugs) {
          const c = app.findRecordsByFilter(categoriesCol, `slug = '${s}'`, "", 1, 0);
          if (c.length > 0) catIds.push(c[0].id);
        }
        prod.set("category", catIds);
        if (collectionSlug) prod.set("collection_slug", collectionSlug);
        app.save(prod);
      }
    } catch (e) {}
  };

  updateProduct("هرینگبون", ["women", "necklace"], "nasima");
  updateProduct("ایران", ["women", "necklace"], "sarv");
  updateProduct("کارتیه", ["women", "ring"], "nasima");
  updateProduct("قلب", ["women", "ring", "daily"], "delbar");
  updateProduct("مارشال", ["women", "bracelet", "daily"], "delbar");
  updateProduct("لرستان", ["men", "ring"], "sahra");

  // Seed complementary products if they do not exist
  const newProducts = [
    {
      title: "گردنبند نسیما طرح ترنج",
      categorySlugs: ["women", "necklace"],
      collectionSlug: "nasima",
      weight: 5.42,
      karat: 18,
      wage_percent: 13,
      profit_percent: 7,
      tax_percent: 9,
      isactive: true,
      description: "گردنبند دست‌ساز طلای ۱۸ عیار با انحناهای نرم و الهام از ترنج سنتی با تراش‌های مدرن نسیما.",
      short_detail: "طراحی اختصاصی نسیما، طلای ۱۸ عیار استاندارد",
      sku: "NSM-NCK-01",
      stock: 5,
      colour: "زرد"
    },
    {
      title: "گردنبند مهتابی دلبر",
      categorySlugs: ["women", "necklace", "minimal"],
      collectionSlug: "delbar",
      weight: 3.80,
      karat: 18,
      wage_percent: 12,
      profit_percent: 7,
      tax_percent: 9,
      isactive: true,
      description: "گردنبند مینیمال با آویز هلال ماه و نشان قلب پنهان، ساخته شده از طلای زرد ۱۸ عیار.",
      short_detail: "مینیمال روزمره، وزن سبک مناسب هدیه",
      sku: "DLB-NCK-02",
      stock: 8,
      colour: "زرد"
    },
    {
      title: "گوشواره حلقه‌ای صحرا",
      categorySlugs: ["women", "earring"],
      collectionSlug: "sahra",
      weight: 4.15,
      karat: 18,
      wage_percent: 14,
      profit_percent: 7,
      tax_percent: 9,
      isactive: true,
      description: "گوشواره حلقه‌ای با بافت ماسه‌ای مات و شیارهای براق طلایی الهام‌گرفته از کویر.",
      short_detail: "بافت مات شنی دست‌ساز، قفل محکم ضدحساسیت",
      sku: "SHR-EAR-01",
      stock: 4,
      colour: "زرد"
    },
    {
      title: "دستبند بافته نسیما",
      categorySlugs: ["women", "bracelet"],
      collectionSlug: "nasima",
      weight: 6.80,
      karat: 18,
      wage_percent: 12,
      profit_percent: 7,
      tax_percent: 9,
      isactive: true,
      description: "دستبند بافت ظریف و منعطف طلای ۱۸ عیار با رقص نور فوق‌العاده و جلوه چشمگیر.",
      short_detail: "بافت نرم و انعطاف‌پذیر با پولیش آینه‌ای",
      sku: "NSM-BRC-01",
      stock: 3,
      colour: "زرد"
    },
    {
      title: "دستبند چرم طبیعی با پلاک طلای صحرا",
      categorySlugs: ["men", "bracelet"],
      collectionSlug: "sahra",
      weight: 2.85,
      karat: 18,
      wage_percent: 15,
      profit_percent: 7,
      tax_percent: 9,
      isactive: true,
      description: "دستبند مردانه فاخر با چرم گاوی درجه یک و پلاک طلای ۱۸ عیار مات با نقش بافت سنگین.",
      short_detail: "چرم طبیعی دست‌دوز، طلای ۱۸ عیار اصیل",
      sku: "SHR-MBRC-01",
      stock: 6,
      colour: "زرد"
    },
    {
      title: "زنجیر ونیزی مردانه",
      categorySlugs: ["men", "chain"],
      collectionSlug: "sarv",
      weight: 12.30,
      karat: 18,
      wage_percent: 11,
      profit_percent: 7,
      tax_percent: 9,
      isactive: true,
      description: "زنجیر کلاسیک و مقاوم ونیزی با ضخامت ۲.۵ میلی‌متر و قفل فولادی با روکش طلا.",
      short_detail: "بافت محکم و مستحکم، مناسب استفاده مداوم",
      sku: "SRV-CHN-01",
      stock: 2,
      colour: "زرد"
    },
    {
      title: "پلاک فرشته و سنجاق طلا کودک",
      categorySlugs: ["kids", "pendant"],
      collectionSlug: "delbar",
      weight: 1.45,
      karat: 18,
      wage_percent: 16,
      profit_percent: 7,
      tax_percent: 9,
      isactive: true,
      description: "پلاک نوزادی و سنجاق طلای ۱۸ عیار با لبه‌های کاملاً نرم و استاندارد ایمن کودک.",
      short_detail: "لبه‌های صیقلی بدون تیزی، ایمن برای نوزاد",
      sku: "DLB-KID-01",
      stock: 7,
      colour: "زرد"
    },
    {
      title: "سرویس مجلل زمرد آرونا",
      categorySlugs: ["women", "set", "bridal"],
      collectionSlug: "arona",
      weight: 34.20,
      karat: 18,
      wage_percent: 12,
      profit_percent: 7,
      tax_percent: 9,
      isactive: true,
      description: "سرویس کامل شامل گردنبند، گوشواره، دستبند و انگشتر با مخراج‌کاری زمرد سنتتیک درجه یک کلمبیا.",
      short_detail: "سرویس کامل سلطنتی، مناسب مراسم عقد و عروسی",
      sku: "ARN-SET-01",
      stock: 1,
      colour: "زرد"
    }
  ];

  for (const np of newProducts) {
    try {
      const existing = app.findRecordsByFilter(productsCol, `sku = '${np.sku}'`, "", 1, 0);
      if (existing.length === 0) {
        const r = new Record(productsCol);
        r.set("title", np.title);
        r.set("sku", np.sku);
        r.set("weight", np.weight);
        r.set("karat", np.karat);
        r.set("wage_percent", np.wage_percent);
        r.set("profit_percent", np.profit_percent);
        r.set("tax_percent", np.tax_percent);
        r.set("isactive", np.isactive);
        r.set("description", np.description);
        r.set("short_detail", np.short_detail);
        r.set("stock", np.stock);
        r.set("colour", np.colour);
        r.set("collection_slug", np.collectionSlug);

        const catIds = [];
        for (const slug of np.categorySlugs) {
          const c = app.findRecordsByFilter(categoriesCol, `slug = '${slug}'`, "", 1, 0);
          if (c.length > 0) catIds.push(c[0].id);
        }
        r.set("category", catIds);
        app.save(r);
      }
    } catch (e) {
      console.log("Error creating new product:", e);
    }
  }
}, (app) => {
  try {
    const col = app.findCollectionByNameOrId("exclusive_collections");
    app.delete(col);
  } catch (e) {}
});
