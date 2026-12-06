/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_237487986")

  // remove field
  collection.fields.removeById("number1524927470")

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_237487986")

  // add field
  collection.fields.addAt(1, new Field({
    "help": "",
    "hidden": false,
    "id": "number1524927470",
    "max": null,
    "min": null,
    "name": "gold_price",
    "onlyInt": false,
    "presentable": false,
    "required": false,
    "system": false,
    "type": "number"
  }))

  return app.save(collection)
})
