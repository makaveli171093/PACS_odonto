import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, RequestHandler, Response } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import type { ClientRequest, IncomingMessage } from 'node:http';
import { OrthancService } from './orthanc.service';

@Injectable()
export class OrthancProxyMiddleware implements NestMiddleware {
  private readonly proxy: RequestHandler;

  constructor(private readonly orthancService: OrthancService) {
    const target = this.orthancService.getBaseUrl();
    const authHeader = this.orthancService.getAuthHeader();

    this.proxy = createProxyMiddleware<Request, Response>({
      target,
      changeOrigin: true,
      pathRewrite: {
        '^/orthanc-proxy': '',
      },
      on: {
        proxyReq: (proxyReq: ClientRequest) => {
          if (authHeader) {
            proxyReq.setHeader('Authorization', authHeader);
          }
        },
        proxyRes: (proxyRes: IncomingMessage) => {
          delete proxyRes.headers['x-frame-options'];
          proxyRes.headers['access-control-allow-origin'] = '*';
        },
      },
    });
  }

  use(req: Request, res: Response, next: NextFunction): void {
    this.proxy(req, res, next);
  }
}
