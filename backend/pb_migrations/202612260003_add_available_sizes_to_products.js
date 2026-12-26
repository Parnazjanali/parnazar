/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("products")

  collection.fields.add(new Field({
    "autogeneratePattern": "",
    "help": "سایزها یا طول‌های مجاز محصول (با ویرگول جدا شوند، مثلاً 50, 52, 54 یا 40 سانت, 45 سانت)",
    "hidden": false,
    "id": "text_available_sizes",
    "max": 300,
    "min": 0,
    "name": "available_sizes",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": false,
    "system": false,
    "type": "text"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("products")
  collection.fields.removeById("text_available_sizes")
  return app.save(collection)
})
