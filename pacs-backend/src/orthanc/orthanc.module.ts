import { Module } from '@nestjs/common';
import { OrthancProxyMiddleware } from './orthanc-proxy.middleware';
import { OrthancService } from './orthanc.service';

@Module({
  providers: [OrthancService, OrthancProxyMiddleware],
  exports: [OrthancService, OrthancProxyMiddleware],
})
export class OrthancModule {}
