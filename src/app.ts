import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Database } from "./db/database";
import { HealthController } from "./health.controller";
import { ShipmentsController } from "./shipments.controller";
import { ShipmentsService } from "./shipments.service";

@Module({
  controllers: [HealthController, ShipmentsController],
  providers: [Database, ShipmentsService],
})
class AppModule {}

export function createApp() {
  return NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter());
}
