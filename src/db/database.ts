import { Injectable, type OnApplicationShutdown } from "@nestjs/common";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { databaseUrl } from "../config";

@Injectable()
export class Database implements OnApplicationShutdown {
  private readonly pool = new Pool({ connectionString: databaseUrl() });
  readonly db = drizzle(this.pool);

  async onApplicationShutdown() {
    await this.pool.end();
  }
}
