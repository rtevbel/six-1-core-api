import { PLATFORM_EVENT_NAMES } from '../../events/constants/platform-event-names.constants';
import type {
  PlatformNotificationRuleSeedEntry,
  PlatformNotificationTemplateSeedEntry,
} from './platform-notification-templates.seed';

/**
 * De Boer (deboer-bouw) email templates + rules for customer onboarding → project DP.
 * Rules are seeded tenant-scoped to deboer-bouw (not global).
 */

export const DEBOER_ONBOARDING_NOTIFICATION_TEMPLATE_SEED: PlatformNotificationTemplateSeedEntry[] =
  [
    {
      key: 'deboer_onboarding_received',
      name: 'De Boer — Request received (customer thank-you)',
      subject:
        'We received your request{{#if entity.fields.company_name}} — {{entity.fields.company_name}}{{/if}}',
      message: [
        'Hello {{recipient.name}},',
        '',
        'Thank you for contacting De Boer bouw & ontwikkeling.',
        'We have received your details and will verify your request shortly.',
        '',
        '{{#if entity.fields.site_address}}Site: {{entity.fields.site_address}}, {{entity.fields.site_postal_code}} {{entity.fields.site_city}}{{/if}}',
        '{{#if entity.fields.business_area}}Business area: {{entity.fields.business_area}}{{/if}}',
        '{{#if entity.fields.service_request}}Requested service: {{entity.fields.service_request}}{{/if}}',
        '',
        'You do not need to reply to this message. A De Boer colleague will contact you if we need more information.',
        '',
        'Kind regards,',
        'De Boer bouw & ontwikkeling',
      ].join('\n'),
      requiredPaths: ['recipient.name'],
    },
    {
      key: 'deboer_intake_internal_alert',
      name: 'De Boer — New intake submitted (internal)',
      subject: 'New customer intake — Your details submitted',
      message: [
        'Hello {{recipient.name}},',
        '',
        'A customer completed Step 1 (Your details) for De Boer customer onboarding.',
        '{{#if process.stepName}}Step: {{process.stepName}}{{/if}}',
        '{{#if urls.processRunner}}Open the process runner: {{urls.processRunner}}{{/if}}',
        '',
        'Please continue with Verify & register customer.',
        '',
        'Kind regards,',
        'SIX1 · De Boer onboarding',
      ].join('\n'),
      requiredPaths: ['recipient.name'],
    },
    {
      key: 'deboer_onboarding_step_ready',
      name: 'De Boer — Onboarding step ready',
      subject: 'Action required: {{process.stepName}}',
      message: [
        'Hello {{recipient.name}},',
        '',
        'The customer onboarding step "{{process.stepName}}" is ready for your action.',
        '{{#if entity.fields.company_name}}Customer / organisation: {{entity.fields.company_name}}{{/if}}',
        '{{#if entity.fields.contact_email}}Contact email: {{entity.fields.contact_email}}{{/if}}',
        '{{#if entity.fields.site_city}}Site city: {{entity.fields.site_city}}{{/if}}',
        '',
        '{{#if urls.processRunner}}Open the process runner: {{urls.processRunner}}{{/if}}',
        '',
        'Kind regards,',
        'SIX1 · De Boer onboarding',
      ].join('\n'),
      requiredPaths: ['recipient.name', 'process.stepName'],
    },
    {
      key: 'deboer_onboarding_completed',
      name: 'De Boer — Onboarding completed',
      subject: 'Customer onboarding completed — project setup starting',
      message: [
        'Hello {{recipient.name}},',
        '',
        'Customer onboarding has been completed for De Boer bouw & ontwikkeling.',
        'Project setup will start automatically.',
        '{{#if workflow.subjectType}}Subject: {{workflow.subjectType}} #{{workflow.subjectId}}{{/if}}',
        '{{#if payload.customerId}}Customer id: {{payload.customerId}}{{/if}}',
        '',
        'Kind regards,',
        'SIX1 · De Boer onboarding',
      ].join('\n'),
      requiredPaths: ['recipient.name'],
    },
    {
      key: 'deboer_planning_ready',
      name: 'De Boer — Planning step ready',
      subject: 'Planning ready: review schedule and crew',
      message: [
        'Hello {{recipient.name}},',
        '',
        'The Planning step is ready for the De Boer project.',
        'Please review schedule, crew skills, and dependencies before execution work starts.',
        '{{#if process.stepName}}Step: {{process.stepName}}{{/if}}',
        '{{#if urls.processRunner}}Open the process runner: {{urls.processRunner}}{{/if}}',
        '',
        'Kind regards,',
        'SIX1 · De Boer project',
      ].join('\n'),
      requiredPaths: ['recipient.name'],
    },
    {
      key: 'deboer_execution_step_ready',
      name: 'De Boer — Execution step ready',
      subject: 'Work ready: {{process.stepName}}',
      message: [
        'Hello {{recipient.name}},',
        '',
        'The execution step "{{process.stepName}}" is ready.',
        '{{#if urls.processRunner}}Open the process runner: {{urls.processRunner}}{{/if}}',
        '',
        'Kind regards,',
        'SIX1 · De Boer project',
      ].join('\n'),
      requiredPaths: ['recipient.name', 'process.stepName'],
    },
    {
      key: 'deboer_project_completed',
      name: 'De Boer — Project completed',
      subject: 'Project completed — handover closed',
      message: [
        'Hello {{recipient.name}},',
        '',
        'The De Boer project process has completed (handover closed).',
        '{{#if workflow.subjectType}}Subject: {{workflow.subjectType}} #{{workflow.subjectId}}{{/if}}',
        '',
        'Kind regards,',
        'SIX1 · De Boer project',
      ].join('\n'),
      requiredPaths: ['recipient.name'],
    },
  ];

export const DEBOER_ONBOARDING_NOTIFICATION_RULE_SEED: PlatformNotificationRuleSeedEntry[] =
  [
    {
      eventName: PLATFORM_EVENT_NAMES.PROCESS_STEP_READY,
      templateKey: 'deboer_onboarding_step_ready',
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
      templateKey: 'deboer_planning_ready',
      recipientSpec: { type: 'assignee' },
      filterJson: { '==': [{ var: 'data.stepName' }, 'Planning'] },
      priority: 130,
    },
    {
      eventName: PLATFORM_EVENT_NAMES.PROCESS_STEP_READY,
      templateKey: 'deboer_execution_step_ready',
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
      templateKey: 'deboer_onboarding_completed',
      recipientSpec: { type: 'tenant_admins' },
      priority: 130,
    },
    {
      eventName: PLATFORM_EVENT_NAMES.PROCESS_COMPLETED,
      templateKey: 'deboer_project_completed',
      recipientSpec: { type: 'tenant_admins' },
      filterJson: { '==': [{ var: 'data.subjectType' }, 'project'] },
      priority: 130,
    },
  ];

/** Fired when Step 1 completes — alert De Boer admins that intake arrived. */
export const DEBOER_STEP1_INTERNAL_ALERT_RULE: PlatformNotificationRuleSeedEntry =
  {
    eventName: PLATFORM_EVENT_NAMES.PROCESS_STEP_COMPLETED,
    templateKey: 'deboer_intake_internal_alert',
    recipientSpec: { type: 'tenant_admins' },
    filterJson: { '==': [{ var: 'data.stepName' }, 'Your details'] },
    priority: 125,
  };
