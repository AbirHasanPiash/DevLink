import { Body, Controller, Delete, HttpStatus, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthenticatedUser } from '../common/decorators/auth.decorators';
import { ApiEnvelopeResponse, ApiErrorResponses } from '../common/swagger/api-envelope.decorator';
import { ReactionStateResponseDto, SetReactionDto } from './dto/reactions.dto';
import { ReactionsService } from './reactions.service';

const ERRORS = [
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.NOT_FOUND,
  HttpStatus.TOO_MANY_REQUESTS,
] as const;

@ApiTags('Reactions')
@ApiBearerAuth()
@Controller()
export class ReactionsController {
  constructor(private readonly reactions: ReactionsService) {}

  @Put('posts/:id/reaction')
  @ApiParam({ name: 'id', format: 'uuid', description: 'Post id' })
  @ApiOperation({
    summary: 'Set your reaction to a post',
    description:
      'Idempotent: sending the same reaction twice leaves it unchanged. Returns the authoritative counts so an optimistic client can reconcile in one round-trip.',
  })
  @ApiEnvelopeResponse(ReactionStateResponseDto, { description: 'Updated reaction state' })
  @ApiErrorResponses(...ERRORS)
  setOnPost(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SetReactionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reactions.setPostReaction(id, user.id, body.type);
  }

  @Delete('posts/:id/reaction')
  @ApiParam({ name: 'id', format: 'uuid', description: 'Post id' })
  @ApiOperation({ summary: 'Remove your reaction from a post' })
  @ApiEnvelopeResponse(ReactionStateResponseDto, { description: 'Updated reaction state' })
  @ApiErrorResponses(...ERRORS)
  clearOnPost(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.reactions.clearPostReaction(id, user.id);
  }

  @Put('comments/:id/reaction')
  @ApiParam({ name: 'id', format: 'uuid', description: 'Comment id' })
  @ApiOperation({ summary: 'Set your reaction to a comment' })
  @ApiEnvelopeResponse(ReactionStateResponseDto, { description: 'Updated reaction state' })
  @ApiErrorResponses(...ERRORS)
  setOnComment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SetReactionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reactions.setCommentReaction(id, user.id, body.type);
  }

  @Delete('comments/:id/reaction')
  @ApiParam({ name: 'id', format: 'uuid', description: 'Comment id' })
  @ApiOperation({ summary: 'Remove your reaction from a comment' })
  @ApiEnvelopeResponse(ReactionStateResponseDto, { description: 'Updated reaction state' })
  @ApiErrorResponses(...ERRORS)
  clearOnComment(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.reactions.clearCommentReaction(id, user.id);
  }
}
