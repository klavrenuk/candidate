CREATE TABLE "shipment_accepted_items" (
	"shipment_id" text NOT NULL,
	"sku" text NOT NULL,
	"quantity" bigint NOT NULL,
	CONSTRAINT "shipment_accepted_items_shipment_id_sku_pk" PRIMARY KEY("shipment_id","sku"),
	CONSTRAINT "accepted_quantity_nonnegative" CHECK ("shipment_accepted_items"."quantity" >= 0)
);
--> statement-breakpoint
CREATE TABLE "shipment_acceptances" (
	"shipment_id" text PRIMARY KEY NOT NULL,
	"accepted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "shipment_accepted_items" ADD CONSTRAINT "shipment_accepted_items_shipment_id_shipment_acceptances_shipment_id_fk" FOREIGN KEY ("shipment_id") REFERENCES "public"."shipment_acceptances"("shipment_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipment_acceptances" ADD CONSTRAINT "shipment_acceptances_shipment_id_shipments_id_fk" FOREIGN KEY ("shipment_id") REFERENCES "public"."shipments"("id") ON DELETE no action ON UPDATE no action;