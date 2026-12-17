import { Controller, ParseIntPipe, UsePipes } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { AppRpcValidationPipe } from '../../common/pipes/app-rpc-validation.pipe';
import { RequirePermissions } from '../../authorization/authorization.decorator';
import { ProcessPublicAccessService } from './process-public-access.service';
import { IssueProcessPublicAccessTokenDto } from './dto/issue-process-public-access-token.dto';
import { RevokeProcessPublicAccessTokenDto } from './dto/revoke-process-public-access-token.dto';
import {
  CompleteProcessStepByPublicTokenDto,
  PublicTokenDto,
  SaveProcessStepDraftByPublicTokenDto,
} from './dto/public-token.dto';
import { StartPublicOnboardingDto } from './dto/start-public-onboarding.dto';
import { IssuePublicOnboardingEmbedKeyDto } from './dto/issue-public-onboarding-embed-key.dto';
import {
  MICROSERVICE_COMPLETE_PROCESS_STEP_BY_PUBLIC_TOKEN_PATTERN,
  MICROSERVICE_GET_PROCESS_RUNNER_BY_PUBLIC_TOKEN_PATTERN,
  MICROSERVICE_ISSUE_PROCESS_PUBLIC_ACCESS_TOKEN_PATTERN,
  MICROSERVICE_ISSUE_PUBLIC_ONBOARDING_EMBED_KEY_PATTERN,
  MICROSERVICE_REVOKE_PROCESS_PUBLIC_ACCESS_TOKEN_PATTERN,
  MICROSERVICE_SAVE_PROCESS_STEP_DRAFT_BY_PUBLIC_TOKEN_PATTERN,
  MICROSERVICE_START_PUBLIC_ONBOARDING_PATTERN,
  MICROSERVICE_VALIDATE_PROCESS_PUBLIC_ACCESS_TOKEN_PATTERN,
} from './constants';
import type {
  CompleteProcessStepByPublicTokenResult,
  IssueProcessPublicAccessTokenResult,
  IssuePublicOnboardingEmbedKeyResult,
  PublicProcessRunnerPayload,
  SaveProcessStepDraftByPublicTokenResult,
  StartPublicOnboardingResult,
  ValidateProcessPublicAccessTokenResult,
} from './interfaces/process-public-access.interfaces';

@Controller()
export class ProcessPublicAccessController {
  constructor(
    private readonly processPublicAccessService: ProcessPublicAccessService,
  ) {}

  @MessagePattern(MICROSERVICE_ISSUE_PROCESS_PUBLIC_ACCESS_TOKEN_PATTERN)
  @RequirePermissions('process_instances.create')
  @UsePipes(AppRpcValidationPipe)
  issue(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: IssueProcessPublicAccessTokenDto,
  ): Promise<IssueProcessPublicAccessTokenResult> {
    return this.processPublicAccessService.issue(userId, dto);
  }

  @MessagePattern(MICROSERVICE_REVOKE_PROCESS_PUBLIC_ACCESS_TOKEN_PATTERN)
  @RequirePermissions('process_instances.update')
  @UsePipes(AppRpcValidationPipe)
  revoke(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: RevokeProcessPublicAccessTokenDto,
  ): Promise<{ status: 'revoked'; processPublicAccessTokenId: number }> {
    return this.processPublicAccessService.revoke(userId, dto);
  }

  /** Auth — issue signed embed credential for website HTML (not a process token). */
  @MessagePattern(MICROSERVICE_ISSUE_PUBLIC_ONBOARDING_EMBED_KEY_PATTERN)
  @RequirePermissions('process_instances.create')
  @UsePipes(AppRpcValidationPipe)
  issuePublicOnboardingEmbedKey(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: IssuePublicOnboardingEmbedKeyDto,
  ): Promise<IssuePublicOnboardingEmbedKeyResult> {
    return this.processPublicAccessService.issuePublicOnboardingEmbedKey(
      userId,
      dto,
    );
  }

  /**
   * Public website embed / page entry (no JWT).
   * CAPTCHA + edge rate limit at gateway; core verifies embedKey + soft quota.
   */
  @MessagePattern(MICROSERVICE_START_PUBLIC_ONBOARDING_PATTERN)
  @UsePipes(AppRpcValidationPipe)
  startPublicOnboarding(
    @Payload('data') dto: StartPublicOnboardingDto,
  ): Promise<StartPublicOnboardingResult> {
    return this.processPublicAccessService.startPublicOnboarding(dto);
  }

  /** Public — token-only (no JWT). Gateway must not require auth. */
  @MessagePattern(MICROSERVICE_VALIDATE_PROCESS_PUBLIC_ACCESS_TOKEN_PATTERN)
  @UsePipes(AppRpcValidationPipe)
  validate(
    @Payload('data') dto: PublicTokenDto,
  ): Promise<ValidateProcessPublicAccessTokenResult> {
    return this.processPublicAccessService.validate(dto.token);
  }

  /** Public — token-only runner scoped to allowed steps (+ publicForm). */
  @MessagePattern(MICROSERVICE_GET_PROCESS_RUNNER_BY_PUBLIC_TOKEN_PATTERN)
  @UsePipes(AppRpcValidationPipe)
  getRunner(
    @Payload('data') dto: PublicTokenDto,
  ): Promise<PublicProcessRunnerPayload> {
    return this.processPublicAccessService.getRunnerByToken(dto.token);
  }

  /** Public — draft save; token stays active. */
  @MessagePattern(MICROSERVICE_SAVE_PROCESS_STEP_DRAFT_BY_PUBLIC_TOKEN_PATTERN)
  @UsePipes(AppRpcValidationPipe)
  saveDraft(
    @Payload('data') dto: SaveProcessStepDraftByPublicTokenDto,
  ): Promise<SaveProcessStepDraftByPublicTokenResult> {
    return this.processPublicAccessService.saveDraftByToken(
      dto.token,
      dto.stepInstanceId,
      dto.values,
    );
  }

  /** Public — persist values (optional), complete step, consume token. */
  @MessagePattern(MICROSERVICE_COMPLETE_PROCESS_STEP_BY_PUBLIC_TOKEN_PATTERN)
  @UsePipes(AppRpcValidationPipe)
  completeStep(
    @Payload('data') dto: CompleteProcessStepByPublicTokenDto,
  ): Promise<CompleteProcessStepByPublicTokenResult> {
    return this.processPublicAccessService.completeStepByToken(
      dto.token,
      dto.stepInstanceId,
      dto.correlationId,
      dto.values,
    );
  }
}
