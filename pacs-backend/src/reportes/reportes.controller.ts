import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { TechAuthGuard } from '../auth/auth.guard';
import { QueryReportesDto } from './dto/query-reportes.dto';
import { ReportesService } from './reportes.service';

@UseGuards(TechAuthGuard)
@Controller('api/reportes')
export class ReportesController {
  constructor(private readonly reportesService: ReportesService) {}

  @Get()
  async getReport(@Query() query: QueryReportesDto) {
    return this.reportesService.generateReport(query);
  }
}
