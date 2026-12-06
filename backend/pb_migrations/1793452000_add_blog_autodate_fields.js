/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const col = app.findCollectionByNameOrId("blog_posts");
  if (col) {
    if (!col.fields.getByName("created")) {
      col.fields.add(new Field({
        name: "created",
        type: "autodate",
        onCreate: true,
        onUpdate: false,
      }));
    }
    if (!col.fields.getByName("updated")) {
      col.fields.add(new Field({
        name: "updated",
        type: "autodate",
        onCreate: true,
        onUpdate: true,
      }));
    }
    app.save(col);
  }
});
