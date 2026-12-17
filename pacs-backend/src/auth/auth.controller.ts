import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard, RequestWithTechnician, TechAuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { CreateTechnicianDto, LoginDto, UpdateTechnicianDto } from './dto/auth.dto';

@Controller('api')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('auth/login')
  async login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @UseGuards(TechAuthGuard)
  @Get('auth/me')
  me(@Req() req: RequestWithTechnician) {
    return req.user;
  }

  @UseGuards(TechAuthGuard)
  @Get('tecnicos/opciones')
  async listOptions() {
    return this.authService.listOptions();
  }

  @UseGuards(TechAuthGuard, AdminGuard)
  @Get('tecnicos')
  async listAll() {
    return this.authService.listAll();
  }

  @UseGuards(TechAuthGuard, AdminGuard)
  @Post('tecnicos')
  async create(@Body() dto: CreateTechnicianDto) {
    return this.authService.createTechnician(dto);
  }

  @UseGuards(TechAuthGuard, AdminGuard)
  @Patch('tecnicos/:id')
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateTechnicianDto,
    @Req() req: RequestWithTechnician,
  ) {
    return this.authService.updateTechnician(id, dto, req.user.id);
  }
}
