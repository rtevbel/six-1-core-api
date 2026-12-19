import { PLATFORM_EVENT_NAMES } from '../../events/constants/platform-event-names.constants';
import type {
  PlatformNotificationRuleSeedEntry,
  PlatformNotificationTemplateSeedEntry,
} from './platform-notification-templates.seed';

/**
 * Generic email templates + rules for customer onboarding → project DP.
 * Seeded tenant-scoped to the pack publish tenant (not global).
 */

export const CUSTOMER_ONBOARDING_NOTIFICATION_TEMPLATE_SEED: PlatformNotificationTemplateSeedEntry[] =
  [
    {
      key: 'onboarding_received',
      name: 'Request received (customer thank-you)',
      subject:
        'We received your request{{#if entity.fields.company_name}} — {{entity.fields.company_name}}{{/if}}',
      message: [
        'Hello {{recipient.name}},',
        '',
        'Thank you for contacting{{#if tenant.name}} {{tenant.name}}{{/if}}.',
        'We have received your details and will verify your request shortly.',
        '',
        '{{#if entity.fields.site_address}}Site: {{entity.fields.site_address}}, {{entity.fields.site_postal_code}} {{entity.fields.site_city}}{{/if}}',
        '{{#if entity.fields.business_area}}Business area: {{entity.fields.business_area}}{{/if}}',
        '{{#if entity.fields.service_request}}Requested service: {{entity.fields.service_request}}{{/if}}',
        '',
        'You do not need to reply to this message. A colleague will contact you if we need more information.',
        '',
        'Kind regards,',
        '{{#if tenant.name}}{{tenant.name}}{{else}}Customer service{{/if}}',
      ].join('\n'),
      requiredPaths: ['recipient.name', 'tenant.name'],
    },
    {
      key: 'intake_internal_alert',
      name: 'New intake submitted (internal)',
      subject: 'New customer intake — Your details submitted',
      message: [
        'Hello {{recipient.name}},',
        '',
        'A customer completed Step 1 (Your details) for customer onboarding.',
        '{{#if process.stepName}}Step: {{process.stepName}}{{/if}}',
        '{{#if urls.dpRunner}}Open in DP Runner: {{urls.dpRunner}}{{else if urls.processRunner}}Open: {{urls.processRunner}}{{/if}}',
        '',
        'Please continue with Verify & register customer.',
        '',
        'Kind regards,',
        'SIX1 · Customer onboarding',
      ].join('\n'),
      requiredPaths: ['recipient.name'],
    },
    {
      key: 'onboarding_step_ready',
      name: 'Onboarding step ready',
      subject: 'Action required: {{process.stepName}}',
      message: [
        'Hello {{recipient.name}},',
        '',
        'The customer onboarding step "{{process.stepName}}" is ready for your action.',
        '{{#if entity.fields.company_name}}Customer / organisation: {{entity.fields.company_name}}{{/if}}',
        '{{#if entity.fields.contact_email}}Contact email: {{entity.fields.contact_email}}{{/if}}',
        '{{#if entity.fields.site_city}}Site city: {{entity.fields.site_city}}{{/if}}',
        '',
        '{{#if urls.dpRunner}}Open in DP Runner: {{urls.dpRunner}}{{else if urls.processRunner}}Open: {{urls.processRunner}}{{/if}}',
        '',
        'Kind regards,',
        'SIX1 · Customer onboarding',
      ].join('\n'),
      requiredPaths: ['recipient.name', 'process.stepName'],
    },
    {
      key: 'onboarding_completed',
      name: 'Onboarding completed',
      subject: 'Customer onboarding completed — project setup starting',
      message: [
        'Hello {{recipient.name}},',
        '',
        'Customer onboarding has been completed{{#if tenant.name}} for {{tenant.name}}{{/if}}.',
        'Project setup will start automatically.',
        '{{#if workflow.subjectType}}Subject: {{workflow.subjectType}} #{{workflow.subjectId}}{{/if}}',
        '{{#if payload.customerId}}Customer id: {{payload.customerId}}{{/if}}',
        '',
        'Kind regards,',
        'SIX1 · Customer onboarding',
      ].join('\n'),
      requiredPaths: ['recipient.name', 'tenant.name'],
    },
    {
      key: 'planning_ready',
      name: 'Planning step ready',
      subject: 'Planning ready: review schedule and crew',
      message: [
        'Hello {{recipient.name}},',
        '',
        'The Planning step is ready for this project.',
        'Please review schedule, crew skills, and dependencies before execution work starts.',
        '{{#if process.stepName}}Step: {{process.stepName}}{{/if}}',
        '{{#if process.projectId}}Project: #{{process.projectId}}{{/if}}',
        '{{#if process.dueAt}}Due: {{process.dueAt}}{{/if}}',
        '{{#if recipient.name}}Responsible: {{recipient.name}}{{/if}}',
        '{{#if urls.action}}Open: {{urls.action}}{{else if urls.planner}}Open Planner: {{urls.planner}}{{else if urls.dpRunner}}Open: {{urls.dpRunner}}{{/if}}',
        '',
        'Kind regards,',
        'SIX1 · Project execution',
      ].join('\n'),
      requiredPaths: ['recipient.name', 'urls.action'],
    },
    {
      key: 'execution_step_ready',
      name: 'Execution step ready',
      subject: 'Work ready: {{process.stepName}}',
      message: [
        'Hello {{recipient.name}},',
        '',
        'The execution step "{{process.stepName}}" is ready.',
        '{{#if process.projectId}}Project: #{{process.projectId}}{{/if}}',
        '{{#if process.taskId}}Task: #{{process.taskId}}{{/if}}',
        '{{#if process.dueAt}}Due: {{process.dueAt}}{{/if}}',
        '{{#if recipient.name}}Responsible: {{recipient.name}}{{/if}}',
        'Complete the required work form before closing the task.',
        '{{#if urls.action}}Open: {{urls.action}}{{else if urls.task}}Open task: {{urls.task}}{{else if urls.dpRunner}}Open: {{urls.dpRunner}}{{/if}}',
        '',
        'Kind regards,',
        'SIX1 · Project execution',
      ].join('\n'),
      requiredPaths: ['recipient.name', 'process.stepName', 'urls.action'],
    },
    {
      key: 'project_completed',
      name: 'Project completed',
      subject: 'Project completed — handover closed',
      message: [
        'Hello {{recipient.name}},',
        '',
        'The project process has completed (handover closed).',
        '{{#if workflow.subjectType}}Subject: {{workflow.subjectType}} #{{workflow.subjectId}}{{/if}}',
        '',
        'Kind regards,',
        'SIX1 · Project execution',
      ].join('\n'),
      requiredPaths: ['recipient.name'],
    },
  ];

