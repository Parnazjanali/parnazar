/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_20342958")

  // add field
  collection.fields.addAt(7, new Field({
    "help": "",
    "hidden": false,
    "id": "select2715662852",
    "maxSelect": 0,
    "name": "paymentStatus",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "unpaid",
      "partial",
      "paid",
      "refunded"
    ]
  }))

  // add field
  collection.fields.addAt(8, new Field({
    "help": "",
    "hidden": false,
    "id": "number3789599758",
    "max": null,
    "min": null,
    "name": "discount",
    "onlyInt": false,
    "presentable": false,
    "required": false,
    "system": false,
    "type": "number"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_20342958")

  // remove field
  collection.fields.removeById("select2715662852")

  // remove field
  collection.fields.removeById("number3789599758")

  return app.save(collection)
})
