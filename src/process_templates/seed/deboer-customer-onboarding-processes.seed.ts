import { QueryRunner } from 'typeorm';
import { PLATFORM_EVENT_NAMES } from '../../events/constants/platform-event-names.constants';
import { PROCESS_START_RULE_SUBJECT_ID_WORKFLOW_SELF } from '../../process_start_rules/constants';
import { DEFAULT_COMPLETION_RULE } from '../../automation/process-step-object-binding.constants';
import {
  DEBOER_INTAKE_OBJECT_TYPE,
  DEBOER_REQUIREMENTS_OBJECT_TYPE,
  seedDeboerCustomerOnboardingOd,
} from './deboer-customer-onboarding-od.seed';

/**
 * De Boer (deboer-bouw) customer onboarding → project DP pack (Phase B).
 *
 * Seeds OD forms first, then DP-A / DP-B + start rule.
 * Prerequisites: tenant `deboer-bouw` (see db/seed_client_deboer_emmeloord_demo_data.sql).
 */

/** Published DP-A name for De Boer public/embed start resolution. */
export const DEBOER_CUSTOMER_ONBOARDING_DP_A_NAME =
  'De Boer — Customer onboarding';
export const DEBOER_CUSTOMER_ONBOARDING_DP_B_NAME =
  'De Boer — Project setup & execution';

const DP_A_NAME = DEBOER_CUSTOMER_ONBOARDING_DP_A_NAME;
const DP_B_NAME = DEBOER_CUSTOMER_ONBOARDING_DP_B_NAME;
const LANGUAGE_ID = 1;

const INTERNAL_SPEC = { type: 'tenant_role', roleName: 'Admin' };
const PLANNER_SPEC = { type: 'tenant_role', roleName: 'Member' };

type BindingMode = 'create_on_enter' | 'use_existing';

interface SeededIds {
  creatorTenantUserId: number;
  creatorUserId: number;
  tenantId: number;
  objects: Record<string, number>;
}

export async function seedDeboerCustomerOnboardingProcesses(
  queryRunner: QueryRunner,
): Promise<void> {
  const od = await seedDeboerCustomerOnboardingOd(queryRunner);
  const ids = await resolveIds(queryRunner, od.objects);
  await seedDpA(queryRunner, ids);
  const dpBId = await seedDpB(queryRunner, ids);
  await seedStartRule(queryRunner, ids, dpBId);
}

async function resolveIds(
  queryRunner: QueryRunner,
  odObjects: Record<string, number>,
): Promise<SeededIds> {
  const tenantRows: Array<{ tenant_id: number }> = await queryRunner.query(
    `SELECT tenant_id FROM tenants WHERE tenant_indentifier = 'deboer-bouw' LIMIT 1`,
  );
  if (!tenantRows[0]?.tenant_id) {
    throw new Error(
      'seedDeboerCustomerOnboardingProcesses: tenant deboer-bouw not found',
    );
  }
  const tenantId = Number(tenantRows[0].tenant_id);

  const tuRows: Array<{ tenant_user_id: number }> = await queryRunner.query(
    `SELECT tenant_user_id FROM tenant_users WHERE tenant_id = ? ORDER BY tenant_user_id ASC LIMIT 1`,
    [tenantId],
  );
  if (!tuRows[0]?.tenant_user_id) {
    throw new Error(
      'seedDeboerCustomerOnboardingProcesses: no tenant_users for deboer-bouw',
    );
  }

  const userRows: Array<{ user_id: number }> = await queryRunner.query(
    `SELECT user_id FROM users WHERE username = 'system' LIMIT 1`,
  );
  const fallback = userRows[0]?.user_id
    ? userRows
    : await queryRunner.query(
        `SELECT user_id FROM users ORDER BY user_id ASC LIMIT 1`,
      );
  if (!fallback[0]?.user_id) {
    throw new Error('seedDeboerCustomerOnboardingProcesses: no users row');
  }

  const required = [
    'customer',
    'project',
    DEBOER_INTAKE_OBJECT_TYPE,
    DEBOER_REQUIREMENTS_OBJECT_TYPE,
  ];
  for (const key of required) {
    if (!odObjects[key]) {
      throw new Error(
        `seedDeboerCustomerOnboardingProcesses: missing OD object ${key}`,
      );
    }
  }

  return {
    creatorTenantUserId: Number(tuRows[0].tenant_user_id),
    creatorUserId: Number(fallback[0].user_id),
    tenantId,
    objects: odObjects,
  };
}

