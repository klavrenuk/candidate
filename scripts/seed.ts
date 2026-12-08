import { Database } from "../src/db/database";
import { expectedItems, shipments } from "../src/db/schema";

async function seed() {
  const database = new Database();
  try {
    await database.db.transaction(async (tx) => {
      await tx.insert(shipments).values({ id: "SHP-001" }).onConflictDoNothing();
      await tx.insert(expectedItems).values([
        { shipmentId: "SHP-001", sku: "TSHIRT-01", quantity: 4 },
        { shipmentId: "SHP-001", sku: "HOODIE-02", quantity: 2 },
      ]).onConflictDoNothing();
    });
  } finally {
    await database.onApplicationShutdown();
  }
}

seed().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
