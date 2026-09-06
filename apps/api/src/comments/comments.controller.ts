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
import { CommentsService } from './comments.service';
import {
  CommentQueryDto,
  CommentResponseDto,
  CreateCommentDto,
  ReplyQueryDto,
  UpdateCommentDto,
} from './dto/comments.dto';

/** Comments nested under their post: `/posts/:idOrSlug/comments`. */
@ApiTags('Comments')
@Controller('posts/:idOrSlug/comments')
export class PostCommentsController {
  constructor(private readonly comments: CommentsService) {}

  @Get()
  @OptionalAuth()
  @ApiParam({
    name: 'idOrSlug',
    description: 'Post id or slug',
    example: 'why-keyset-pagination-9f2ac1',
  })
  @ApiOperation({
    summary: 'List a post’s comments',
    description:
      'Returns top-level comments with their first replies already nested (two levels), so a normal thread renders from one request. Deeper or additional replies come from `GET /comments/:id/replies`.',
  })
  @ApiCursorPageResponse(CommentResponseDto, { description: 'Comment thread' })
  @ApiErrorResponses(HttpStatus.BAD_REQUEST, HttpStatus.NOT_FOUND)
  list(
    @Param('idOrSlug') idOrSlug: string,
    @Query() query: CommentQueryDto,
    @MaybeUser() user?: AuthenticatedUser,
  ) {
    return this.comments.listForPost(idOrSlug, query, user?.id);
  }

  @Post()
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Comment posted')
  @ApiParam({ name: 'idOrSlug', description: 'Post id or slug' })
  @ApiOperation({
    summary: 'Comment on a post, or reply to a comment',
    description: 'Pass `parentId` to reply. Replies may nest up to 5 levels deep.',
  })
  @ApiEnvelopeResponse(CommentResponseDto, { status: 201, description: 'Comment created' })
  @ApiErrorResponses(
    HttpStatus.BAD_REQUEST,
    HttpStatus.UNAUTHORIZED,
    HttpStatus.NOT_FOUND,
    HttpStatus.UNPROCESSABLE_ENTITY,
    HttpStatus.TOO_MANY_REQUESTS,
  )
  create(
    @Param('idOrSlug') idOrSlug: string,
    @Body() body: CreateCommentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.comments.create(idOrSlug, body, user.id);
  }
}

/** Operations on a single comment: `/comments/:id`. */
@ApiTags('Comments')
@Controller('comments')
export class CommentsController {
  constructor(private readonly comments: CommentsService) {}

  @Get(':id')
  @OptionalAuth()
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({ summary: 'Get a single comment' })
  @ApiEnvelopeResponse(CommentResponseDto, { description: 'The comment' })
  @ApiErrorResponses(HttpStatus.NOT_FOUND)
  findOne(@Param('id', ParseUUIDPipe) id: string, @MaybeUser() user?: AuthenticatedUser) {
    return this.comments.findOne(id, user?.id);
  }

  @Get(':id/replies')
  @OptionalAuth()
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({
    summary: 'List replies to a comment',
    description: 'Oldest first — conversation order. Each reply carries its own reply preview.',
  })
  @ApiCursorPageResponse(CommentResponseDto, { description: 'Replies' })
  @ApiErrorResponses(HttpStatus.BAD_REQUEST, HttpStatus.NOT_FOUND)
  replies(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ReplyQueryDto,
    @MaybeUser() user?: AuthenticatedUser,
  ) {
    return this.comments.listReplies(id, query, user?.id);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @ResponseMessage('Comment updated')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({ summary: 'Edit your comment' })
  @ApiEnvelopeResponse(CommentResponseDto, { description: 'Updated comment' })
  @ApiErrorResponses(
    HttpStatus.BAD_REQUEST,
    HttpStatus.UNAUTHORIZED,
    HttpStatus.FORBIDDEN,
    HttpStatus.NOT_FOUND,
  )
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateCommentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.comments.update(id, body, user.id);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @ResponseMessage('Comment deleted')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({
    summary: 'Delete your comment',
    description:
      'A comment with replies is replaced by a tombstone so the thread below it survives; a comment with no replies is removed entirely.',
  })
  @ApiEmptyResponse({ description: 'Comment removed' })
  @ApiErrorResponses(HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN, HttpStatus.NOT_FOUND)
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.comments.remove(id, user.id);
    return null;
  }
}
