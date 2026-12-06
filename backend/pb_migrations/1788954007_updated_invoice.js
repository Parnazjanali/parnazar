/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_20342958")

  // update collection data
  unmarshal({
    "name": "invoices"
  }, collection)

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_20342958")

  // update collection data
  unmarshal({
    "name": "invoice"
  }, collection)

  return app.save(collection)
})
