import { Injectable } from '@nestjs/common';
import { sanitizeText } from '../common/utils/sanitize';
import { PrismaService } from '../prisma/prisma.service';
import { GroqService } from './groq.service';

const MAX_RECOMMENDATIONS = 3;
/** Batas buku yang dikirim ke AI agar prompt tetap pendek. */
const MAX_BOOKS = 100;
const MAX_REASON_CHARS = 200;

const SYSTEM_PROMPT = `Kamu pustakawan yang merekomendasikan buku.
Pilih maksimal ${MAX_RECOMMENDATIONS} buku dari DAFTAR BUKU yang paling cocok dengan MINAT pembaca.
Jangan mengarang buku di luar daftar. Bila tidak ada yang cocok, balas daftar kosong.
Alasan ditulis satu kalimat singkat dalam bahasa Indonesia.
Balas HANYA dengan JSON: {"recommendations": [{"bookId": number, "reason": string}]}`;

export interface BookRecommendation {
  bookId: number;
  title: string;
  author: string;
  reason: string;
}

@Injectable()
export class RecommendBooksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly groq: GroqService,
  ) {}

  async recommend(preference: string): Promise<{ recommendations: BookRecommendation[] }> {
    // 1. Ambil buku aktif, hanya kolom yang dibutuhkan AI.
    const books = await this.prisma.book.findMany({
      where: { inCatalog: true, status: 'AVAILABLE' },
      select: { id: true, title: true, author: true, genre: true },
      orderBy: { id: 'desc' },
      take: MAX_BOOKS,
    });
    if (books.length === 0) return { recommendations: [] };

    // 2. Minta AI memilih dari daftar tersebut.
    const answer = await this.groq.chatJson<{ recommendations?: unknown } | null>(
      SYSTEM_PROMPT,
      `MINAT: ${preference}\nDAFTAR BUKU: ${JSON.stringify(books)}`,
      { temperature: 0 },
    );

    // 3. Jawaban AI tidak dipercaya mentah-mentah: hanya bookId yang ada di DB, tanpa duplikat, maksimal 3.
    const booksById = new Map(books.map((book) => [book.id, book]));
    const items: unknown[] = Array.isArray(answer?.recommendations) ? answer.recommendations : [];
    const recommendations: BookRecommendation[] = [];
    for (const item of items) {
      const { bookId, reason } = (item ?? {}) as { bookId?: unknown; reason?: unknown };
      const book = booksById.get(Number(bookId));
      if (!book || typeof reason !== 'string') continue;
      booksById.delete(book.id);
      recommendations.push({
        bookId: book.id,
        title: book.title,
        author: book.author,
        reason: sanitizeText(reason).slice(0, MAX_REASON_CHARS),
      });
      if (recommendations.length === MAX_RECOMMENDATIONS) break;
    }
    return { recommendations };
  }
}
