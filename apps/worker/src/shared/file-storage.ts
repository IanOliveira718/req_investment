import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFile, rm } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import type { WorkerEnv } from '../config/env';

/**
 * Leitura/remoção dos anexos gravados pela API em disco local (STORAGE_LOCAL_DIR).
 * API e worker precisam enxergar o mesmo diretório (ou o mesmo object storage, ver ADR 0011).
 */
@Injectable()
export class LocalFileStorage {
  private readonly root: string;

  constructor(config: ConfigService<WorkerEnv, true>) {
    this.root = resolve(config.get('STORAGE_LOCAL_DIR', { infer: true }));
  }

  read(storageKey: string): Promise<Buffer> {
    return readFile(this.pathOf(storageKey));
  }

  async remove(storageKey: string): Promise<void> {
    await rm(this.pathOf(storageKey), { force: true });
  }

  private pathOf(storageKey: string): string {
    const path = resolve(this.root, storageKey);
    if (!path.startsWith(this.root + sep)) {
      throw new Error('Invalid storage key');
    }
    return path;
  }
}
