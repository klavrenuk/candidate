import "dotenv/config";

export function databaseUrl(): string {
  const user = encodeURIComponent(process.env.POSTGRES_USER ?? "shipment_demo");
  const password = encodeURIComponent(process.env.POSTGRES_PASSWORD ?? "local_demo_only");
  const port = process.env.POSTGRES_PORT ?? "55437";
  const database = encodeURIComponent(process.env.POSTGRES_DB ?? "shipment_demo");
  return `postgresql://${user}:${password}@127.0.0.1:${port}/${database}`;
}
