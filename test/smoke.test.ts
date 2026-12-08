import assert from "node:assert/strict";
import { test } from "node:test";
import { asc, eq } from "drizzle-orm";
import { createApp } from "../src/app";
import { Database } from "../src/db/database";
import { expectedItems } from "../src/db/schema";

test("сервис отвечает, а PostgreSQL содержит учебную поставку", async () => {
  const app = await createApp();
  try {
    await app.init();
    const response = await app.inject({ method: "GET", url: "/health" });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { status: "ok" });
    const items = await app.get(Database).db
      .select({ sku: expectedItems.sku, quantity: expectedItems.quantity })
      .from(expectedItems)
      .where(eq(expectedItems.shipmentId, "SHP-001"))
      .orderBy(asc(expectedItems.sku));
    assert.deepEqual(items, [
      { sku: "HOODIE-02", quantity: 2 },
      { sku: "TSHIRT-01", quantity: 4 },
    ]);
  } finally {
    await app.close();
  }
});
