import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { eq } from "drizzle-orm";
import { createApp } from "../src/app";
import { Database } from "../src/db/database";
import { shipmentAcceptances } from "../src/db/schema";

type App = Awaited<ReturnType<typeof createApp>>;

const shipmentUrl = "/shipments/SHP-001";

async function withApp(run: (app: App) => Promise<void>) {
  const app = await createApp();
  try {
    await app.init();
    await run(app);
  } finally {
    await app.close();
  }
}

async function resetAcceptance() {
  const database = new Database();
  try {
    await database.db
      .delete(shipmentAcceptances)
      .where(eq(shipmentAcceptances.shipmentId, "SHP-001"));
  } finally {
    await database.onApplicationShutdown();
  }
}

function putAcceptance(app: App, items: unknown) {
  return app.inject({
    method: "PUT",
    url: `${shipmentUrl}/acceptance`,
    headers: { "content-type": "application/json" },
    payload: JSON.stringify({ items }),
  });
}

function putRaw(app: App, body: unknown) {
  return app.inject({
    method: "PUT",
    url: `${shipmentUrl}/acceptance`,
    headers: { "content-type": "application/json" },
    payload: JSON.stringify(body),
  });
}

function getReconciliation(app: App) {
  return app.inject({ method: "GET", url: `${shipmentUrl}/reconciliation` });
}

const exampleReconciliation = {
  shipmentId: "SHP-001",
  status: "reconciled",
  items: [
    { sku: "CAP-03", expected: 0, accepted: 3, delta: 3 },
    { sku: "HOODIE-02", expected: 2, accepted: 0, delta: -2 },
    { sku: "TSHIRT-01", expected: 4, accepted: 3, delta: -1 },
  ],
};

beforeEach(resetAcceptance);

test("до приёмки возвращается awaiting_acceptance", async () => {
  await withApp(async (app) => {
    const response = await getReconciliation(app);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), {
      shipmentId: "SHP-001",
      status: "awaiting_acceptance",
      items: [],
    });
  });
});

test("приёмка сохраняется, повторный запрос идемпотентен", async () => {
  await withApp(async (app) => {
    const items = [
      { sku: "TSHIRT-01", quantity: 2 },
      { sku: "TSHIRT-01", quantity: 1 },
      { sku: "CAP-03", quantity: 3 },
    ];

    const first = await putAcceptance(app, items);
    assert.equal(first.statusCode, 200);
    assert.deepEqual(first.json(), exampleReconciliation);

    const second = await putAcceptance(app, items);
    assert.equal(second.statusCode, 200);
    assert.deepEqual(second.json(), exampleReconciliation);

    assert.deepEqual((await getReconciliation(app)).json(), exampleReconciliation);
  });
});

test("новая приёмка полностью заменяет предыдущую", async () => {
  await withApp(async (app) => {
    await putAcceptance(app, [{ sku: "CAP-03", quantity: 1 }]);

    const response = await putAcceptance(app, [
      { sku: "HOODIE-02", quantity: 2 },
      { sku: " TSHIRT-01 ", quantity: 4 },
    ]);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), {
      shipmentId: "SHP-001",
      status: "reconciled",
      items: [
        { sku: "HOODIE-02", expected: 2, accepted: 2, delta: 0 },
        { sku: "TSHIRT-01", expected: 4, accepted: 4, delta: 0 },
      ],
    });
  });
});

test("пустая приёмка подтверждает нулевое принятие", async () => {
  await withApp(async (app) => {
    await putAcceptance(app, [{ sku: "TSHIRT-01", quantity: 4 }]);

    const response = await putAcceptance(app, []);
    assert.equal(response.statusCode, 200);
    const expected = {
      shipmentId: "SHP-001",
      status: "reconciled",
      items: [
        { sku: "HOODIE-02", expected: 2, accepted: 0, delta: -2 },
        { sku: "TSHIRT-01", expected: 4, accepted: 0, delta: -4 },
      ],
    };
    assert.deepEqual(response.json(), expected);
    assert.deepEqual((await getReconciliation(app)).json(), expected);
  });
});

test("неизвестный артикул с нулевым количеством попадает в сверку", async () => {
  await withApp(async (app) => {
    const response = await putAcceptance(app, [{ sku: "CAP-03", quantity: 0 }]);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json().items, [
      { sku: "CAP-03", expected: 0, accepted: 0, delta: 0 },
      { sku: "HOODIE-02", expected: 2, accepted: 0, delta: -2 },
      { sku: "TSHIRT-01", expected: 4, accepted: 0, delta: -4 },
    ]);
  });
});

test("регистр артикула значим", async () => {
  await withApp(async (app) => {
    const response = await putAcceptance(app, [{ sku: "tshirt-01", quantity: 1 }]);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json().items, [
      { sku: "HOODIE-02", expected: 2, accepted: 0, delta: -2 },
      { sku: "TSHIRT-01", expected: 4, accepted: 0, delta: -4 },
      { sku: "tshirt-01", expected: 0, accepted: 1, delta: 1 },
    ]);
  });
});