async function findTemplateIdByName(
  queryRunner: QueryRunner,
  ids: SeededIds,
  name: string,
): Promise<number | null> {
  const rows: Array<{ process_template_id: number }> = await queryRunner.query(
    `
    SELECT pt.process_template_id
      FROM process_templates pt
      JOIN process_template_descriptions d
        ON d.process_template_id = pt.process_template_id
     WHERE d.name = ?
       AND d.language_id = ?
       AND pt.tenant_id = ?
     LIMIT 1
    `,
    [name, LANGUAGE_ID, ids.tenantId],
  );
  return rows[0]?.process_template_id
    ? Number(rows[0].process_template_id)
    : null;
}

async function insertTemplate(
  queryRunner: QueryRunner,
  ids: SeededIds,
  name: string,
  description: string,
): Promise<number> {
  const existing = await findTemplateIdByName(queryRunner, ids, name);
  if (existing) {
    return existing;
  }

  await queryRunner.query(
    `
    INSERT INTO process_templates (
      tenant_id, created_by, updated_by, status, created_at, updated_at
    ) VALUES (?, ?, ?, 'PUBLISHED', NOW(6), NOW(6))
    `,
    [ids.tenantId, ids.creatorTenantUserId, ids.creatorTenantUserId],
  );
  const inserted: Array<{ id: number }> = await queryRunner.query(
    `SELECT LAST_INSERT_ID() AS id`,
  );
  const templateId = Number(inserted[0].id);

  await queryRunner.query(
    `
    INSERT INTO process_template_descriptions (
      process_template_id, language_id, name, description, created_at
    ) VALUES (?, ?, ?, ?, NOW(6))
    `,
    [templateId, LANGUAGE_ID, name, description],
  );

  return templateId;
}

async function insertStep(
  queryRunner: QueryRunner,
  ids: SeededIds,
  templateId: number,
  params: {
    order: number;
    name: string;
    description: string;
    assigneeSpec?: Record<string, unknown> | null;
    extensions?: Record<string, unknown> | null;
  },
): Promise<number> {
  const existing: Array<{ process_template_step_id: number }> =
    await queryRunner.query(
      `
      SELECT pts.process_template_step_id
        FROM process_template_steps pts
        JOIN process_template_step_descriptions d
          ON d.process_template_step_id = pts.process_template_step_id
       WHERE pts.process_template_id = ?
         AND pts.step_order = ?
         AND d.language_id = ?
         AND d.name = ?
       LIMIT 1
      `,
      [templateId, params.order, LANGUAGE_ID, params.name],
    );
  if (existing[0]?.process_template_step_id) {
    const stepId = Number(existing[0].process_template_step_id);
    await queryRunner.query(
      `
      UPDATE process_template_steps
         SET assignee_spec = CAST(? AS JSON),
             step_extensions_json = CAST(? AS JSON),
             updated_by = ?,
             updated_at = NOW(6)
       WHERE process_template_step_id = ?
      `,
      [
        params.assigneeSpec ? JSON.stringify(params.assigneeSpec) : null,
        params.extensions ? JSON.stringify(params.extensions) : null,
        ids.creatorTenantUserId,
        stepId,
      ],
    );
    await queryRunner.query(
      `
      UPDATE process_template_step_descriptions
         SET description = ?
       WHERE process_template_step_id = ? AND language_id = ?
      `,
      [params.description, stepId, LANGUAGE_ID],
    );
    return stepId;
  }

  await queryRunner.query(
    `
    INSERT INTO process_template_steps (
      process_template_id,
      task_type,
      step_order,
      is_optional,
      assignee_spec,
      step_extensions_json,
      created_by,
      updated_by,
      created_at,
      updated_at
    ) VALUES (?, 'manual', ?, 0, CAST(? AS JSON), CAST(? AS JSON), ?, ?, NOW(6), NOW(6))
    `,
    [
      templateId,
      params.order,
      params.assigneeSpec ? JSON.stringify(params.assigneeSpec) : null,
      params.extensions ? JSON.stringify(params.extensions) : null,
      ids.creatorTenantUserId,
      ids.creatorTenantUserId,
    ],
  );
  const inserted: Array<{ id: number }> = await queryRunner.query(
    `SELECT LAST_INSERT_ID() AS id`,
  );
  const stepId = Number(inserted[0].id);

  await queryRunner.query(
    `
    INSERT INTO process_template_step_descriptions (
      process_template_step_id, language_id, name, description, created_at
    ) VALUES (?, ?, ?, ?, NOW(6))
    `,
    [stepId, LANGUAGE_ID, params.name, params.description],
  );

  return stepId;
}

