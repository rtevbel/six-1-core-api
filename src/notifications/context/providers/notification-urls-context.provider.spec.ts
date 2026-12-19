import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { NOTIFICATION_PUBLIC_BASE_URL_KEY } from '../../../common/constants';
import { NotificationUrlsContextProvider } from './notification-urls-context.provider';
import { createEmptyNotificationContext } from '../notification-context.types';

describe('NotificationUrlsContextProvider', () => {
  let provider: NotificationUrlsContextProvider;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationUrlsContextProvider,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) =>
              key === NOTIFICATION_PUBLIC_BASE_URL_KEY
                ? 'https://app.example.com'
                : null,
            ),
          },
        },
      ],
    }).compile();

    provider = module.get(NotificationUrlsContextProvider);
  });

  it('hydrates urls.dpRunner and aligns urls.processRunner to Shell path', () => {
    const context = createEmptyNotificationContext();
    context.process.instanceId = 173;
    context.process.stepInstanceId = 456;

    provider.apply(
      context,
      {
        payload: {},
        entityType: null,
        entityId: null,
        tenantId: 5,
        recipientUserId: 1,
        eventName: 'six1-event.process_step_ready',
        occurredAt: null,
        correlationId: null,
        causationId: null,
        actorUserId: null,
      },
      { processInstanceId: 173, stepInstanceId: 456 },
    );

    expect(context.urls.dpRunner).toBe(
      'https://app.example.com/dp-runner/173?step=456',
    );
    expect(context.urls.processRunner).toBe(
      'https://app.example.com/dp-runner/173?step=456',
    );
    expect(context.urls.action).toBe(
      'https://app.example.com/dp-runner/173?step=456',
    );
  });

  it('sets urls.action from configured workSurface', () => {
    const context = createEmptyNotificationContext();
    context.process.instanceId = 173;
    context.process.stepInstanceId = 456;
    context.process.workSurface = 'planner';
    context.process.projectId = 21;

    provider.apply(
      context,
      {
        payload: {},
        entityType: null,
        entityId: null,
        tenantId: 5,
        recipientUserId: 1,
        eventName: 'six1-event.process_step_ready',
        occurredAt: null,
        correlationId: null,
        causationId: null,
        actorUserId: null,
      },
      { processInstanceId: 173, stepInstanceId: 456 },
    );

    expect(context.urls.planner).toBe(
      'https://app.example.com/planner?projectId=21',
    );
    expect(context.urls.action).toBe(
      'https://app.example.com/planner?projectId=21',
    );

    context.process.workSurface = 'task';
    context.process.taskId = 42;
    provider.apply(
      context,
      {
        payload: {},
        entityType: null,
        entityId: null,
        tenantId: 5,
        recipientUserId: 1,
        eventName: 'six1-event.process_step_ready',
        occurredAt: null,
        correlationId: null,
        causationId: null,
        actorUserId: null,
      },
      { processInstanceId: 173, stepInstanceId: 456 },
    );
    expect(context.urls.action).toBe('https://app.example.com/tasks/42');
  });

  it('hydrates urls.verification from payload token and workflow subject type', () => {
    const context = createEmptyNotificationContext();
    context.workflow.subjectType = 'customer';

    provider.applyVerificationUrl(context, {
      payload: { verification_token: 'tok-1' },
      entityType: null,
      entityId: null,
      tenantId: 5,
      recipientUserId: 1,
      eventName: 'six1-event.process_step_ready',
      occurredAt: null,
      correlationId: null,
      causationId: null,
      actorUserId: null,
    });

    expect(context.urls.verification).toBe(
      'https://app.example.com/verify-customer?token=tok-1',
    );
  });

  it('hydrates urls.verification from entity.fields after config object hydration', () => {
    const context = createEmptyNotificationContext();
    context.entity.objectType = 'customer';
    context.entity.fields = { verification_token: 'tok-entity' };

    provider.applyVerificationUrl(context, {
      payload: {},
      entityType: 'customer',
      entityId: 42,
      tenantId: 5,
      recipientUserId: 1,
      eventName: 'six1-event.process_step_ready',
      occurredAt: null,
      correlationId: null,
      causationId: null,
      actorUserId: null,
    });

    expect(context.urls.verification).toBe(
      'https://app.example.com/verify-customer?token=tok-entity',
    );
  });
});
