import { QueryRunner } from 'typeorm';
import { DEFAULT_COMPLETION_RULE } from '../../automation/process-step-object-binding.constants';
import {
  buildPlannerTaskOdValidationJson,
  mapPlannerTaskOdFieldType,
} from '../planning/planner-task-od-field-map';
import {
  getPlannerTaskFields,
  PLANNER_TASK_LEGACY_FIELD_KEYS,
} from '../planning/planner-task-fields';

export const PLANNER_TASK_TEMPLATE_SET_KEY = 'planner_task';
export const PLANNER_TASK_OBJECT_TYPE = 'planner_task';
export const PLANNER_TASK_LANGUAGE_ID = 1;

export const PLANNER_TASK_CREATE_PROCESS_KEY = 'planner.task.create';
export const PLANNER_TASK_EDIT_PROCESS_KEY = 'planner.task.edit';
export const PLANNER_TASK_CREATE_TEMPLATE_NAME = 'Planner Task — Create';
export const PLANNER_TASK_EDIT_TEMPLATE_NAME = 'Planner Task — Edit';

type PlannerTaskProcessPack = {
  processKey: string;
  processTemplateName: string;
  stepName: string;
  description: string;
};

const TASK_PROCESSES: PlannerTaskProcessPack[] = [
  {
    processKey: PLANNER_TASK_CREATE_PROCESS_KEY,
    processTemplateName: PLANNER_TASK_CREATE_TEMPLATE_NAME,
    stepName: 'Create Schedule task',
    description:
      'New Schedule task via Dynamic Process + standalone planner_task object (Option A scenario-draft).',
  },
  {
    processKey: PLANNER_TASK_EDIT_PROCESS_KEY,
    processTemplateName: PLANNER_TASK_EDIT_TEMPLATE_NAME,
    stepName: 'Edit Schedule task',
    description:
      'Edit Schedule task via Dynamic Process + standalone planner_task object (Option A scenario-draft).',
  },
];

const ADMIN_SPEC = { type: 'tenant_role', roleName: 'Admin' };

/**
 * Idempotent platform pack: template set + standalone `planner_task` object
 * + published Create / Edit Dynamic Processes (UAT §I shell, §J engine).
 */
export async function seedPlannerTaskProcessPack(
  queryRunner: QueryRunner,
): Promise<void> {
  const creatorTenantUserId = await resolveCreatorTenantUserId(queryRunner);
  const templateSetId = await ensureTemplateSet(
    queryRunner,
    creatorTenantUserId,
  );
  const configObjectId = await ensureConfigObject(
    queryRunner,
    templateSetId,
  );
  await ensureFields(queryRunner, configObjectId, creatorTenantUserId);
  await ensureDefaultFormView(
    queryRunner,
    configObjectId,
    creatorTenantUserId,
  );

  for (const pack of TASK_PROCESSES) {
    const templateId = await ensureProcessTemplate(
      queryRunner,
      creatorTenantUserId,
      pack,
    );
    const stepId = await ensureEditStep(
      queryRunner,
      creatorTenantUserId,
      templateId,
      pack,
    );
    await ensureBinding(
      queryRunner,
      creatorTenantUserId,
      stepId,
      configObjectId,
    );
  }
}

async function resolveCreatorTenantUserId(
  queryRunner: QueryRunner,
): Promise<number> {
  const rows: Array<{ tenant_user_id: number }> = await queryRunner.query(`
    SELECT tenant_user_id FROM tenant_users ORDER BY tenant_user_id ASC LIMIT 1
  `);
  if (!rows[0]?.tenant_user_id) {
    throw new Error(
      'seedPlannerTaskProcessPack: no tenant_users row for created_by',
    );
  }
  return Number(rows[0].tenant_user_id);
}

