/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_199332750")

  // update collection data
  unmarshal({
    "deleteRule": "user = @request.auth.id\n",
    "listRule": "user = @request.auth.id\n",
    "updateRule": "user = @request.auth.id\n",
    "viewRule": "user = @request.auth.id\n"
  }, collection)

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_199332750")

  // update collection data
  unmarshal({
    "deleteRule": "@request.auth.id != \"\"\n",
    "listRule": "@request.auth.id != \"\"\n",
    "updateRule": "@request.auth.id != \"\"\n",
    "viewRule": "@request.auth.id != \"\"\n"
  }, collection)

  return app.save(collection)
})
