import { detectContentType, sanitizeFileName } from './attachment-file';

const bytes = (...values: number[]) => Uint8Array.from(values);
const text = (value: string) => new TextEncoder().encode(value);

describe('detectContentType', () => {
  it('deve identificar PDF, PNG e JPEG pelo conteúdo', () => {
    // Arrange / Act / Assert
    expect(detectContentType(text('%PDF-1.7\n...'))).toBe('application/pdf');
    expect(detectContentType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00))).toBe('image/png');
    expect(detectContentType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
  });

  it('deve aceitar XML de nota fiscal, inclusive com BOM', () => {
    // Arrange
    const withBom = Uint8Array.from([0xef, 0xbb, 0xbf, ...text('<?xml version="1.0"?><nfeProc/>')]);

    // Act / Assert
    expect(detectContentType(withBom)).toBe('application/xml');
    expect(detectContentType(text('  <nfeProc versao="4.00"></nfeProc>'))).toBe('application/xml');
  });

  it('deve rejeitar HTML e executáveis mesmo com extensão de PDF', () => {
    // Arrange / Act / Assert
    expect(detectContentType(text('<html><script>alert(1)</script></html>'))).toBeNull();
    expect(detectContentType(bytes(0x4d, 0x5a, 0x90, 0x00))).toBeNull();
  });
});

describe('sanitizeFileName', () => {
  it('deve remover caminho e caracteres inválidos e garantir a extensão do tipo real', () => {
    // Arrange / Act / Assert
    expect(sanitizeFileName('C:\\fakepath\\nota "1".pdf', 'application/pdf')).toBe('nota 1.pdf');
    expect(sanitizeFileName('foto', 'image/jpeg')).toBe('foto.jpg');
    expect(sanitizeFileName('documento.exe', 'application/pdf')).toBe('documento.exe.pdf');
    expect(sanitizeFileName('', 'image/png')).toBe('arquivo.png');
  });
});