async function ensureTemplateSet(
  queryRunner: QueryRunner,
  creatorTenantUserId: number,
): Promise<number> {
  const existing: Array<{ config_template_set_id: number }> =
    await queryRunner.query(
      `
      SELECT config_template_set_id
        FROM config_template_sets
       WHERE tenant_id IS NULL AND \`key\` = ?
       LIMIT 1
      `,
      [PLANNER_TASK_TEMPLATE_SET_KEY],
    );
  if (existing[0]?.config_template_set_id) {
    await queryRunner.query(
      `
      UPDATE config_template_sets
         SET name = ?,
             description = ?,
             status = 'PUBLISHED',
             updated_by = ?,
             updated_at = NOW(6)
       WHERE config_template_set_id = ?
      `,
      [
        'Planner Task',
        'Object Designer + Dynamic Process pack for Schedule task create/edit (standalone planner_task).',
        creatorTenantUserId,
        Number(existing[0].config_template_set_id),
      ],
    );
    return Number(existing[0].config_template_set_id);
  }

  await queryRunner.query(
    `
    INSERT INTO config_template_sets (
      tenant_id, \`key\`, name, description, status,
      created_by, updated_by, created_at, updated_at
    ) VALUES (
      NULL, ?, 'Planner Task',
      'Object Designer + Dynamic Process pack for Schedule task create/edit (standalone planner_task).',
      'PUBLISHED', ?, ?, NOW(6), NOW(6)
    )
    `,
    [
      PLANNER_TASK_TEMPLATE_SET_KEY,
      creatorTenantUserId,
      creatorTenantUserId,
    ],
  );
  const inserted: Array<{ id: number }> = await queryRunner.query(
    `SELECT LAST_INSERT_ID() AS id`,
  );
  return Number(inserted[0].id);
}

async function ensureConfigObject(
  queryRunner: QueryRunner,
  templateSetId: number,
): Promise<number> {
  const existing: Array<{ config_object_id: number }> = await queryRunner.query(
    `
    SELECT config_object_id
      FROM config_objects
     WHERE config_template_set_id = ?
       AND object_type = ?
     LIMIT 1
    `,
    [templateSetId, PLANNER_TASK_OBJECT_TYPE],
  );
  if (existing[0]?.config_object_id) {
    await queryRunner.query(
      `
      UPDATE config_objects
         SET binding_mode = 'standalone',
             sor_table_name = NULL,
             display_name = ?,
             description = ?,
             status = 'PUBLISHED',
             updated_at = NOW(6)
       WHERE config_object_id = ?
      `,
      [
        'Planner Schedule Task',
        'Standalone form object for New/Edit Schedule task (UAT modal shell; Option A draft persist).',
        Number(existing[0].config_object_id),
      ],
    );
    return Number(existing[0].config_object_id);
  }

  await queryRunner.query(
    `
    INSERT INTO config_objects (
      config_template_set_id, object_type, binding_mode, sor_table_name,
      display_name, description, status, created_at, updated_at
    ) VALUES (?, ?, 'standalone', NULL, ?, ?, 'PUBLISHED', NOW(6), NOW(6))
    `,
    [
      templateSetId,
      PLANNER_TASK_OBJECT_TYPE,
      'Planner Schedule Task',
      'Standalone form object for New/Edit Schedule task (UAT modal shell; Option A draft persist).',
    ],
  );
  const inserted: Array<{ id: number }> = await queryRunner.query(
    `SELECT LAST_INSERT_ID() AS id`,
  );
  return Number(inserted[0].id);
}

