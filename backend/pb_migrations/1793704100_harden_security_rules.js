/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const adminOnly = '@request.auth.id != "" && @request.auth.role = "admin"';

  // 1. payment_gateways: Secure credentials completely to admin only
  const paymentGateways = app.findCollectionByNameOrId("payment_gateways");
  if (paymentGateways) {
    paymentGateways.listRule = adminOnly;
    paymentGateways.viewRule = adminOnly;
    paymentGateways.createRule = adminOnly;
    paymentGateways.updateRule = adminOnly;
    paymentGateways.deleteRule = adminOnly;
    app.save(paymentGateways);
  }

  // 2. orders: IDOR & tampering prevention (owner or admin for view/list, server/admin only to create/update/delete)
  const orders = app.findCollectionByNameOrId("orders");
  if (orders) {
    orders.listRule = 'user = @request.auth.id || @request.auth.role = "admin"';
    orders.viewRule = 'user = @request.auth.id || @request.auth.role = "admin"';
    orders.createRule = adminOnly;
    orders.updateRule = adminOnly;
    orders.deleteRule = adminOnly;
    app.save(orders);
  }

  // 3. invoices: Owner or admin for view/list, admin only for create/update/delete
  const invoices = app.findCollectionByNameOrId("invoices");
  if (invoices) {
    invoices.listRule = 'user = @request.auth.id || @request.auth.role = "admin"';
    invoices.viewRule = 'user = @request.auth.id || @request.auth.role = "admin"';
    invoices.createRule = adminOnly;
    invoices.updateRule = adminOnly;
    invoices.deleteRule = adminOnly;
    app.save(invoices);
  }

  // 4. settlements: Internal accounting - admin only
  const settlements = app.findCollectionByNameOrId("settlements");
  if (settlements) {
    settlements.listRule = adminOnly;
    settlements.viewRule = adminOnly;
    settlements.createRule = adminOnly;
    settlements.updateRule = adminOnly;
    settlements.deleteRule = adminOnly;
    app.save(settlements);
  }

  // 5. products & product_variants: Public read, Admin write
  const products = app.findCollectionByNameOrId("products");
  if (products) {
    products.listRule = "";
    products.viewRule = "";
    products.createRule = adminOnly;
    products.updateRule = adminOnly;
    products.deleteRule = adminOnly;
    app.save(products);
  }

  const productVariants = app.findCollectionByNameOrId("product_variants");
  if (productVariants) {
    productVariants.listRule = "";
    productVariants.viewRule = "";
    productVariants.createRule = adminOnly;
    productVariants.updateRule = adminOnly;
    productVariants.deleteRule = adminOnly;
    app.save(productVariants);
  }

  // 6. categories: Public read, Admin write
  const categories = app.findCollectionByNameOrId("categories");
  if (categories) {
    categories.listRule = "";
    categories.viewRule = "";
    categories.createRule = adminOnly;
    categories.updateRule = adminOnly;
    categories.deleteRule = adminOnly;
    app.save(categories);
  }

  // 7. job_positions & job_applications:
  const jobPositions = app.findCollectionByNameOrId("job_positions");
  if (jobPositions) {
    jobPositions.listRule = "";
    jobPositions.viewRule = "";
    jobPositions.createRule = adminOnly;
    jobPositions.updateRule = adminOnly;
    jobPositions.deleteRule = adminOnly;
    app.save(jobPositions);
  }

  const jobApps = app.findCollectionByNameOrId("job_applications");
  if (jobApps) {
    jobApps.listRule = adminOnly;
    jobApps.viewRule = adminOnly;
    jobApps.createRule = ""; // public can submit applications
    jobApps.updateRule = adminOnly;
    jobApps.deleteRule = adminOnly;
    app.save(jobApps);
  }

  // 8. blog_posts: Public read, Admin write
  const blogPosts = app.findCollectionByNameOrId("blog_posts");
  if (blogPosts) {
    blogPosts.listRule = "";
    blogPosts.viewRule = "";
    blogPosts.createRule = adminOnly;
    blogPosts.updateRule = adminOnly;
    blogPosts.deleteRule = adminOnly;
    app.save(blogPosts);
  }

  // 9. custom_orders: Public can create, Admin view/manage
  const customOrders = app.findCollectionByNameOrId("custom_orders");
  if (customOrders) {
    customOrders.listRule = adminOnly;
    customOrders.viewRule = adminOnly;
    customOrders.createRule = "";
    customOrders.updateRule = adminOnly;
    customOrders.deleteRule = adminOnly;
    app.save(customOrders);
  }

  // 10. addresses: Owner or admin
  const addresses = app.findCollectionByNameOrId("addresses");
  if (addresses) {
    addresses.listRule = 'user = @request.auth.id || @request.auth.role = "admin"';
    addresses.viewRule = 'user = @request.auth.id || @request.auth.role = "admin"';
    addresses.createRule = '@request.auth.id != ""';
    addresses.updateRule = 'user = @request.auth.id || @request.auth.role = "admin"';
    addresses.deleteRule = 'user = @request.auth.id || @request.auth.role = "admin"';
    app.save(addresses);
  }

  // 11. users: Privilege escalation prevention
  const users = app.findCollectionByNameOrId("users");
  if (users) {
    users.listRule = adminOnly;
    users.viewRule = 'id = @request.auth.id || @request.auth.role = "admin"';
    users.createRule = '@request.body.role:isset = false || @request.body.role = "user"';
    users.updateRule = 'id = @request.auth.id && (@request.body.role:isset = false || @request.body.role = @request.auth.role) || @request.auth.role = "admin"';
    users.deleteRule = adminOnly;
    app.save(users);
  }
});