test("принятое количество на границе safe integer сохраняется", async () => {
  await withApp(async (app) => {
    const response = await putAcceptance(app, [{ sku: "CAP-03", quantity: Number.MAX_SAFE_INTEGER }]);
    assert.equal(response.statusCode, 200);
    const cap = {
      sku: "CAP-03",
      expected: 0,
      accepted: Number.MAX_SAFE_INTEGER,
      delta: Number.MAX_SAFE_INTEGER,
    };
    assert.deepEqual(response.json().items[0], cap);
    assert.deepEqual((await getReconciliation(app)).json().items[0], cap);
  });
});

test("некорректное тело возвращает 400 с полем и строкой", async () => {
  await withApp(async (app) => {
    const scenarios: Array<{ body: unknown; field: string; row?: number }> = [
      { body: {}, field: "items" },
      { body: { items: "no" }, field: "items" },
      { body: [], field: "items" },
      { body: { items: [null] }, field: "items", row: 1 },
      { body: { items: [{ sku: "A" }] }, field: "quantity", row: 1 },
      { body: { items: [{ sku: "A", quantity: -1 }] }, field: "quantity", row: 1 },
      { body: { items: [{ sku: "A", quantity: 1.5 }] }, field: "quantity", row: 1 },
      { body: { items: [{ sku: "A", quantity: "2" }] }, field: "quantity", row: 1 },
      { body: { items: [{ sku: "A", quantity: 9007199254740992 }] }, field: "quantity", row: 1 },
      {
        body: {
          items: [
            { sku: "A", quantity: Number.MAX_SAFE_INTEGER },
            { sku: "A", quantity: 1 },
          ],
        },
        field: "quantity",
        row: 2,
      },
      { body: { items: [{ sku: "", quantity: 1 }] }, field: "sku", row: 1 },
      { body: { items: [{ sku: "   ", quantity: 1 }] }, field: "sku", row: 1 },
      { body: { items: [{ sku: 1, quantity: 1 }] }, field: "sku", row: 1 },
    ];

    for (const scenario of scenarios) {
      const response = await putRaw(app, scenario.body);
      const body = response.json();
      assert.equal(response.statusCode, 400, JSON.stringify(scenario.body));
      assert.equal(body.field, scenario.field, JSON.stringify(scenario.body));
      if (scenario.row !== undefined) {
        assert.equal(body.row, scenario.row, JSON.stringify(scenario.body));
      }
      assert.equal((await getReconciliation(app)).json().status, "awaiting_acceptance");
    }
  });
});

test("ошибка в последней строке не меняет предыдущую приёмку", async () => {
  await withApp(async (app) => {
    const accepted = {
      shipmentId: "SHP-001",
      status: "reconciled",
      items: [
        { sku: "HOODIE-02", expected: 2, accepted: 0, delta: -2 },
        { sku: "TSHIRT-01", expected: 4, accepted: 1, delta: -3 },
      ],
    };
    assert.equal((await putAcceptance(app, [{ sku: "TSHIRT-01", quantity: 1 }])).statusCode, 200);

    const response = await putAcceptance(app, [
      { sku: "CAP-03", quantity: 1 },
      { sku: "HOODIE-02", quantity: 2 },
      { sku: "TSHIRT-01", quantity: -1 },
    ]);
    assert.equal(response.statusCode, 400);
    assert.equal(response.json().row, 3);
    assert.equal(response.json().field, "quantity");

    assert.deepEqual((await getReconciliation(app)).json(), accepted);
  });
});

test("неизвестная поставка возвращает 404", async () => {
  await withApp(async (app) => {
    const putResponse = await app.inject({
      method: "PUT",
      url: "/shipments/SHP-404/acceptance",
      headers: { "content-type": "application/json" },
      payload: JSON.stringify({ items: [{ sku: "TSHIRT-01", quantity: 1 }] }),
    });
    assert.equal(putResponse.statusCode, 404);

    const getResponse = await app.inject({
      method: "GET",
      url: "/shipments/SHP-404/reconciliation",
    });
    assert.equal(getResponse.statusCode, 404);
  });
});

test("сверка доступна после перезапуска приложения", async () => {
  const expected = {
    shipmentId: "SHP-001",
    status: "reconciled",
    items: [
      { sku: "HOODIE-02", expected: 2, accepted: 2, delta: 0 },
      { sku: "TSHIRT-01", expected: 4, accepted: 0, delta: -4 },
    ],
  };

  await withApp(async (app) => {
    assert.equal((await putAcceptance(app, [{ sku: "HOODIE-02", quantity: 2 }])).statusCode, 200);
  });

  await withApp(async (app) => {
    assert.deepEqual((await getReconciliation(app)).json(), expected);
  });
});
