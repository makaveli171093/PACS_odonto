import * as fs from 'node:fs';
import * as path from 'node:path';

export type LogLevel = 'INFO' | 'WARN' | 'ERROR';

export class StructuredLogger {
  constructor(private readonly logDir: string) {
    fs.mkdirSync(this.logDir, { recursive: true });
  }

  private write(level: LogLevel, message: string, meta?: Record<string, unknown>): void {
    const now = new Date();
    const dateKey = now.toISOString().slice(0, 10);
    const entry = JSON.stringify({
      ts: now.toISOString(),
      level,
      message,
      ...(meta ? { meta } : {}),
    });

    if (level === 'ERROR') {
      console.error(entry);
    } else if (level === 'WARN') {
      console.warn(entry);
    } else {
      console.log(entry);
    }

    const logFile = path.join(this.logDir, `rx-watcher-${dateKey}.log`);
    fs.appendFile(logFile, `${entry}\n`, 'utf8', () => undefined);
  }

  info(message: string, meta?: Record<string, unknown>): void {
    this.write('INFO', message, meta);
  }

  warn(message: string, meta?: Record<string, unknown>): void {
    this.write('WARN', message, meta);
  }

  error(message: string, meta?: Record<string, unknown>): void {
    this.write('ERROR', message, meta);
  }
}