async function ensureFields(
  queryRunner: QueryRunner,
  configObjectId: number,
  creatorTenantUserId: number,
): Promise<void> {
  if (PLANNER_TASK_LEGACY_FIELD_KEYS.length) {
    await queryRunner.query(
      `
      DELETE FROM config_object_fields
       WHERE config_object_id = ?
         AND field_key IN (${PLANNER_TASK_LEGACY_FIELD_KEYS.map(() => '?').join(', ')})
      `,
      [configObjectId, ...PLANNER_TASK_LEGACY_FIELD_KEYS],
    );
  }

  const fields = getPlannerTaskFields();
  let order = 10;
  for (const f of fields) {
    const mapped = mapPlannerTaskOdFieldType(f);
    const validation = buildPlannerTaskOdValidationJson(f);
    const description = `Schedule task field (${f.path})`;

    const existing: Array<{ config_object_field_id: number }> =
      await queryRunner.query(
        `
        SELECT config_object_field_id
          FROM config_object_fields
         WHERE config_object_id = ?
           AND field_key = ?
         LIMIT 1
        `,
        [configObjectId, f.fieldKey],
      );

    if (existing[0]?.config_object_field_id) {
      await queryRunner.query(
        `
        UPDATE config_object_fields
           SET label = ?,
               description = ?,
               field_type = ?,
               validation_json = CAST(? AS JSON),
               is_required = ?,
               is_system = 1,
               order_index = ?,
               section_key = 'schedule_task',
               updated_by = ?,
               updated_at = NOW(6)
         WHERE config_object_field_id = ?
        `,
        [
          f.label,
          description,
          mapped.fieldType,
          JSON.stringify(validation),
          f.required ? 1 : 0,
          order,
          creatorTenantUserId,
          Number(existing[0].config_object_field_id),
        ],
      );
    } else {
      await queryRunner.query(
        `
        INSERT INTO config_object_fields (
          config_object_id, field_key, label, description, field_type,
          validation_json, default_value, is_required, is_system, order_index,
          section_key, created_by, updated_by, created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?, CAST(? AS JSON), NULL, ?, 1, ?,
          'schedule_task', ?, ?, NOW(6), NOW(6)
        )
        `,
        [
          configObjectId,
          f.fieldKey,
          f.label,
          description,
          mapped.fieldType,
          JSON.stringify(validation),
          f.required ? 1 : 0,
          order,
          creatorTenantUserId,
          creatorTenantUserId,
        ],
      );
    }
    order += 10;
  }
}

async function ensureDefaultFormView(
  queryRunner: QueryRunner,
  configObjectId: number,
  creatorTenantUserId: number,
): Promise<void> {
  const viewKey = 'form_default';
  const panelKey = 'schedule_task_main';
  const fieldKeys = getPlannerTaskFields().map((f) => f.fieldKey);
  const layoutConfig = {
    schemaVersion: 1,
    displayMode: 'form-section',
    dataBinding: 'main',
    layout: {
      sections: [
        {
          title: 'Schedule task',
          fields: fieldKeys,
        },
      ],
    },
  };
  const configJson = {
    schemaVersion: 1,
    panels: [panelKey],
  };

  const existing: Array<{ config_object_view_id: number }> =
    await queryRunner.query(
      `
      SELECT config_object_view_id
        FROM config_object_views
       WHERE config_object_id = ?
         AND view_key = ?
       LIMIT 1
      `,
      [configObjectId, viewKey],
    );

  let viewId: number;
  if (existing[0]?.config_object_view_id) {
    viewId = Number(existing[0].config_object_view_id);
    await queryRunner.query(
      `
      UPDATE config_object_views
         SET name = ?,
             description = ?,
             view_type = 'form',
             is_default = 1,
             is_active = 1,
             config_json = CAST(? AS JSON),
             updated_by = ?,
             updated_at = NOW(6)
       WHERE config_object_view_id = ?
      `,
      [
        'Schedule task form',
        `Default form for ${PLANNER_TASK_OBJECT_TYPE}.`,
        JSON.stringify(configJson),
        creatorTenantUserId,
        viewId,
      ],
    );
  } else {
    await queryRunner.query(
      `
      INSERT INTO config_object_views (
        config_object_id, view_key, view_type, name, description,
        role_key, is_default, tenant_id, is_active, config_json,
        created_by, updated_by, created_at, updated_at
      ) VALUES (
        ?, ?, 'form', ?, ?, NULL, 1, NULL, 1, CAST(? AS JSON),
        ?, ?, NOW(6), NOW(6)
      )
      `,
      [
        configObjectId,
        viewKey,
        'Schedule task form',
        `Default form for ${PLANNER_TASK_OBJECT_TYPE}.`,
        JSON.stringify(configJson),
        creatorTenantUserId,
        creatorTenantUserId,
      ],
    );
    const inserted: Array<{ id: number }> = await queryRunner.query(
      `SELECT LAST_INSERT_ID() AS id`,
    );
    viewId = Number(inserted[0].id);
  }

  const panelExisting: Array<{ config_object_view_panel_id: number }> =
    await queryRunner.query(
      `
      SELECT config_object_view_panel_id
        FROM config_object_view_panels
       WHERE config_object_view_id = ?
         AND panel_key = ?
       LIMIT 1
      `,
      [viewId, panelKey],
    );

  if (panelExisting[0]?.config_object_view_panel_id) {
    await queryRunner.query(
      `
      UPDATE config_object_view_panels
         SET title = ?,
             panel_type = 'form-section',
             layout_config = CAST(? AS JSON),
             order_index = 0
       WHERE config_object_view_panel_id = ?
      `,
      [
        'Details',
        JSON.stringify(layoutConfig),
        Number(panelExisting[0].config_object_view_panel_id),
      ],
    );
    return;
  }

  await queryRunner.query(
    `
    INSERT INTO config_object_view_panels (
      config_object_view_id, panel_key, title, panel_type,
      layout_config, order_index
    ) VALUES (?, ?, 'Details', 'form-section', CAST(? AS JSON), 0)
    `,
    [viewId, panelKey, JSON.stringify(layoutConfig)],
  );
}

