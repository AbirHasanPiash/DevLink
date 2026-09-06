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
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  MaybeUser,
  OptionalAuth,
  Public,
  type AuthenticatedUser,
} from '../common/decorators/auth.decorators';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import {
  ApiCursorPageResponse,
  ApiEmptyResponse,
  ApiEnvelopeResponse,
  ApiErrorResponses,
  ApiOffsetPageResponse,
} from '../common/swagger/api-envelope.decorator';
import { PostSummaryResponseDto } from '../posts/dto/posts.dto';
import { PostsService } from '../posts/posts.service';
import { DevelopersService } from './developers.service';
import { ExperiencesService } from './experiences.service';
import { SkillsService } from './skills.service';
import {
  CreateExperienceDto,
  CreateSkillDto,
  DeveloperListItemResponseDto,
  DeveloperPostsQueryDto,
  DeveloperProfileResponseDto,
  DeveloperQueryDto,
  ExperienceResponseDto,
  ReorderSkillsDto,
  SkillResponseDto,
  UpdateExperienceDto,
  UpdateProfileDto,
  UpdateSkillDto,
} from './dto/developers.dto';

const OWNER_ERRORS = [
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
] as const;

/**
 * Everything a developer owns lives under `/developers/me/*`, and everything
 * public lives under `/developers/:username`. Ownership is therefore expressed
 * by the route itself — there is no endpoint that takes someone else's id and
 * has to remember to check permission.
 *
 * `me` routes are declared before `:username` so the literal always wins.
 */
@ApiTags('Developers')
@Controller('developers')
export class DevelopersController {
  constructor(
    private readonly developers: DevelopersService,
    private readonly skills: SkillsService,
    private readonly experiences: ExperiencesService,
    private readonly posts: PostsService,
  ) {}

  /* ── Directory ───────────────────────────────────────────────────────────── */

  @Get()
  @Public()
  @ApiOperation({
    summary: 'Browse developers',
    description: 'Filter by free text, by skill, or by availability for work.',
  })
  @ApiOffsetPageResponse(DeveloperListItemResponseDto, { description: 'One page of developers' })
  @ApiErrorResponses(HttpStatus.BAD_REQUEST)
  list(@Query() query: DeveloperQueryDto) {
    return this.developers.list(query);
  }

