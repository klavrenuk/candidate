CREATE TABLE "shipment_expected_items" (
	"shipment_id" text NOT NULL,
	"sku" text NOT NULL,
	"quantity" integer NOT NULL,
	CONSTRAINT "shipment_expected_items_shipment_id_sku_pk" PRIMARY KEY("shipment_id","sku"),
	CONSTRAINT "expected_quantity_nonnegative" CHECK ("shipment_expected_items"."quantity" >= 0)
);
--> statement-breakpoint
CREATE TABLE "shipments" (
	"id" text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
ALTER TABLE "shipment_expected_items" ADD CONSTRAINT "shipment_expected_items_shipment_id_shipments_id_fk" FOREIGN KEY ("shipment_id") REFERENCES "public"."shipments"("id") ON DELETE no action ON UPDATE no action;