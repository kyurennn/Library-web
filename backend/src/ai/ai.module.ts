import { Module } from '@nestjs/common';
import { AiController } from './ai.controller';
import { GroqService } from './groq.service';
import { RecommendBooksController } from './recommend-books.controller';
import { RecommendBooksService } from './recommend-books.service';

/** Fondasi AI. Modul lain (mis. BooksModule untuk auto-isi buku) cukup `imports: [AiModule]` lalu inject GroqService. */
@Module({
  controllers: [AiController, RecommendBooksController],
  providers: [GroqService, RecommendBooksService],
  exports: [GroqService],
})
export class AiModule {}
