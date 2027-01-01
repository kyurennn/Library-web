import { BadGatewayException, BadRequestException, GatewayTimeoutException } from '@nestjs/common';
import { parseCloudinaryUrl } from '../uploads/cloudinary-url';

const maxBytes = 10 * 1024 * 1024;

// Batasi pengambilan server ke direktori hasil POST /uploads/pdf milik aplikasi.
export function assertEbookUrl(value?: string | null) {
  if (value == null) return;
  const account = parseCloudinaryUrl(process.env.CLOUDINARY_URL);
  const match = /^https:\/\/res\.cloudinary\.com\/([\w-]+)\/raw\/upload\/(?:v\d+\/)?athenaeum\/pdf\/[\w-]+\.pdf$/.exec(value);
  if (!account || !match || match[1] !== account.cloudName) {
    throw new BadRequestException('Gunakan URL PDF dari unggahan Cloudinary perpustakaan.');
  }
}

export async function readEbook(url: string): Promise<Buffer> {
  assertEbookUrl(url);
  const signal = AbortSignal.timeout(30000);
  try {
    const response = await fetch(url, { redirect: 'error', signal });
    if (!response.ok || !response.body || Number(response.headers.get('content-length')) > maxBytes) {
      await response.body?.cancel();
      throw new Error();
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) {
        await reader.cancel();
        throw new Error();
      }
      chunks.push(value);
    }
    const file = Buffer.concat(chunks);
    if (!file.subarray(0, 5).equals(Buffer.from('%PDF-'))) throw new Error();
    return file;
  } catch {
    if (signal.aborted) throw new GatewayTimeoutException('Server PDF belum merespons.');
    throw new BadGatewayException('Berkas PDF tidak tersedia atau tidak valid.');
  }
}
