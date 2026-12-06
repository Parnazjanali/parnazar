migrate((app) => {
  const collection = app.findCollectionByNameOrId("settings");

  const record = new Record(collection);

  record.set("profitMargin", 7);
  record.set("vatPercent", 9);

  record.set("defaultWagePercent", 0);
  record.set("defaultRawGoldFeePercent", 5);
  record.set("defaultStoneFeePercent", 0);
  record.set("installmentFeePercent", 0);

  record.set("roundingUnit", 1000);

  record.set("storeName", "پرزا گلد");

  record.set("allowInstallment", true);
  record.set("installmentMonths", 3);
  record.set("minInstallmentAmount", 0);
  record.set("stockReservationHours", 24);

  record.set("allowOutOfStockOrder", false);
  record.set("requireCustomerPhone", true);
  record.set("requireCustomerAddress", false);

  record.set("maintenanceMode", false);
  record.set("allowNewOrders", true);
  record.set("allowUserRegistration", true);
  record.set("requireEmailVerification", false);

  record.set("sessionTimeout", 120);
  record.set("defaultPageSize", 20);

  app.save(record);
}, (app) => {
  const collection = app.findCollectionByNameOrId("settings");

  const records = app.findRecordsByFilter(
    collection,
    "storeName = 'پرزا گلد'",
    "",
    1,
    0
  );

  if (records.length > 0) {
    app.delete(records[0]);
  }
});
