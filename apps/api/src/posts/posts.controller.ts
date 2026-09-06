import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { POST_SORT_DESCRIPTIONS } from '@devlink/contracts';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  MaybeUser,
  OptionalAuth,
  type AuthenticatedUser,
} from '../common/decorators/auth.decorators';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import {
  ApiCursorPageResponse,
  ApiEmptyResponse,
  ApiEnvelopeResponse,
  ApiErrorResponses,
} from '../common/swagger/api-envelope.decorator';
import {
  CreatePostDto,
  PostDetailResponseDto,
  PostQueryDto,
  PostSummaryResponseDto,
  UpdatePostDto,
} from './dto/posts.dto';
import { PostsService } from './posts.service';

const SORT_DOCS = Object.entries(POST_SORT_DESCRIPTIONS)
  .map(([key, description]) => `\`${key}\` — ${description}`)
  .join('\n\n');

@ApiTags('Posts')
@Controller('posts')
export class PostsController {
  constructor(private readonly posts: PostsService) {}

  @Get()
  @OptionalAuth()
  @ApiOperation({
    summary: 'The ranked feed',
    description:
      `Keyset-paginated. Follow \`meta.pagination.nextCursor\` — do not build cursors by hand.\n\n**Sort modes**\n\n${SORT_DOCS}\n\n` +
      'Passing `q` switches to full-text search, ordered by relevance. When authenticated, every item carries `viewerReaction`.',
  })
  @ApiCursorPageResponse(PostSummaryResponseDto, { description: 'One page of the feed' })
  @ApiErrorResponses(HttpStatus.BAD_REQUEST, HttpStatus.UNAUTHORIZED)
  list(@Query() query: PostQueryDto, @MaybeUser() user?: AuthenticatedUser) {
    return this.posts.list(query, user?.id);
  }

  @Post()
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Post published')
  @ApiOperation({
    summary: 'Publish a post',
    description:
      'The body is markdown. The excerpt, reading time and URL slug are derived server-side, and tags are created on first use.',
  })
  @ApiEnvelopeResponse(PostDetailResponseDto, { status: 201, description: 'The created post' })
  @ApiErrorResponses(HttpStatus.BAD_REQUEST, HttpStatus.UNAUTHORIZED, HttpStatus.TOO_MANY_REQUESTS)
  create(@Body() body: CreatePostDto, @CurrentUser() user: AuthenticatedUser) {
    return this.posts.create(body, user.id);
  }

  @Get(':idOrSlug')
  @OptionalAuth()
  @ApiParam({
    name: 'idOrSlug',
    description: 'Either the post UUID or its slug',
    example: 'why-keyset-pagination-9f2ac1',
  })
  @ApiOperation({ summary: 'Read a post' })
  @ApiEnvelopeResponse(PostDetailResponseDto, {
    description: 'The post, including its markdown body',
  })
  @ApiErrorResponses(HttpStatus.NOT_FOUND)
  findOne(@Param('idOrSlug') idOrSlug: string, @MaybeUser() user?: AuthenticatedUser) {
    return this.posts.findOne(idOrSlug, user?.id);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @ResponseMessage('Post updated')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({
    summary: 'Edit your post',
    description: 'The slug never changes, so links that are already out in the world keep working.',
  })
  @ApiEnvelopeResponse(PostDetailResponseDto, { description: 'The updated post' })
  @ApiErrorResponses(
    HttpStatus.BAD_REQUEST,
    HttpStatus.UNAUTHORIZED,
    HttpStatus.FORBIDDEN,
    HttpStatus.NOT_FOUND,
  )
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdatePostDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.posts.update(id, body, user.id);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @ResponseMessage('Post deleted')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({
    summary: 'Delete your post',
    description: 'Comments, reactions and tag links are removed with it.',
  })
  @ApiEmptyResponse({ description: 'Post removed' })
  @ApiErrorResponses(HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN, HttpStatus.NOT_FOUND)
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.posts.remove(id, user.id);
    return null;
  }
}
