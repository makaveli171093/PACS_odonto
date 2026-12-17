import { Controller, Get, Query } from '@nestjs/common';
import { PacientesService } from './pacientes.service';

@Controller('api/pacientes')
export class PacientesController {
  constructor(private readonly pacientesService: PacientesService) {}

  @Get()
  async search(@Query('q') q?: string) {
    return this.pacientesService.search(q);
  }
}
