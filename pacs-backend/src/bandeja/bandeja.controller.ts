import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { RequestWithTechnician, TechAuthGuard } from '../auth/auth.guard';
import { BandejaService } from './bandeja.service';
import { IngestaBandejaDto } from './dto/ingesta-bandeja.dto';
import { PublicarBandejaDto } from './dto/publicar-bandeja.dto';

@Controller('api/bandeja')
export class BandejaController {
  constructor(private readonly bandejaService: BandejaService) {}

  @Post('ingesta')
  @UseInterceptors(FileInterceptor('file'))
  async ingest(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: IngestaBandejaDto,
  ) {
    return this.bandejaService.ingestFile(file, dto);
  }

  @UseGuards(TechAuthGuard)
  @Get()
  async listPending() {
    return this.bandejaService.listPending();
  }

  @UseGuards(TechAuthGuard)
  @Get(':id/imagen')
  async getImage(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('variant') variant: string | undefined,
    @Res() res: Response,
  ) {
    const resolvedVariant = variant === 'original' ? 'original' : 'preview';
    const buffer = await this.bandejaService.getImageBuffer(id, resolvedVariant);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  }

  @UseGuards(TechAuthGuard)
  @Post('publicar')
  async publish(@Body() dto: PublicarBandejaDto, @Req() req: RequestWithTechnician) {
    return this.bandejaService.publishToPacs(dto, req.user);
  }

  @UseGuards(TechAuthGuard)
  @Delete(':id')
  async discard(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() req: RequestWithTechnician,
  ) {
    return this.bandejaService.discardItem(id, req.user);
  }
}