  /* ── The signed-in developer ─────────────────────────────────────────────── */

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Your own profile, including your email address' })
  @ApiEnvelopeResponse(DeveloperProfileResponseDto, { description: 'Your profile' })
  @ApiErrorResponses(HttpStatus.UNAUTHORIZED)
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.developers.findById(user.id, user.id);
  }

  @Patch('me')
  @ApiBearerAuth()
  @ResponseMessage('Profile updated')
  @ApiOperation({
    summary: 'Update your profile',
    description: 'Send only what changed. `null` clears an optional field.',
  })
  @ApiEnvelopeResponse(DeveloperProfileResponseDto, { description: 'The updated profile' })
  @ApiErrorResponses(HttpStatus.BAD_REQUEST, HttpStatus.UNAUTHORIZED)
  updateProfile(@Body() body: UpdateProfileDto, @CurrentUser() user: AuthenticatedUser) {
    return this.developers.updateProfile(user.id, body);
  }

  /* ── Skills ──────────────────────────────────────────────────────────────── */

  @Get('me/skills')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Your skills, in display order' })
  @ApiEnvelopeResponse(SkillResponseDto, { description: 'Your skills' })
  @ApiErrorResponses(HttpStatus.UNAUTHORIZED)
  listSkills(@CurrentUser() user: AuthenticatedUser) {
    return this.skills.list(user.id);
  }

  @Post('me/skills')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Skill added')
  @ApiOperation({ summary: 'Add a skill' })
  @ApiEnvelopeResponse(SkillResponseDto, { status: 201, description: 'The new skill' })
  @ApiErrorResponses(...OWNER_ERRORS, HttpStatus.CONFLICT, HttpStatus.UNPROCESSABLE_ENTITY)
  addSkill(@Body() body: CreateSkillDto, @CurrentUser() user: AuthenticatedUser) {
    return this.skills.create(user.id, body);
  }

  @Patch('me/skills/:skillId')
  @ApiBearerAuth()
  @ResponseMessage('Skill updated')
  @ApiParam({ name: 'skillId', format: 'uuid' })
  @ApiOperation({ summary: 'Update a skill' })
  @ApiEnvelopeResponse(SkillResponseDto, { description: 'The updated skill' })
  @ApiErrorResponses(...OWNER_ERRORS)
  updateSkill(
    @Param('skillId', ParseUUIDPipe) skillId: string,
    @Body() body: UpdateSkillDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.skills.update(user.id, skillId, body);
  }

  @Delete('me/skills/:skillId')
  @ApiBearerAuth()
  @ResponseMessage('Skill removed')
  @ApiParam({ name: 'skillId', format: 'uuid' })
  @ApiOperation({ summary: 'Remove a skill' })
  @ApiEmptyResponse({ description: 'Skill removed' })
  @ApiErrorResponses(...OWNER_ERRORS)
  async removeSkill(
    @Param('skillId', ParseUUIDPipe) skillId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    await this.skills.remove(user.id, skillId);
    return null;
  }

  @Put('me/skills/order')
  @ApiBearerAuth()
  @ResponseMessage('Skill order saved')
  @ApiOperation({
    summary: 'Reorder your skills',
    description: 'Send the skill ids in the order they should appear.',
  })
  @ApiEnvelopeResponse(SkillResponseDto, { description: 'Your skills in the new order' })
  @ApiErrorResponses(...OWNER_ERRORS)
  reorderSkills(@Body() body: ReorderSkillsDto, @CurrentUser() user: AuthenticatedUser) {
    return this.skills.reorder(user.id, body);
  }

  /* ── Experiences ─────────────────────────────────────────────────────────── */

  @Get('me/experiences')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Your work history' })
  @ApiEnvelopeResponse(ExperienceResponseDto, { description: 'Your roles' })
  @ApiErrorResponses(HttpStatus.UNAUTHORIZED)
  listExperiences(@CurrentUser() user: AuthenticatedUser) {
    return this.experiences.list(user.id);
  }

  @Post('me/experiences')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Role added')
  @ApiOperation({ summary: 'Add a role' })
  @ApiEnvelopeResponse(ExperienceResponseDto, { status: 201, description: 'The new role' })
  @ApiErrorResponses(...OWNER_ERRORS, HttpStatus.UNPROCESSABLE_ENTITY)
  addExperience(@Body() body: CreateExperienceDto, @CurrentUser() user: AuthenticatedUser) {
    return this.experiences.create(user.id, body);
  }

  @Patch('me/experiences/:experienceId')
  @ApiBearerAuth()
  @ResponseMessage('Role updated')
  @ApiParam({ name: 'experienceId', format: 'uuid' })
  @ApiOperation({ summary: 'Update a role' })
  @ApiEnvelopeResponse(ExperienceResponseDto, { description: 'The updated role' })
  @ApiErrorResponses(...OWNER_ERRORS, HttpStatus.UNPROCESSABLE_ENTITY)
  updateExperience(
    @Param('experienceId', ParseUUIDPipe) experienceId: string,
    @Body() body: UpdateExperienceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.experiences.update(user.id, experienceId, body);
  }

  @Delete('me/experiences/:experienceId')
  @ApiBearerAuth()
  @ResponseMessage('Role removed')
  @ApiParam({ name: 'experienceId', format: 'uuid' })
  @ApiOperation({ summary: 'Remove a role' })
  @ApiEmptyResponse({ description: 'Role removed' })
  @ApiErrorResponses(...OWNER_ERRORS)
  async removeExperience(
    @Param('experienceId', ParseUUIDPipe) experienceId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    await this.experiences.remove(user.id, experienceId);
    return null;
  }

  /* ── Public profiles ─────────────────────────────────────────────────────── */

  @Get(':username')
  @OptionalAuth()
  @ApiParam({ name: 'username', example: 'ada' })
  @ApiOperation({
    summary: 'A developer’s public profile',
    description: 'Includes their skills and work history. The email address is owner-only.',
  })
  @ApiEnvelopeResponse(DeveloperProfileResponseDto, { description: 'The profile' })
  @ApiErrorResponses(HttpStatus.NOT_FOUND)
  findOne(@Param('username') username: string, @MaybeUser() user?: AuthenticatedUser) {
    return this.developers.findByUsername(username, user?.id);
  }

  @Get(':username/posts')
  @OptionalAuth()
  @ApiParam({ name: 'username', example: 'ada' })
  @ApiOperation({ summary: 'Posts written by a developer' })
  @ApiCursorPageResponse(PostSummaryResponseDto, { description: 'Their posts' })
  @ApiErrorResponses(HttpStatus.BAD_REQUEST, HttpStatus.NOT_FOUND)
  async findPosts(
    @Param('username') username: string,
    @Query() query: DeveloperPostsQueryDto,
    @MaybeUser() user?: AuthenticatedUser,
  ) {
    // 404 for an unknown developer, rather than an empty list.
    await this.developers.findByUsername(username);
    return this.posts.list(
      { ...query, author: username.toLowerCase(), liked: undefined },
      user?.id,
    );
  }
}
