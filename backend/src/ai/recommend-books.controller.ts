import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { RecommendBooksDto } from './dto/recommend-books.dto';
import { RecommendBooksService } from './recommend-books.service';

// Tanpa @Roles: semua pengguna yang sudah login boleh memakai (JwtAuthGuard berlaku global).
@ApiTags('AI')
@ApiBearerAuth()
@Controller('ai')
export class RecommendBooksController {
  constructor(private readonly recommendBooks: RecommendBooksService) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } }) // hemat kuota Groq: 10 permintaan/menit per IP
  @HttpCode(200)
  @Post('recommend-books')
  @ApiOperation({ summary: 'Rekomendasi maksimal 3 buku dari katalog sesuai minat pembaca (AI)' })
  @ApiOkResponse({
    schema: {
      example: {
        recommendations: [
          { bookId: 1, title: 'Laskar Pelangi', author: 'Andrea Hirata', reason: 'Kisah persahabatan anak-anak yang mengejar mimpi.' },
        ],
      },
    },
  })
  recommend(@Body() dto: RecommendBooksDto) {
    return this.recommendBooks.recommend(dto.preference);
  }
}
