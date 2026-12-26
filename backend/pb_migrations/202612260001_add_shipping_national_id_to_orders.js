/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("orders")

  // add field
  collection.fields.add(new Field({
    "autogeneratePattern": "",
    "help": "",
    "hidden": false,
    "id": "text_shipping_nat_id",
    "max": 10,
    "min": 0,
    "name": "shippingNationalId",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": false,
    "system": false,
    "type": "text"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("orders")

  // remove field
  collection.fields.removeById("text_shipping_nat_id")

  return app.save(collection)
})
