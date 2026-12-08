import { Controller, Get } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { Database } from "./db/database";

@Controller("health")
export class HealthController {
  constructor(private readonly database: Database) {}

  @Get()
  async health() {
    await this.database.db.execute(sql`select 1`);
    return { status: "ok" };
  }
}
