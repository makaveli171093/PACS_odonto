import * as fs from 'node:fs/promises';
import * as path from 'node:path';

export interface ProcessedRecord {
  fileHash: string;
  size: number;
  mtimeMs: number;
  processedAt: string;
  status: 'uploaded' | 'baseline' | 'corrupt';
}

interface PersistedState {
  version: number;
  files: Record<string, ProcessedRecord>;
}

export class WatcherStateStore {
  private files: Record<string, ProcessedRecord> = {};
  private existedOnBoot = false;

  constructor(private readonly stateFile: string) {}

  async init(): Promise<{ existedOnBoot: boolean }> {
    await fs.mkdir(path.dirname(this.stateFile), { recursive: true });
    try {
      const raw = await fs.readFile(this.stateFile, 'utf8');
      const parsed = JSON.parse(raw) as PersistedState;
      this.files = parsed.files ?? {};
      this.existedOnBoot = true;
    } catch {
      this.files = {};
      this.existedOnBoot = false;
    }
    return { existedOnBoot: this.existedOnBoot };
  }

  hasProcessed(filePath: string, size: number, mtimeMs: number): boolean {
    const record = this.files[filePath];
    if (!record) return false;
    return record.size === size && Math.abs(record.mtimeMs - mtimeMs) < 1;
  }

  hasHash(fileHash: string): boolean {
    return Object.values(this.files).some((r) => r.fileHash === fileHash && r.status === 'uploaded');
  }

  async mark(filePath: string, record: ProcessedRecord): Promise<void> {
    this.files[filePath] = record;
    await this.save();
  }

  async save(): Promise<void> {
    const payload: PersistedState = {
      version: 1,
      files: this.files,
    };
    const tmpFile = `${this.stateFile}.tmp`;
    await fs.writeFile(tmpFile, JSON.stringify(payload, null, 2), 'utf8');
    await fs.rename(tmpFile, this.stateFile);
  }
}
