/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const adminOnly = '@request.auth.id != "" && @request.auth.role = "admin"';

  const orders = app.findCollectionByNameOrId("orders");
  if (!orders) return;

  // جلوگیری از ثبت سفارش و دستکاری مبلغ/وضعیت پرداخت مستقیم از سمت کلاینت
  orders.listRule = 'user = @request.auth.id || @request.auth.role = "admin"';
  orders.viewRule = 'user = @request.auth.id || @request.auth.role = "admin"';
  orders.createRule = adminOnly;
  orders.updateRule = adminOnly;
  orders.deleteRule = adminOnly;

  const extraFields = [
    { name: "paymentAuthority", type: "text" },
    { name: "paymentRefId", type: "text" },
    { name: "paidAmount", type: "number" },
    { name: "pendingPaymentAmount", type: "number" },
    { name: "pendingInstallmentNumber", type: "number" },
    { name: "paidInstallments", type: "json" },
  ];

  for (const def of extraFields) {
    if (!orders.fields.getByName(def.name)) {
      orders.fields.add(
        new Field({
          name: def.name,
          type: def.type,
          required: false,
          presentable: false,
          system: false,
        })
      );
    }
  }

  app.save(orders);
}, (app) => {
  try {
    const orders = app.findCollectionByNameOrId("orders");
    if (orders) {
      orders.createRule = '@request.auth.id != ""';
      app.save(orders);
    }
  } catch {}
});
