import { Global, Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AdminGuard, TechAuthGuard } from './auth.guard';
import { AuthService } from './auth.service';

@Global()
@Module({
  controllers: [AuthController],
  providers: [AuthService, TechAuthGuard, AdminGuard],
  exports: [AuthService, TechAuthGuard, AdminGuard],
})
export class AuthModule {}
