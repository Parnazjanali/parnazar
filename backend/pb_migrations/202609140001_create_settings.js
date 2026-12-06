migrate((app) => {
  const collection = new Collection({
    type: "base",
    name: "settings",

    listRule: '@request.auth.id != "" && @request.auth.role = "admin"',
    viewRule: '@request.auth.id != "" && @request.auth.role = "admin"',
    createRule: '@request.auth.id != "" && @request.auth.role = "admin"',
    updateRule: '@request.auth.id != "" && @request.auth.role = "admin"',
    deleteRule: '@request.auth.id != "" && @request.auth.role = "admin"',

    fields: [
      {
        name: "profitMargin",
        type: "number",
        required: true,
        options: {
          min: 0,
          max: 100,
          noDecimal: false
        }
      },
      {
        name: "vatPercent",
        type: "number",
        required: true,
        options: {
          min: 0,
          max: 100,
          noDecimal: false
        }
      },
      {
        name: "defaultWagePercent",
        type: "number",
        required: false,
        options: {
          min: 0,
          max: 100,
          noDecimal: false
        }
      },
      {
        name: "defaultRawGoldFeePercent",
        type: "number",
        required: false,
        options: {
          min: 0,
          max: 100,
          noDecimal: false
        }
      },
      {
        name: "defaultStoneFeePercent",
        type: "number",
        required: false,
        options: {
          min: 0,
          max: 100,
          noDecimal: false
        }
      },
      {
        name: "installmentFeePercent",
        type: "number",
        required: false,
        options: {
          min: 0,
          max: 100,
          noDecimal: false
        }
      },
      {
        name: "roundingUnit",
        type: "number",
        required: false,
        options: {
          min: 0,
          max: 1000000000,
          noDecimal: true
        }
      },

      {
        name: "storeName",
        type: "text",
        required: true,
        options: {
          min: 1,
          max: 200
        }
      },
      {
        name: "storePhone",
        type: "text",
        required: false,
        options: {
          max: 50
        }
      },
      {
        name: "storeMobile",
        type: "text",
        required: false,
        options: {
          max: 50
        }
      },
      {
        name: "storeEmail",
        type: "email",
        required: false,
        options: {}
      },
      {
        name: "storeAddress",
        type: "text",
        required: false,
        options: {
          max: 1000
        }
      },
      {
        name: "storeInstagram",
        type: "text",
        required: false,
        options: {
          max: 200
        }
      },
      {
        name: "storeTelegram",
        type: "text",
        required: false,
        options: {
          max: 200
        }
      },
      {
        name: "storeBale",
        type: "text",
        required: false,
        options: {
          max: 200
        }
      },

      {
        name: "invoicePrefix",
        type: "text",
        required: false,
        options: {
          max: 50
        }
      },
      {
        name: "invoiceFooter",
        type: "text",
        required: false,
        options: {
          max: 2000
        }
      },
      {
        name: "invoiceTerms",
        type: "text",
        required: false,
        options: {
          max: 5000
        }
      },
      {
        name: "invoiceWarrantyText",
        type: "text",
        required: false,
        options: {
          max: 2000
        }
      },
      {
        name: "invoiceLogo",
        type: "file",
        required: false,
        options: {
          maxSelect: 1,
          maxSize: 5242880,
          mimeTypes: [
            "image/jpeg",
            "image/png",
            "image/webp"
          ],
          thumbs: [
            "100x100",
            "300x300"
          ],
          protected: false
        }
      },

      {
        name: "allowInstallment",
        type: "bool",
        required: false,
        options: {}
      },
      {
        name: "installmentMonths",
        type: "number",
        required: false,
        options: {
          min: 1,
          max: 60,
          noDecimal: true
        }
      },
      {
        name: "minInstallmentAmount",
        type: "number",
        required: false,
        options: {
          min: 0,
          max: 1000000000000,
          noDecimal: true
        }
      },
      {
        name: "stockReservationHours",
        type: "number",
        required: false,
        options: {
          min: 0,
          max: 720,
          noDecimal: true
        }
      },
      {
        name: "allowOutOfStockOrder",
        type: "bool",
        required: false,
        options: {}
      },
      {
        name: "requireCustomerPhone",
        type: "bool",
        required: false,
        options: {}
      },
      {
        name: "requireCustomerAddress",
        type: "bool",
        required: false,
        options: {}
      },

      {
        name: "maintenanceMode",
        type: "bool",
        required: false,
        options: {}
      },
      {
        name: "allowNewOrders",
        type: "bool",
        required: false,
        options: {}
      },
      {
        name: "allowUserRegistration",
        type: "bool",
        required: false,
        options: {}
      },
      {
        name: "requireEmailVerification",
        type: "bool",
        required: false,
        options: {}
      },
      {
        name: "sessionTimeout",
        type: "number",
        required: false,
        options: {
          min: 5,
          max: 10080,
          noDecimal: true
        }
      },
      {
        name: "defaultPageSize",
        type: "number",
        required: false,
        options: {
          min: 5,
          max: 200,
          noDecimal: true
        }
      }
    ]
  });

  app.save(collection);
}, (app) => {
  const collection = app.findCollectionByNameOrId("settings");

  if (collection) {
    app.delete(collection);
  }
});
