import { Injectable } from '@nestjs/common';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { FileStorage } from '../domain/attachment.ports';

/**
 * Armazenamento em disco local (desenvolvimento e instância única com disco persistente).
 * Em produção com várias instâncias ou disco efêmero, use object storage (ADR 0011).
 */
@Injectable()
export class LocalFileStorage extends FileStorage {
  private readonly root: string;

  constructor(rootDir: string) {
    super();
    this.root = resolve(rootDir);
  }

  async put(storageKey: string, bytes: Buffer): Promise<void> {
    const path = this.pathOf(storageKey);
    await mkdir(dirname(path), { recursive: true });
    // flag 'wx': nunca sobrescreve um arquivo existente.
    await writeFile(path, bytes, { flag: 'wx' });
  }

  get(storageKey: string): Promise<Buffer> {
    return readFile(this.pathOf(storageKey));
  }

  private pathOf(storageKey: string): string {
    const path = resolve(this.root, storageKey);
    // Defesa em profundidade contra path traversal (a chave é gerada pelo servidor).
    if (!path.startsWith(this.root + sep)) {
      throw new Error('Invalid storage key');
    }
    return path;
  }
}
