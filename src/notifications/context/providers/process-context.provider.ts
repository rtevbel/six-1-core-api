import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  NotificationBuildInput,
  NotificationBuildOptions,
  NotificationContext,
} from '../notification-context.types';
import type { NormalizedNotificationContextSource } from '../notification-context-source.util';
import { shouldHydrateProcessNamespace } from '../notification-context-hydration.util';
import { buildNotificationPublicUrl } from '../notification-public-url.util';
import { buildDpRunnerPath } from '../notification-dp-runner-url.util';
import { resolveProcessRef } from '../notification-process-ref.util';
import { NotificationProcessContextLoader } from '../notification-process-context.loader';
import { parseProcessStepExecutionConfig } from '../../../automation/process-step-execution.util';

/**
 * Hydrates `process.*` from envelope payload and optional DB rows (NV3).
 */
@Injectable()
export class ProcessContextProvider {
  constructor(
    private readonly configService: ConfigService,
    private readonly processLoader: NotificationProcessContextLoader,
  ) {}

  async apply(
    context: NotificationContext,
    source: NormalizedNotificationContextSource,
    input: NotificationBuildInput,
    options: NotificationBuildOptions = {},
  ): Promise<void> {
    const ref = resolveProcessRef(input, source);
    if (!ref.processInstanceId && !ref.stepInstanceId) {
      return;
    }

    this.applyPayloadRef(context, ref);

    let processInstanceId = ref.processInstanceId;
    const stepInstanceId =
      ref.stepInstanceId ?? context.process.stepInstanceId ?? null;

    if (stepInstanceId) {
      const step = await this.processLoader.loadStepInstance(stepInstanceId);
      if (step) {
        context.process.stepInstanceId = step.stepInstanceId;
        if (shouldHydrateProcessNamespace(options.requiredPaths)) {
          context.process.stepName = step.name ?? context.process.stepName;
          context.process.stepOrder =
            step.stepOrder ?? context.process.stepOrder;
          context.process.status = step.status ?? context.process.status;
        }
        const exec = parseProcessStepExecutionConfig(step.stepExtensionsJson);
        context.process.workSurface = exec.workSurface;
        context.process.completeOn = exec.completeOn;
        processInstanceId = processInstanceId ?? step.processInstanceId;

        const boundTask = await this.processLoader.loadBoundTask(
          step.stepInstanceId,
        );
        if (boundTask) {
          context.process.taskId = boundTask.taskId;
          context.process.projectId = boundTask.projectId;
          context.process.primaryAssigneeId = boundTask.primaryAssigneeId;
          context.process.dueAt = boundTask.dueAt
            ? boundTask.dueAt.toISOString()
            : null;
        }
      }
    }

    if (!shouldHydrateProcessNamespace(options.requiredPaths)) {
      await this.applyProcessSubject(context, processInstanceId);
      this.applyRunnerUrl(
        context,
        processInstanceId,
        ref.stepInstanceId ?? context.process.stepInstanceId,
      );
      return;
    }

    if (processInstanceId) {
      const process = await this.processLoader.loadProcessInstance(
        processInstanceId,
      );
      if (process) {
        context.process.instanceId = process.processInstanceId;
        context.process.templateId = process.processTemplateId;
        context.process.status = context.process.status ?? process.status;
        processInstanceId = process.processInstanceId;
        if (
          process.subjectType === 'project' &&
          process.subjectId &&
          !context.process.projectId
        ) {
          context.process.projectId = Number(process.subjectId);
        }
      }
    }

    this.applyRunnerUrl(
      context,
      processInstanceId,
      context.process.stepInstanceId ?? ref.stepInstanceId,
    );
  }

  private async applyProcessSubject(
    context: NotificationContext,
    processInstanceId: number | null | undefined,
  ): Promise<void> {
    if (!processInstanceId || context.process.projectId) {
      return;
    }
    const process =
      await this.processLoader.loadProcessInstance(processInstanceId);
    if (
      process?.subjectType === 'project' &&
      process.subjectId &&
      !context.process.projectId
    ) {
      context.process.projectId = Number(process.subjectId);
      context.process.instanceId =
        context.process.instanceId ?? process.processInstanceId;
    }
  }

  private applyPayloadRef(
    context: NotificationContext,
    ref: ReturnType<typeof resolveProcessRef>,
  ): void {
    if (ref.processInstanceId) {
      context.process.instanceId = ref.processInstanceId;
    }
    if (ref.stepInstanceId) {
      context.process.stepInstanceId = ref.stepInstanceId;
    }
    if (ref.stepName) {
      context.process.stepName = ref.stepName;
    }
    if (ref.stepOrder != null) {
      context.process.stepOrder = ref.stepOrder;
    }
    if (ref.processTemplateId != null) {
      context.process.templateId = ref.processTemplateId;
    }
    if (ref.stepStatus) {
      context.process.status = ref.stepStatus;
    } else if (ref.processStatus) {
      context.process.status = ref.processStatus;
    }
  }

  private applyRunnerUrl(
    context: NotificationContext,
    processInstanceId: number | null | undefined,
    stepInstanceId?: number | null,
  ): void {
    if (!processInstanceId) {
      return;
    }

    context.process.runnerUrl =
      buildNotificationPublicUrl(
        this.configService,
        buildDpRunnerPath(processInstanceId, stepInstanceId),
      ) ?? null;
  }
}
