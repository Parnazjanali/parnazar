/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_951456923")

  // update field
  collection.fields.addAt(1, new Field({
    "help": "",
    "hidden": false,
    "id": "select105650625",
    "maxSelect": 0,
    "name": "category",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "انگشتر",
      "گردنبند و آویز",
      "گوشواره",
      "نیم‌ست یا ست کامل",
      "سایر ایده‌ها",
      "دستبند / النگو"
    ]
  }))

  // update field
  collection.fields.addAt(2, new Field({
    "help": "",
    "hidden": false,
    "id": "select4135248350",
    "maxSelect": 0,
    "name": "gold_color",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "زرد نباتی",
      "سفید",
      "رزگلد"
    ]
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_951456923")

  // update field
  collection.fields.addAt(1, new Field({
    "help": "",
    "hidden": false,
    "id": "select105650625",
    "maxSelect": 0,
    "name": "category",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "ring, necklace, etc."
    ]
  }))

  // update field
  collection.fields.addAt(2, new Field({
    "help": "",
    "hidden": false,
    "id": "select4135248350",
    "maxSelect": 0,
    "name": "gold_color",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "yellow, white, rose_gold"
    ]
  }))

  return app.save(collection)
})
