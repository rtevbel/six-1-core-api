import { QueryRunner } from 'typeorm';
import { DEFAULT_COMPLETION_RULE } from '../../automation/process-step-object-binding.constants';

export const PLANNER_COLLAB_TEMPLATE_SET_KEY = 'planner_collab';
export const PLANNER_COLLAB_LANGUAGE_ID = 1;

export const PLANNER_PARTNER_COLLABORATE_PROCESS_KEY =
  'planner.partner.collaborate';
export const PLANNER_ASSET_SHARE_PROCESS_KEY = 'planner.asset.share';

type CollabPack = {
  objectType: string;
  processKey: string;
  processTemplateName: string;
  displayName: string;
  description: string;
  fields: Array<{
    fieldKey: string;
    label: string;
    fieldType: string;
    required: boolean;
    validation: Record<string, unknown>;
  }>;
};

const PARTNER_COLLAB: CollabPack = {
  objectType: 'planner_partner_collaborate',
  processKey: PLANNER_PARTNER_COLLABORATE_PROCESS_KEY,
  processTemplateName: 'Planner Partner — Collaborate',
  displayName: 'Partner collaboration invite',
  description:
    'Invite a SIX-1 partner company to a project (share-all or pick tasks; optional people). Writes shared_* grants.',
  fields: [
    {
      fieldKey: 'partnerTenantId',
      label: 'Partner tenant id',
      fieldType: 'number',
      required: true,
      validation: { type: 'number' },
    },
    {
      fieldKey: 'projectId',
      label: 'Project id',
      fieldType: 'number',
      required: true,
      validation: { type: 'number' },
    },
    {
      fieldKey: 'shareMode',
      label: 'Share mode',
      fieldType: 'select',
      required: true,
      validation: {
        type: 'string',
        enum: ['share_all_project', 'pick_tasks', 'pick'],
      },
    },
    {
      fieldKey: 'taskIds',
      label: 'Task ids (pick_tasks mode)',
      fieldType: 'json',
      required: false,
      validation: { type: 'array' },
    },
    {
      fieldKey: 'resourceIds',
      label: 'People resource ids (optional)',
      fieldType: 'json',
      required: false,
      validation: { type: 'array' },
    },
    {
      fieldKey: 'projectPermission',
      label: 'Project permission',
      fieldType: 'select',
      required: true,
      validation: { type: 'string', enum: ['view', 'edit', 'manage'] },
    },
    {
      fieldKey: 'resourcePermission',
      label: 'People permission',
      fieldType: 'select',
      required: false,
      validation: { type: 'string', enum: ['view', 'use', 'manage'] },
    },
    {
      fieldKey: 'validUntil',
      label: 'Valid until',
      fieldType: 'date',
      required: false,
      validation: { type: 'string', format: 'date-time' },
    },
  ],
};

const ASSET_SHARE: CollabPack = {
  objectType: 'planner_asset_share',
  processKey: PLANNER_ASSET_SHARE_PROCESS_KEY,
  processTemplateName: 'Planner Asset — Share',
  displayName: 'Asset resource sharing',
  description:
    'Share non-human resources (equipment) with another tenant. Humans use Partner collaborate.',
  fields: [
    {
      fieldKey: 'partnerTenantId',
      label: 'Partner tenant id',
      fieldType: 'number',
      required: true,
      validation: { type: 'number' },
    },
    {
      fieldKey: 'resourceIds',
      label: 'Equipment resource ids',
      fieldType: 'json',
      required: true,
      validation: { type: 'array' },
    },
    {
      fieldKey: 'permissionLevel',
      label: 'Permission',
      fieldType: 'select',
      required: true,
      validation: { type: 'string', enum: ['view', 'use', 'manage'] },
    },
    {
      fieldKey: 'validUntil',
      label: 'Valid until',
      fieldType: 'date',
      required: false,
      validation: { type: 'string', format: 'date-time' },
    },
  ],
};

const ADMIN_SPEC = { type: 'tenant_role', roleName: 'Admin' };

/**
 * Idempotent: Partner collaborate + Asset share Dynamic Process packs.
 */
export async function seedPlannerPartnerAssetProcessPack(
  queryRunner: QueryRunner,
): Promise<void> {
  const creatorTenantUserId = await resolveCreatorTenantUserId(queryRunner);
  const templateSetId = await ensureTemplateSet(
    queryRunner,
    creatorTenantUserId,
  );

  for (const pack of [PARTNER_COLLAB, ASSET_SHARE]) {
    const configObjectId = await ensureConfigObject(
      queryRunner,
      templateSetId,
      pack,
    );
    await ensureFields(queryRunner, configObjectId, pack, creatorTenantUserId);
    await ensureDefaultFormView(
      queryRunner,
      configObjectId,
      pack,
      creatorTenantUserId,
    );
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
      'seedPlannerPartnerAssetProcessPack: no tenant_users row for created_by',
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
      [PLANNER_COLLAB_TEMPLATE_SET_KEY],
    );
  if (existing[0]?.config_template_set_id) {
    return Number(existing[0].config_template_set_id);
  }
  await queryRunner.query(
    `
    INSERT INTO config_template_sets (
      tenant_id, \`key\`, name, description, status,
      created_by, updated_by, created_at, updated_at
    ) VALUES (
      NULL, ?, 'Planner Collaboration',
      'Partner collaborate + asset share Dynamic Processes for Planning Screen.',
      'PUBLISHED', ?, ?, NOW(6), NOW(6)
    )
    `,
    [PLANNER_COLLAB_TEMPLATE_SET_KEY, creatorTenantUserId, creatorTenantUserId],
  );
  const inserted: Array<{ id: number }> = await queryRunner.query(
    `SELECT LAST_INSERT_ID() AS id`,
  );
  return Number(inserted[0].id);
}

