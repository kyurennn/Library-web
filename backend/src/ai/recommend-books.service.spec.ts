import { ServiceUnavailableException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { RecommendBooksDto } from './dto/recommend-books.dto';
import { GroqService } from './groq.service';
import { RecommendBooksService } from './recommend-books.service';

const BOOKS = [1, 2, 3, 4].map((id) => ({ id, title: `Buku ${id}`, author: `Penulis ${id}`, genre: 'Fiksi' }));

function makeService(books: unknown[] = BOOKS, apiKey = 'kunci-tes') {
  const prisma = { book: { findMany: jest.fn().mockResolvedValue(books) } };
  const config = { get: (key: string) => (key === 'GROQ_API_KEY' ? apiKey : undefined) };
  return { prisma, service: new RecommendBooksService(prisma as never, new GroqService(config as never)) };
}

describe('RecommendBooksService', () => {
  let fetchMock: jest.SpyInstance;
  const aiAnswers = (answer: unknown) =>
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: JSON.stringify(answer) } }] }),
    } as unknown as Response);

  beforeEach(() => {
    fetchMock = jest.spyOn(global, 'fetch');
  });
  afterEach(() => jest.restoreAllMocks());

  it('mengembalikan data buku dari DB beserta alasan dari AI', async () => {
    const { prisma, service } = makeService();
    aiAnswers({ recommendations: [{ bookId: 2, title: 'Judul palsu', reason: '<b>Cocok</b> untuk Anda.' }] });

    expect(await service.recommend('novel fiksi')).toEqual({
      recommendations: [{ bookId: 2, title: 'Buku 2', author: 'Penulis 2', reason: 'Cocok untuk Anda.' }],
    });
    expect(prisma.book.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { inCatalog: true, status: 'AVAILABLE' },
        select: { id: true, title: true, author: true, genre: true },
      }),
    );
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toMatchObject({ temperature: 0, response_format: { type: 'json_object' } });
    expect(body.messages[1].content).toContain('novel fiksi');
  });

  it('membuang bookId di luar DB dan duplikat, lalu membatasi maksimal 3', async () => {
    const { service } = makeService();
    aiAnswers({ recommendations: [999, 1, 1, 2, 3, 4].map((bookId) => ({ bookId, reason: 'ok' })) });
    const { recommendations } = await service.recommend('apa saja');
    expect(recommendations.map((r) => r.bookId)).toEqual([1, 2, 3]);
  });

  it.each([[null], [{}], [{ recommendations: 'salah' }], [{ recommendations: [null, 5, { bookId: 1 }] }]])(
    'bentuk jawaban AI yang salah (%j) menghasilkan daftar kosong',
    async (answer) => {
      const { service } = makeService();
      aiAnswers(answer);
      expect(await service.recommend('apa saja')).toEqual({ recommendations: [] });
    },
  );

  it('katalog kosong tidak memanggil AI', async () => {
    const { service } = makeService([]);
    expect(await service.recommend('apa saja')).toEqual({ recommendations: [] });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('meneruskan error bila AI belum dikonfigurasi', async () => {
    const { service } = makeService(BOOKS, '');
    await expect(service.recommend('apa saja')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('RecommendBooksDto', () => {
  const check = (preference: unknown) => validateSync(plainToInstance(RecommendBooksDto, { preference }));
  it('menerima teks wajar dan membersihkan tag HTML', () => {
    expect(check('novel sejarah')).toHaveLength(0);
    expect(plainToInstance(RecommendBooksDto, { preference: ' <i>novel</i> ' }).preference).toBe('novel');
  });
  it('menolak teks kosong, terlalu panjang, atau bukan teks', () => {
    for (const bad of ['', '<b></b>', 'x'.repeat(301), 123, undefined]) expect(check(bad)).toHaveLength(1);
  });
});
