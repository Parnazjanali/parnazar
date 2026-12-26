/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("exclusive_collections")

  collection.fields.add(new Field({
    "help": "نمایش یا عدم نمایش کالکشن در سایت",
    "hidden": false,
    "id": "bool_col_is_visible",
    "name": "is_visible",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "bool"
  }))

  app.save(collection)

  // تنظیم مقدار پیش‌فرض true برای کالکشن‌های فعلی
  const records = app.findAllRecords("exclusive_collections")
  for (const rec of records) {
    rec.set("is_visible", true)
    app.save(rec)
  }
}, (app) => {
  const collection = app.findCollectionByNameOrId("exclusive_collections")
  collection.fields.removeById("bool_col_is_visible")
  return app.save(collection)
})