async function ensureConfigObject(
  queryRunner: QueryRunner,
  templateSetId: number,
  pack: CollabPack,
): Promise<number> {
  const existing: Array<{ config_object_id: number }> = await queryRunner.query(
    `
    SELECT config_object_id FROM config_objects
     WHERE config_template_set_id = ? AND object_type = ?
     LIMIT 1
    `,
    [templateSetId, pack.objectType],
  );
  if (existing[0]?.config_object_id) {
    return Number(existing[0].config_object_id);
  }
  await queryRunner.query(
    `
    INSERT INTO config_objects (
      config_template_set_id, object_type, binding_mode, sor_table_name,
      display_name, description, status, created_at, updated_at
    ) VALUES (?, ?, 'standalone', NULL, ?, ?, 'PUBLISHED', NOW(6), NOW(6))
    `,
    [templateSetId, pack.objectType, pack.displayName, pack.description],
  );
  const inserted: Array<{ id: number }> = await queryRunner.query(
    `SELECT LAST_INSERT_ID() AS id`,
  );
  return Number(inserted[0].id);
}

async function ensureFields(
  queryRunner: QueryRunner,
  configObjectId: number,
  pack: CollabPack,
  creatorTenantUserId: number,
): Promise<void> {
  let order = 10;
  for (const f of pack.fields) {
    await queryRunner.query(
      `
      INSERT INTO config_object_fields (
        config_object_id, field_key, label, description, field_type,
        validation_json, default_value, is_required, is_system, order_index,
        section_key, created_by, updated_by, created_at, updated_at
      )
      SELECT ?, ?, ?, ?, ?, CAST(? AS JSON), NULL, ?, 1, ?, 'collab', ?, ?, NOW(6), NOW(6)
      WHERE NOT EXISTS (
        SELECT 1 FROM config_object_fields
         WHERE config_object_id = ? AND field_key = ?
      )
      `,
      [
        configObjectId,
        f.fieldKey,
        f.label,
        f.label,
        f.fieldType,
        JSON.stringify(f.validation),
        f.required ? 1 : 0,
        order,
        creatorTenantUserId,
        creatorTenantUserId,
        configObjectId,
        f.fieldKey,
      ],
    );
    order += 10;
  }
}

async function ensureDefaultFormView(
  queryRunner: QueryRunner,
  configObjectId: number,
  pack: CollabPack,
  creatorTenantUserId: number,
): Promise<void> {
  const viewKey = 'form_default';
  const panelKey = 'collab_main';
  const fieldKeys = pack.fields.map((f) => f.fieldKey);
  const layoutConfig = {
    schemaVersion: 1,
    displayMode: 'form-section',
    dataBinding: 'main',
    layout: { sections: [{ title: pack.displayName, fields: fieldKeys }] },
  };
  const configJson = { schemaVersion: 1, panels: [panelKey] };

  const existing: Array<{ config_object_view_id: number }> =
    await queryRunner.query(
      `
      SELECT config_object_view_id FROM config_object_views
       WHERE config_object_id = ? AND view_key = ? LIMIT 1
      `,
      [configObjectId, viewKey],
    );

  let viewId: number;
  if (existing[0]?.config_object_view_id) {
    viewId = Number(existing[0].config_object_view_id);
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
        `${pack.displayName} form`,
        pack.description,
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
      SELECT config_object_view_panel_id FROM config_object_view_panels
       WHERE config_object_view_id = ? AND panel_key = ? LIMIT 1
      `,
      [viewId, panelKey],
    );
  if (panelExisting[0]?.config_object_view_panel_id) return;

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
    SELECT process_template_id FROM process_template_descriptions
     WHERE language_id = ? AND name = ? LIMIT 1
    `,
    [PLANNER_COLLAB_LANGUAGE_ID, name],
  );
  return rows[0]?.process_template_id
    ? Number(rows[0].process_template_id)
    : null;
}

async function ensureProcessTemplate(
  queryRunner: QueryRunner,
  creatorTenantUserId: number,
  pack: CollabPack,
): Promise<number> {
  const existing = await findTemplateIdByName(
    queryRunner,
    pack.processTemplateName,
  );
  if (existing) return existing;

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
      PLANNER_COLLAB_LANGUAGE_ID,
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
  pack: CollabPack,
): Promise<number> {
  const stepName = `Edit ${pack.displayName}`;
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
      [templateId, PLANNER_COLLAB_LANGUAGE_ID, stepName],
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
    [stepId, PLANNER_COLLAB_LANGUAGE_ID, stepName, pack.description],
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
