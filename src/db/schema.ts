import { sql } from "drizzle-orm";
import { bigint, check, integer, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

export const shipments = pgTable("shipments", {
  id: text("id").primaryKey(),
});

export const shipmentAcceptances = pgTable("shipment_acceptances", {
  shipmentId: text("shipment_id").primaryKey().references(() => shipments.id),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }).notNull().defaultNow(),
});

export const acceptedItems = pgTable("shipment_accepted_items", {
  shipmentId: text("shipment_id").notNull().references(() => shipmentAcceptances.shipmentId, { onDelete: "cascade" }),
  sku: text("sku").notNull(),
  quantity: bigint("quantity", { mode: "number" }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.shipmentId, t.sku] }),
  check("accepted_quantity_nonnegative", sql`${t.quantity} >= 0`),
]);

export const expectedItems = pgTable("shipment_expected_items", {
  shipmentId: text("shipment_id").notNull().references(() => shipments.id),
  sku: text("sku").notNull(),
  quantity: integer("quantity").notNull(),
}, (t) => [
  primaryKey({ columns: [t.shipmentId, t.sku] }),
  check("expected_quantity_nonnegative", sql`${t.quantity} >= 0`),
]);
