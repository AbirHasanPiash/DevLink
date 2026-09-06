import { Controller, Get, HttpStatus, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/auth.decorators';
import { ApiEnvelopeResponse, ApiErrorResponses } from '../common/swagger/api-envelope.decorator';
import { ApiException } from '../common/exceptions/api.exception';
import { TagsService } from './tags.service';
import { TagQueryDto, TagResponseDto } from './dto/tags.dto';

@ApiTags('Tags')
@Controller('tags')
export class TagsController {
  constructor(private readonly tags: TagsService) {}

  @Get()
  @Public()
  @ApiOperation({
    summary: 'List tags',
    description:
      'Ordered by post count — this is the "trending topics" list the feed sidebar uses.',
  })
  @ApiEnvelopeResponse(TagResponseDto, { description: 'Tags ordered by popularity' })
  list(@Query() query: TagQueryDto) {
    return this.tags.list(query);
  }

  @Get(':slug')
  @Public()
  @ApiParam({ name: 'slug', example: 'nestjs' })
  @ApiOperation({ summary: 'Get a single tag' })
  @ApiEnvelopeResponse(TagResponseDto, { description: 'The tag' })
  @ApiErrorResponses(HttpStatus.NOT_FOUND)
  async findOne(@Param('slug') slug: string) {
    const tag = await this.tags.findBySlug(slug.toLowerCase());
    if (!tag) throw ApiException.notFound('Tag');
    return tag;
  }
}
