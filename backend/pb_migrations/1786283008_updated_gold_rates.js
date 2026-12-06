/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_709374619")

  // update collection data
  unmarshal({
    "indexes": [
      "CREATE INDEX `idx_f5dmce2l30` ON `gold_rates` (`symbol`)"
    ]
  }, collection)

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_709374619")

  // update collection data
  unmarshal({
    "indexes": []
  }, collection)

  return app.save(collection)
})
