import {
  BadGatewayException,
  BadRequestException,
  GatewayTimeoutException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomUUID } from 'node:crypto';
import { parseCloudinaryUrl } from './cloudinary-url';

export type UploadKind = 'image' | 'pdf';
export interface UploadedFileData {
  buffer: Buffer;
}

const TIMEOUT_MS = 60_000;

/** Jenis berkas dibaca dari isinya; nama dan mimetype dari klien bisa dipalsukan. */
function detectKind(buffer: Buffer): UploadKind | null {
  const head = buffer.subarray(0, 12).toString('latin1');
  if (head.startsWith('%PDF-')) return 'pdf';
  const isImage =
    head.startsWith('\xff\xd8\xff') || // JPEG
    head.startsWith('\x89PNG\r\n\x1a\n') ||
    (head.startsWith('RIFF') && head.slice(8) === 'WEBP');
  return isImage ? 'image' : null;
}

/**
 * Menyimpan foto & PDF di Cloudinary, bukan di disk server (disk Render terhapus setiap deploy).
 * Tanpa SDK: cukup `fetch` bawaan Node. Kunci rahasia tidak pernah ditulis ke log atau pesan error.
 */
@Injectable()
export class UploadsService {
  private readonly logger = new Logger(UploadsService.name);

  constructor(private readonly config: ConfigService) {}

  /** Mengembalikan URL https yang siap disimpan ke database. */
  async upload(file: UploadedFileData | undefined, kind: UploadKind): Promise<string> {
    if (!file?.buffer?.length) throw new BadRequestException('Pilih file yang akan diunggah.');
    if (detectKind(file.buffer) !== kind) {
      throw new BadRequestException(kind === 'pdf' ? 'File harus berupa PDF.' : 'Foto harus berupa JPG, PNG, atau WebP.');
    }
    const account = parseCloudinaryUrl(this.config.get<string>('CLOUDINARY_URL'));
    if (!account) throw new ServiceUnavailableException('Fitur upload belum dikonfigurasi (CLOUDINARY_URL kosong).');

    const params: Record<string, string> = {
      folder: kind === 'pdf' ? 'athenaeum/pdf' : 'athenaeum/images',
      // Berkas "raw" tidak diberi ekstensi otomatis, jadi .pdf ditulis di namanya.
      public_id: kind === 'pdf' ? `${randomUUID()}.pdf` : randomUUID(),
      timestamp: String(Math.floor(Date.now() / 1000)),
    };
    // Tanda tangan Cloudinary: parameter urut abjad + kunci rahasia, lalu SHA-1.
    const toSign = Object.keys(params).sort().map((key) => `${key}=${params[key]}`).join('&');
    const signature = createHash('sha1').update(toSign + account.apiSecret).digest('hex');

    const form = new FormData();
    for (const [key, value] of Object.entries({ ...params, api_key: account.apiKey, signature })) form.append(key, value);
    form.append('file', new Blob([new Uint8Array(file.buffer)]), 'file');

    const resourceType = kind === 'pdf' ? 'raw' : 'image';
    return this.send(`https://api.cloudinary.com/v1_1/${account.cloudName}/${resourceType}/upload`, form);
  }

  private async send(url: string, body: FormData): Promise<string> {
    let status: number;
    let data: { secure_url?: unknown } | null;
    try {
      const res = await fetch(url, { method: 'POST', body, signal: AbortSignal.timeout(TIMEOUT_MS) });
      status = res.status;
      data = (await res.json().catch((err: Error) => {
        if (err.name === 'TimeoutError') throw err;
        return null;
      })) as typeof data;
    } catch (err) {
      const name = (err as Error).name;
      this.logger.warn(`Cloudinary: gagal terhubung (${name})`);
      if (name === 'TimeoutError') throw new GatewayTimeoutException('Upload terlalu lama. Coba lagi.');
      throw new BadGatewayException('Tidak dapat terhubung ke penyimpanan file.');
    }
    if (status === 200 && typeof data?.secure_url === 'string') return data.secure_url;

    this.logger.warn(`Cloudinary membalas HTTP ${status}`);
    if (status === 401 || status === 403) {
      throw new ServiceUnavailableException('Penyimpanan file menolak kunci server. Hubungi admin.');
    }
    if (status === 400) throw new BadRequestException('File ditolak penyimpanan. Pastikan file tidak rusak.');
    throw new BadGatewayException('Penyimpanan file sedang bermasalah. Coba lagi.');
  }
}