async function insertBinding(
  queryRunner: QueryRunner,
  ids: SeededIds,
  stepId: number,
  configObjectId: number,
  bindingMode: BindingMode,
  orderIndex = 0,
): Promise<void> {
  await queryRunner.query(
    `
    INSERT INTO process_template_step_object_bindings (
      process_template_step_id,
      config_object_id,
      binding_mode,
      is_mandatory,
      completion_rule,
      order_index,
      created_by,
      updated_by,
      created_at,
      updated_at
    )
    SELECT ?, ?, ?, 1, CAST(? AS JSON), ?, ?, ?, NOW(6), NOW(6)
    WHERE NOT EXISTS (
      SELECT 1
        FROM process_template_step_object_bindings
       WHERE process_template_step_id = ?
         AND config_object_id = ?
    )
    `,
    [
      stepId,
      configObjectId,
      bindingMode,
      JSON.stringify(DEFAULT_COMPLETION_RULE),
      orderIndex,
      ids.creatorTenantUserId,
      ids.creatorTenantUserId,
      stepId,
      configObjectId,
    ],
  );

  await queryRunner.query(
    `
    UPDATE process_template_step_object_bindings
       SET binding_mode = ?,
           is_mandatory = 1,
           completion_rule = CAST(? AS JSON),
           order_index = ?,
           updated_by = ?,
           updated_at = NOW(6)
     WHERE process_template_step_id = ?
       AND config_object_id = ?
    `,
    [
      bindingMode,
      JSON.stringify(DEFAULT_COMPLETION_RULE),
      orderIndex,
      ids.creatorTenantUserId,
      stepId,
      configObjectId,
    ],
  );
}

async function insertAction(
  queryRunner: QueryRunner,
  ids: SeededIds,
  stepId: number,
  actionType: string,
  config: Record<string, unknown>,
  runOn = 'step_completed',
): Promise<void> {
  await queryRunner.query(
    `
    INSERT INTO process_template_step_actions (
      process_template_step_id,
      action_type,
      run_on,
      config,
      order_index,
      is_active,
      created_by,
      updated_by,
      created_at,
      updated_at
    )
    SELECT ?, ?, ?, CAST(? AS JSON), 0, 1, ?, ?, NOW(6), NOW(6)
    WHERE NOT EXISTS (
      SELECT 1
        FROM process_template_step_actions
       WHERE process_template_step_id = ?
         AND action_type = ?
         AND run_on = ?
    )
    `,
    [
      stepId,
      actionType,
      runOn,
      JSON.stringify(config),
      ids.creatorTenantUserId,
      ids.creatorTenantUserId,
      stepId,
      actionType,
      runOn,
    ],
  );
}

async function resolveEmailChannelAndTemplate(
  queryRunner: QueryRunner,
  templateName: string,
): Promise<{ channelId: number; templateId: number } | null> {
  const channelRows: Array<{ channel_id: number }> = await queryRunner.query(
    `SELECT channel_id FROM notification_channels WHERE name = 'email' LIMIT 1`,
  );
  const templateRows: Array<{ template_id: number }> = await queryRunner.query(
    `SELECT template_id FROM notification_templates WHERE name = ? LIMIT 1`,
    [templateName],
  );
  if (!channelRows[0]?.channel_id || !templateRows[0]?.template_id) {
    return null;
  }
  return {
    channelId: Number(channelRows[0].channel_id),
    templateId: Number(templateRows[0].template_id),
  };
}

