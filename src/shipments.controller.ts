import { Body, Controller, Get, Param, Put } from "@nestjs/common";
import { ShipmentsService } from "./shipments.service";

@Controller("shipments")
export class ShipmentsController {
  constructor(private readonly shipments: ShipmentsService) {}

  @Put(":id/acceptance")
  accept(@Param("id") id: string, @Body() body: unknown) {
    return this.shipments.accept(id, body);
  }

  @Get(":id/reconciliation")
  reconciliation(@Param("id") id: string) {
    return this.shipments.reconciliation(id);
  }
}
