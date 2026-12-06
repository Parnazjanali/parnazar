/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const productsCol = app.findCollectionByNameOrId("products");
  const usersCol = app.findCollectionByNameOrId("users");

  let reviewsCol;
  try {
    reviewsCol = app.findCollectionByNameOrId("product_reviews");
  } catch {
    reviewsCol = new Collection({
      name: "product_reviews",
      type: "base",
      listRule: "",
      viewRule: "",
      createRule: '@request.auth.id != "" && @request.auth.id = user',
      updateRule: 'user = @request.auth.id || @request.auth.role = "admin"',
      deleteRule: 'user = @request.auth.id || @request.auth.role = "admin"',
      fields: [
        {
          autogeneratePattern: "[a-z0-9]{15}",
          id: "text3208210256",
          name: "id",
          primaryKey: true,
          required: true,
          system: true,
          type: "text",
        },
        {
          name: "product",
          type: "relation",
          required: true,
          system: false,
          collectionId: productsCol.id,
          cascadeDelete: true,
          maxSelect: 1,
          minSelect: 1,
        },
        {
          name: "user",
          type: "relation",
          required: true,
          system: false,
          collectionId: usersCol.id,
          cascadeDelete: false,
          maxSelect: 1,
          minSelect: 1,
        },
        {
          name: "authorName",
          type: "text",
          required: true,
          system: false,
        },
        {
          name: "rating",
          type: "number",
          required: true,
          system: false,
          min: 1,
          max: 5,
          onlyInt: true,
        },
        {
          name: "comment",
          type: "text",
          required: true,
          system: false,
        },
        {
          name: "created",
          type: "autodate",
          onCreate: true,
          onUpdate: false,
          system: false,
        },
        {
          name: "updated",
          type: "autodate",
          onCreate: true,
          onUpdate: true,
          system: false,
        },
      ],
    });
    app.save(reviewsCol);
  }
}, (app) => {
  try {
    const col = app.findCollectionByNameOrId("product_reviews");
    app.delete(col);
  } catch {}
});
