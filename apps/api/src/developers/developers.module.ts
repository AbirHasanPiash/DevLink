import { Module } from '@nestjs/common';
import { PostsModule } from '../posts/posts.module';
import { DevelopersController } from './developers.controller';
import { DevelopersService } from './developers.service';
import { ExperiencesService } from './experiences.service';
import { SkillsService } from './skills.service';

@Module({
  imports: [PostsModule],
  controllers: [DevelopersController],
  providers: [DevelopersService, SkillsService, ExperiencesService],
  exports: [DevelopersService],
})
export class DevelopersModule {}