async function seedDpA(
  queryRunner: QueryRunner,
  ids: SeededIds,
): Promise<number> {
  const templateId = await insertTemplate(
    queryRunner,
    ids,
    DP_A_NAME,
    'Public/invite customer intake for De Boer: details, verification, requirements, then project kickoff event.',
  );

  const step1 = await insertStep(queryRunner, ids, templateId, {
    order: 1,
    name: 'Your details',
    description:
      'Tell us who you are and how we can reach you. This starts your request with De Boer bouw & ontwikkeling. You will see confirmation on this page when your submission is received.',
    assigneeSpec: INTERNAL_SPEC,
    extensions: {
      seedTask: false,
      ui: {
        helpText:
          'Complete all required fields. De Boer will follow up after verification.',
        publicEntry: true,
        confirmationMessage:
          'Thank you — your request has been received. De Boer will contact you after verification.',
      },
    },
  });
  await insertBinding(
    queryRunner,
    ids,
    step1,
    ids.objects[DEBOER_INTAKE_OBJECT_TYPE],
    'create_on_enter',
  );

  const thankYou = await resolveEmailChannelAndTemplate(
    queryRunner,
    'De Boer — Request received (customer thank-you)',
  );
  if (thankYou) {
    await insertAction(queryRunner, ids, step1, 'send_notification', {
      channelId: thankYou.channelId,
      templateId: thankYou.templateId,
      recipientSpec: {
        type: 'event_payload_field',
        path: 'data.contactEmail',
      },
    });
  }

  const step2 = await insertStep(queryRunner, ids, templateId, {
    order: 2,
    name: 'Verify & register customer',
    description:
      'Internal De Boer review: confirm contact details and create or promote the customer record from the intake draft.',
    assigneeSpec: INTERNAL_SPEC,
    extensions: {
      seedTask: false,
      defaultValues: {
        fromContext: {
          email: 'context.intake.contact_email',
          firstName: 'context.intake.contact_first_name',
          lastName: 'context.intake.contact_last_name',
          company_name: 'context.intake.company_name',
          customer_type: 'context.intake.customer_type',
          primary_phone: 'context.intake.contact_phone',
        },
      },
    },
  });
  await insertBinding(
    queryRunner,
    ids,
    step2,
    ids.objects.customer,
    'create_on_enter',
  );

  const step3 = await insertStep(queryRunner, ids, templateId, {
    order: 3,
    name: 'Requirements',
    description:
      'Confirm construction/service requirements (location, scope, skills, timing) before project setup.',
    assigneeSpec: INTERNAL_SPEC,
    extensions: {
      seedTask: false,
      defaultValues: {
        fromContext: {
          business_area: 'context.intake.business_area',
          service_type: 'context.intake.service_request',
          site_address: 'context.intake.site_address',
          site_postal_code: 'context.intake.site_postal_code',
          site_city: 'context.intake.site_city',
          scope_summary: 'context.intake.project_description',
        },
      },
    },
  });
  await insertBinding(
    queryRunner,
    ids,
    step3,
    ids.objects[DEBOER_REQUIREMENTS_OBJECT_TYPE],
    'create_on_enter',
  );

  const finish = await insertStep(queryRunner, ids, templateId, {
    order: 4,
    name: 'Finish onboarding',
    description:
      'Complete onboarding and notify the platform so project setup can start.',
    assigneeSpec: INTERNAL_SPEC,
    extensions: { seedTask: false },
  });
  await insertAction(queryRunner, ids, finish, 'emit_event', {
    eventName: PLATFORM_EVENT_NAMES.CUSTOMER_ONBOARDING_COMPLETED,
    payloadPaths: {
      customerId: 'context.customerId',
      parentProcessInstanceId: 'processInstanceId',
      tenantKey: 'deboer-bouw',
      businessArea: 'context.requirements.business_area',
      serviceType: 'context.requirements.service_type',
      siteAddress: 'context.requirements.site_address',
      siteCity: 'context.requirements.site_city',
      sitePostalCode: 'context.requirements.site_postal_code',
      scopeSummary: 'context.requirements.scope_summary',
    },
  });

  return templateId;
}

