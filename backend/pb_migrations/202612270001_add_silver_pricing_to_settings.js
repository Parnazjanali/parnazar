/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("settings")

  collection.fields.add(new Field({
    "hidden": false,
    "id": "num_silver_profit",
    "max": 100,
    "min": 0,
    "name": "silverProfitMargin",
    "onlyInt": false,
    "presentable": false,
    "required": false,
    "system": false,
    "type": "number"
  }))

  collection.fields.add(new Field({
    "hidden": false,
    "id": "num_silver_vat",
    "max": 100,
    "min": 0,
    "name": "silverVatPercent",
    "onlyInt": false,
    "presentable": false,
    "required": false,
    "system": false,
    "type": "number"
  }))

  collection.fields.add(new Field({
    "hidden": false,
    "id": "num_silver_wage",
    "max": 500,
    "min": 0,
    "name": "silverDefaultWagePercent",
    "onlyInt": false,
    "presentable": false,
    "required": false,
    "system": false,
    "type": "number"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("settings")
  collection.fields.removeById("num_silver_profit")
  collection.fields.removeById("num_silver_vat")
  collection.fields.removeById("num_silver_wage")
  return app.save(collection)
})