export const CUSTOMER_ONBOARDING_NOTIFICATION_RULE_SEED: PlatformNotificationRuleSeedEntry[] =
  [
    {
      eventName: PLATFORM_EVENT_NAMES.PROCESS_STEP_READY,
      templateKey: 'onboarding_step_ready',
      recipientSpec: { type: 'assignee' },
      filterJson: {
        and: [
          { '!!': [{ var: 'data.assigneeId' }] },
          {
            in: [
              { var: 'data.stepName' },
              [
                'Verify & register customer',
                'Requirements',
                'Finish onboarding',
                'Confirm project',
              ],
            ],
          },
        ],
      },
      priority: 130,
    },
    {
      eventName: PLATFORM_EVENT_NAMES.PROCESS_STEP_READY,
      templateKey: 'planning_ready',
      recipientSpec: { type: 'assignee' },
      filterJson: { '==': [{ var: 'data.stepName' }, 'Planning'] },
      priority: 130,
    },
    {
      eventName: PLATFORM_EVENT_NAMES.PROCESS_STEP_READY,
      templateKey: 'execution_step_ready',
      recipientSpec: { type: 'assignee' },
      filterJson: {
        in: [
          { var: 'data.stepName' },
          [
            'Site survey',
            'Preparation & materials',
            'Execution',
            'Handover',
          ],
        ],
      },
      priority: 130,
    },
    {
      eventName: PLATFORM_EVENT_NAMES.CUSTOMER_ONBOARDING_COMPLETED,
      templateKey: 'onboarding_completed',
      recipientSpec: { type: 'tenant_admins' },
      priority: 130,
    },
    {
      eventName: PLATFORM_EVENT_NAMES.PROCESS_COMPLETED,
      templateKey: 'project_completed',
      recipientSpec: { type: 'tenant_admins' },
      filterJson: { '==': [{ var: 'data.subjectType' }, 'project'] },
      priority: 130,
    },
  ];

/** Fired when Step 1 completes — alert tenant admins that intake arrived. */
export const CUSTOMER_ONBOARDING_STEP1_INTERNAL_ALERT_RULE: PlatformNotificationRuleSeedEntry =
  {
    eventName: PLATFORM_EVENT_NAMES.PROCESS_STEP_COMPLETED,
    templateKey: 'intake_internal_alert',
    recipientSpec: { type: 'tenant_admins' },
    filterJson: { '==': [{ var: 'data.stepName' }, 'Your details'] },
    priority: 125,
  };

/**
 * Staff step-ready / intake templates that also need an in-app (`system`) channel
 * for the authenticated nav bell (DP Runner Shell deep links).
 */
export const CUSTOMER_ONBOARDING_STAFF_DUAL_CHANNEL_TEMPLATE_KEYS = [
  'intake_internal_alert',
  'onboarding_step_ready',
  'planning_ready',
  'execution_step_ready',
] as const;

/** In-app (system) copies of staff dual-channel templates. */
export const CUSTOMER_ONBOARDING_SYSTEM_NOTIFICATION_TEMPLATE_SEED: PlatformNotificationTemplateSeedEntry[] =
  CUSTOMER_ONBOARDING_NOTIFICATION_TEMPLATE_SEED.filter((template) =>
    (CUSTOMER_ONBOARDING_STAFF_DUAL_CHANNEL_TEMPLATE_KEYS as readonly string[]).includes(
      template.key,
    ),
  ).map((template) => ({
    ...template,
    key: `${template.key}_system`,
    name: `${template.name} (in-app)`,
  }));

/** Parallel system-channel rules for staff dual-channel events. */
export const CUSTOMER_ONBOARDING_SYSTEM_NOTIFICATION_RULE_SEED: PlatformNotificationRuleSeedEntry[] =
  [
    ...CUSTOMER_ONBOARDING_NOTIFICATION_RULE_SEED.filter((rule) =>
      (CUSTOMER_ONBOARDING_STAFF_DUAL_CHANNEL_TEMPLATE_KEYS as readonly string[]).includes(
        rule.templateKey,
      ),
    ).map((rule) => ({
      ...rule,
      templateKey: `${rule.templateKey}_system`,
    })),
    {
      ...CUSTOMER_ONBOARDING_STEP1_INTERNAL_ALERT_RULE,
      templateKey: 'intake_internal_alert_system',
    },
  ];