async function seedDpB(
  queryRunner: QueryRunner,
  ids: SeededIds,
): Promise<number> {
  const templateId = await insertTemplate(
    queryRunner,
    ids,
    DP_B_NAME,
    'Deferred project create, planning gate, then construction execution steps with taskDefaults.',
  );

  const step1 = await insertStep(queryRunner, ids, templateId, {
    order: 1,
    name: 'Confirm project',
    description:
      'Internal confirmation of the prefilled project form. Saving creates the project and seeds execution tasks.',
    assigneeSpec: INTERNAL_SPEC,
    extensions: {
      seedTask: false,
      defaultValues: {
        fromContext: {
          name: 'context.scopeSummary',
          description: 'context.scopeSummary',
          site_address: 'context.siteAddress',
          site_city: 'context.siteCity',
          site_postal_code: 'context.sitePostalCode',
          business_area: 'context.businessArea',
          service_type: 'context.serviceType',
          scope_summary: 'context.scopeSummary',
        },
      },
    },
  });
  await insertBinding(
    queryRunner,
    ids,
    step1,
    ids.objects.project,
    'create_on_enter',
  );

  await insertStep(queryRunner, ids, templateId, {
    order: 2,
    name: 'Planning',
    description:
      'Planner reviews schedule, crew skills, and dependencies before execution work starts.',
    assigneeSpec: PLANNER_SPEC,
    extensions: { seedTask: false },
  });

  await insertStep(queryRunner, ids, templateId, {
    order: 3,
    name: 'Site survey',
    description:
      'On-site survey and measurements for the agreed nieuwbouw / renovatie scope.',
    assigneeSpec: PLANNER_SPEC,
    extensions: {
      taskDefaults: {
        priority: 'high',
        estimatedDuration: 4,
        effortHours: 4,
        statusControl: 'process',
      },
    },
  });

  await insertStep(queryRunner, ids, templateId, {
    order: 4,
    name: 'Preparation & materials',
    description:
      'Prepare materials, permits, and site logistics (incl. afbouw / installaties coordination as needed).',
    assigneeSpec: PLANNER_SPEC,
    extensions: {
      taskDefaults: {
        priority: 'medium',
        estimatedDuration: 8,
        effortHours: 8,
        statusControl: 'process',
      },
    },
  });

  await insertStep(queryRunner, ids, templateId, {
    order: 5,
    name: 'Execution',
    description:
      'Carry out the contracted construction or renovation work on site.',
    assigneeSpec: PLANNER_SPEC,
    extensions: {
      taskDefaults: {
        priority: 'high',
        estimatedDuration: 16,
        effortHours: 16,
        statusControl: 'process',
      },
    },
  });

  await insertStep(queryRunner, ids, templateId, {
    order: 6,
    name: 'Handover',
    description:
      'Final inspection, customer handover, and project close-out with De Boer.',
    assigneeSpec: INTERNAL_SPEC,
    extensions: {
      taskDefaults: {
        priority: 'medium',
        estimatedDuration: 2,
        effortHours: 2,
        statusControl: 'process',
      },
    },
  });

  return templateId;
}

async function seedStartRule(
  queryRunner: QueryRunner,
  ids: SeededIds,
  templateId: number,
): Promise<void> {
  await queryRunner.query(
    `
    INSERT INTO process_start_rules (
      tenant_id,
      event_name,
      filter_json,
      template_id,
      subject_type,
      subject_id_source,
      context_patch,
      priority,
      is_active,
      created_by,
      updated_by,
      created_at,
      updated_at
    )
    SELECT ?, ?, NULL, ?, 'workflow', ?, CAST(? AS JSON), 100, 1, ?, ?, NOW(6), NOW(6)
    WHERE NOT EXISTS (
      SELECT 1
        FROM process_start_rules
       WHERE tenant_id = ?
         AND event_name = ?
         AND template_id = ?
    )
    `,
    [
      ids.tenantId,
      PLATFORM_EVENT_NAMES.CUSTOMER_ONBOARDING_COMPLETED,
      templateId,
      PROCESS_START_RULE_SUBJECT_ID_WORKFLOW_SELF,
      JSON.stringify({
        customerId: { path: 'data.customerId' },
        parentProcessInstanceId: { path: 'data.parentProcessInstanceId' },
        businessArea: { path: 'data.businessArea' },
        serviceType: { path: 'data.serviceType' },
        siteAddress: { path: 'data.siteAddress' },
        siteCity: { path: 'data.siteCity' },
        sitePostalCode: { path: 'data.sitePostalCode' },
        scopeSummary: { path: 'data.scopeSummary' },
      }),
      ids.creatorUserId,
      ids.creatorUserId,
      ids.tenantId,
      PLATFORM_EVENT_NAMES.CUSTOMER_ONBOARDING_COMPLETED,
      templateId,
    ],
  );
}