async function findTemplateIdByName(
  queryRunner: QueryRunner,
  name: string,
): Promise<number | null> {
  const rows: Array<{ process_template_id: number }> = await queryRunner.query(
    `
    SELECT process_template_id
      FROM process_template_descriptions
     WHERE language_id = ?
       AND name = ?
     LIMIT 1
    `,
    [PLANNER_TASK_LANGUAGE_ID, name],
  );
  return rows[0]?.process_template_id
    ? Number(rows[0].process_template_id)
    : null;
}

async function ensureProcessTemplate(
  queryRunner: QueryRunner,
  creatorTenantUserId: number,
  pack: PlannerTaskProcessPack,
): Promise<number> {
  const existing = await findTemplateIdByName(
    queryRunner,
    pack.processTemplateName,
  );
  if (existing) {
    return existing;
  }

  await queryRunner.query(
    `
    INSERT INTO process_templates (
      tenant_id, created_by, updated_by, status, created_at, updated_at
    ) VALUES (0, ?, ?, 'PUBLISHED', NOW(6), NOW(6))
    `,
    [creatorTenantUserId, creatorTenantUserId],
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
    [
      templateId,
      PLANNER_TASK_LANGUAGE_ID,
      pack.processTemplateName,
      `${pack.description} processKey=${pack.processKey}`,
    ],
  );

  return templateId;
}

async function ensureEditStep(
  queryRunner: QueryRunner,
  creatorTenantUserId: number,
  templateId: number,
  pack: PlannerTaskProcessPack,
): Promise<number> {
  const existing: Array<{ process_template_step_id: number }> =
    await queryRunner.query(
      `
      SELECT pts.process_template_step_id
        FROM process_template_steps pts
        JOIN process_template_step_descriptions d
          ON d.process_template_step_id = pts.process_template_step_id
       WHERE pts.process_template_id = ?
         AND pts.step_order = 1
         AND d.language_id = ?
         AND d.name = ?
       LIMIT 1
      `,
      [templateId, PLANNER_TASK_LANGUAGE_ID, pack.stepName],
    );
  if (existing[0]?.process_template_step_id) {
    return Number(existing[0].process_template_step_id);
  }

  await queryRunner.query(
    `
    INSERT INTO process_template_steps (
      process_template_id, task_type, step_order, is_optional, assignee_spec,
      created_by, updated_by, created_at, updated_at
    ) VALUES (?, 'manual', 1, 0, CAST(? AS JSON), ?, ?, NOW(6), NOW(6))
    `,
    [
      templateId,
      JSON.stringify(ADMIN_SPEC),
      creatorTenantUserId,
      creatorTenantUserId,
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
    [
      stepId,
      PLANNER_TASK_LANGUAGE_ID,
      pack.stepName,
      pack.description,
    ],
  );

  return stepId;
}

async function ensureBinding(
  queryRunner: QueryRunner,
  creatorTenantUserId: number,
  stepId: number,
  configObjectId: number,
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
    SELECT ?, ?, 'create_on_enter', 1, CAST(? AS JSON), 0, ?, ?, NOW(6), NOW(6)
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
      JSON.stringify(DEFAULT_COMPLETION_RULE),
      creatorTenantUserId,
      creatorTenantUserId,
      stepId,
      configObjectId,
    ],
  );
}
