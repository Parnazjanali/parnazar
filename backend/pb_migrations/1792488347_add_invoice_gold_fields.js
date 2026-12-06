/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("invoices");

  collection.fields.add(new Field({
    "name": "items",
    "type": "json",
    "required": false,
    "presentable": false,
    "system": false
  }));

  collection.fields.add(new Field({
    "name": "customerName",
    "type": "text",
    "required": false,
    "presentable": false,
    "system": false
  }));

  collection.fields.add(new Field({
    "name": "customerPhone",
    "type": "text",
    "required": false,
    "presentable": false,
    "system": false
  }));

  collection.fields.add(new Field({
    "name": "customerNationalId",
    "type": "text",
    "required": false,
    "presentable": false,
    "system": false
  }));

  collection.fields.add(new Field({
    "name": "customerAddress",
    "type": "text",
    "required": false,
    "presentable": false,
    "system": false
  }));

  collection.fields.add(new Field({
    "name": "goldRate",
    "type": "number",
    "required": false,
    "presentable": false,
    "system": false
  }));

  collection.fields.add(new Field({
    "name": "totalWeight",
    "type": "number",
    "required": false,
    "presentable": false,
    "system": false
  }));

  collection.fields.add(new Field({
    "name": "wageAmount",
    "type": "number",
    "required": false,
    "presentable": false,
    "system": false
  }));

  collection.fields.add(new Field({
    "name": "profitAmount",
    "type": "number",
    "required": false,
    "presentable": false,
    "system": false
  }));

  collection.fields.add(new Field({
    "name": "taxAmount",
    "type": "number",
    "required": false,
    "presentable": false,
    "system": false
  }));

  collection.fields.add(new Field({
    "name": "notes",
    "type": "text",
    "required": false,
    "presentable": false,
    "system": false
  }));

  collection.fields.add(new Field({
    "name": "sellerName",
    "type": "text",
    "required": false,
    "presentable": false,
    "system": false
  }));

  return app.save(collection);
}, (app) => {
  const collection = app.findCollectionByNameOrId("invoices");

  collection.fields.removeByName("items");
  collection.fields.removeByName("customerName");
  collection.fields.removeByName("customerPhone");
  collection.fields.removeByName("customerNationalId");
  collection.fields.removeByName("customerAddress");
  collection.fields.removeByName("goldRate");
  collection.fields.removeByName("totalWeight");
  collection.fields.removeByName("wageAmount");
  collection.fields.removeByName("profitAmount");
  collection.fields.removeByName("taxAmount");
  collection.fields.removeByName("notes");
  collection.fields.removeByName("sellerName");

  return app.save(collection);
});
