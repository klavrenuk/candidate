import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { eq, sql } from "drizzle-orm";
import { Database } from "./db/database";
import { acceptedItems, expectedItems, shipmentAcceptances, shipments } from "./db/schema";

export interface ReconciliationItem {
  sku: string;
  expected: number;
  accepted: number;
  delta: number;
}

export interface Reconciliation {
  shipmentId: string;
  status: "awaiting_acceptance" | "reconciled";
  items: ReconciliationItem[];
}

interface QuantityRow {
  sku: string;
  quantity: number;
}

function badRequest(field: string, message: string, row?: number): BadRequestException {
  return new BadRequestException({
    statusCode: 400,
    error: "Bad Request",
    message,
    ...(row === undefined ? {} : { row }),
    field,
  });
}

function parseAcceptance(body: unknown): Map<string, number> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw badRequest("items", "items must be an array");
  }
  const items = (body as { items?: unknown }).items;
  if (!Array.isArray(items)) {
    throw badRequest("items", "items must be an array");
  }

  const totals = new Map<string, number>();
  for (let index = 0; index < items.length; index += 1) {
    const row = index + 1;
    const item: unknown = items[index];
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      throw badRequest("items", "each item must be an object", row);
    }
    const { sku, quantity } = item as { sku?: unknown; quantity?: unknown };
    if (typeof sku !== "string" || sku.trim() === "") {
      throw badRequest("sku", "sku must be a non-empty string", row);
    }
    if (typeof quantity !== "number" || !Number.isSafeInteger(quantity) || quantity < 0) {
      throw badRequest("quantity", "quantity must be a non-negative safe integer", row);
    }

    const normalizedSku = sku.trim();
    const total = (totals.get(normalizedSku) ?? 0) + quantity;
    if (!Number.isSafeInteger(total)) {
      throw badRequest("quantity", "quantity sum must be a safe integer", row);
    }
    totals.set(normalizedSku, total);
  }
  return totals;
}

function reconcile(shipmentId: string, expected: QuantityRow[], accepted: QuantityRow[]): Reconciliation {
  const expectedBySku = new Map(expected.map((item) => [item.sku, item.quantity]));
  const acceptedBySku = new Map(accepted.map((item) => [item.sku, item.quantity]));
  const skus = [...new Set([...expectedBySku.keys(), ...acceptedBySku.keys()])].sort();

  return {
    shipmentId,
    status: "reconciled",
    items: skus.map((sku) => {
      const expectedQuantity = expectedBySku.get(sku) ?? 0;
      const acceptedQuantity = acceptedBySku.get(sku) ?? 0;
      return {
        sku,
        expected: expectedQuantity,
        accepted: acceptedQuantity,
        delta: acceptedQuantity - expectedQuantity,
      };
    }),
  };
}

@Injectable()
export class ShipmentsService {
  constructor(private readonly database: Database) {}

  async accept(shipmentId: string, body: unknown): Promise<Reconciliation> {
    const quantities = parseAcceptance(body);

    return this.database.db.transaction(async (tx) => {
      const shipment = await tx
        .select({ id: shipments.id })
        .from(shipments)
        .where(eq(shipments.id, shipmentId))
        .for("update");
      if (shipment.length === 0) {
        throw new NotFoundException(`Shipment ${shipmentId} not found`);
      }

      await tx
        .insert(shipmentAcceptances)
        .values({ shipmentId })
        .onConflictDoUpdate({
          target: shipmentAcceptances.shipmentId,
          set: { acceptedAt: sql`now()` },
        });
      await tx.delete(acceptedItems).where(eq(acceptedItems.shipmentId, shipmentId));
      if (quantities.size > 0) {
        await tx.insert(acceptedItems).values(
          [...quantities].map(([sku, quantity]) => ({ shipmentId, sku, quantity })),
        );
      }

      const expected = await tx
        .select({ sku: expectedItems.sku, quantity: expectedItems.quantity })
        .from(expectedItems)
        .where(eq(expectedItems.shipmentId, shipmentId));

      return reconcile(
        shipmentId,
        expected,
        [...quantities].map(([sku, quantity]) => ({ sku, quantity })),
      );
    });
  }

  async reconciliation(shipmentId: string): Promise<Reconciliation> {
    const db = this.database.db;
    const shipment = await db
      .select({ id: shipments.id })
      .from(shipments)
      .where(eq(shipments.id, shipmentId));
    if (shipment.length === 0) {
      throw new NotFoundException(`Shipment ${shipmentId} not found`);
    }

    const acceptance = await db
      .select({ shipmentId: shipmentAcceptances.shipmentId })
      .from(shipmentAcceptances)
      .where(eq(shipmentAcceptances.shipmentId, shipmentId));
    if (acceptance.length === 0) {
      return { shipmentId, status: "awaiting_acceptance", items: [] };
    }

    const expected = await db
      .select({ sku: expectedItems.sku, quantity: expectedItems.quantity })
      .from(expectedItems)
      .where(eq(expectedItems.shipmentId, shipmentId));
    const accepted = await db
      .select({ sku: acceptedItems.sku, quantity: acceptedItems.quantity })
      .from(acceptedItems)
      .where(eq(acceptedItems.shipmentId, shipmentId));

    return reconcile(shipmentId, expected, accepted);
  }
}
