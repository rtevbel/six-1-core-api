import { QueryRunner } from 'typeorm';
import { PACK_PUBLISH_TENANT_IDENTIFIER } from './customer-onboarding-pack.constants';

const OBJECT_TYPE_RENAMES: Array<[string, string]> = [
  ['deboer_customer_intake', 'customer_intake'],
  ['deboer_project_requirements', 'project_requirements'],
  ['deboer_site_survey', 'site_survey'],
  ['deboer_preparation_materials', 'preparation_materials'],
  ['deboer_execution_work', 'execution_work'],
  ['deboer_handover_checklist', 'handover_checklist'],
];

const VIEW_KEY_RENAMES: Array<[string, string]> = [
  ['deboer_intake_form', 'customer_intake_form'],
  ['deboer_requirements_form', 'project_requirements_form'],
  ['deboer_customer_form', 'customer_form'],
  ['deboer_project_form', 'project_form'],
  ['deboer_site_survey_form', 'site_survey_form'],
  ['deboer_preparation_form', 'preparation_form'],
  ['deboer_execution_form', 'execution_form'],
  ['deboer_handover_form', 'handover_form'],
];

const PANEL_KEY_RENAMES: Array<[string, string]> = [
  ['deboer_intake_contact', 'intake_contact'],
  ['deboer_intake_site', 'intake_site'],
  ['deboer_intake_request', 'intake_request'],
  ['deboer_intake_consent', 'intake_consent'],
  ['deboer_req_scope', 'req_scope'],
  ['deboer_req_site', 'req_site'],
  ['deboer_req_skills', 'req_skills'],
  ['deboer_req_compliance', 'req_compliance'],
  ['deboer_cust_identity', 'cust_identity'],
  ['deboer_cust_profile', 'cust_profile'],
  ['deboer_proj_core', 'proj_core'],
  ['deboer_proj_site', 'proj_site'],
  ['deboer_proj_scope', 'proj_scope'],
  ['deboer_survey', 'survey'],
  ['deboer_prep', 'prep'],
  ['deboer_exec', 'exec'],
  ['deboer_handover', 'handover'],
];

const TEMPLATE_NAME_RENAMES: Array<[string, string]> = [
  ['De Boer — Customer onboarding', 'Customer onboarding'],
  ['De Boer — Project setup & execution', 'Project setup & execution'],
];

const NOTIFICATION_NAME_RENAMES: Array<[string, string]> = [
  [
    'De Boer — Request received (customer thank-you)',
    'Request received (customer thank-you)',
  ],
  ['De Boer — New intake submitted (internal)', 'New intake submitted (internal)'],
  ['De Boer — Onboarding step ready', 'Onboarding step ready'],
  ['De Boer — Onboarding completed', 'Onboarding completed'],
  ['De Boer — Planning step ready', 'Planning step ready'],
  ['De Boer — Execution step ready', 'Execution step ready'],
  ['De Boer — Project completed', 'Project completed'],
  [
    'De Boer — New intake submitted (internal) (in-app)',
    'New intake submitted (internal) (in-app)',
  ],
  ['De Boer — Onboarding step ready (in-app)', 'Onboarding step ready (in-app)'],
  ['De Boer — Planning step ready (in-app)', 'Planning step ready (in-app)'],
  ['De Boer — Execution step ready (in-app)', 'Execution step ready (in-app)'],
];

/**
 * Renames previously seeded client-prefixed pack identifiers to generic ones.
 * Safe to run repeatedly. No-op when the publish tenant is absent.
 */
export async function renameLegacyCustomerOnboardingPackIdentifiers(
  queryRunner: QueryRunner,
): Promise<void> {
  const tenantRows: Array<{ tenant_id: number }> = await queryRunner.query(
    `SELECT tenant_id FROM tenants WHERE tenant_indentifier = ? LIMIT 1`,
    [PACK_PUBLISH_TENANT_IDENTIFIER],
  );
  const tenantId = tenantRows[0]?.tenant_id
    ? Number(tenantRows[0].tenant_id)
    : null;
  if (!tenantId) {
    return;
  }

  await queryRunner.query(
    `
    UPDATE config_template_sets
       SET \`key\` = 'customer_onboarding',
           name = 'Customer onboarding OD',
           description = 'Object Designer pack for customer intake, requirements, customer, and project forms.',
           updated_at = NOW(6)
     WHERE tenant_id = ?
       AND \`key\` = 'deboer_customer_onboarding'
       AND NOT EXISTS (
         SELECT 1 FROM (
           SELECT config_template_set_id
             FROM config_template_sets
            WHERE tenant_id = ? AND \`key\` = 'customer_onboarding'
         ) existing
       )
    `,
    [tenantId, tenantId],
  );

  const setRows: Array<{ config_template_set_id: number }> =
    await queryRunner.query(
      `
      SELECT config_template_set_id
        FROM config_template_sets
       WHERE tenant_id = ?
         AND \`key\` IN ('customer_onboarding', 'deboer_customer_onboarding')
      `,
      [tenantId],
    );
  const setIds = setRows.map((row) => Number(row.config_template_set_id));

  if (setIds.length) {
    const placeholders = setIds.map(() => '?').join(',');
    for (const [from, to] of OBJECT_TYPE_RENAMES) {
      await queryRunner.query(
        `
        UPDATE config_objects
           SET object_type = ?, updated_at = NOW(6)
         WHERE config_template_set_id IN (${placeholders})
           AND object_type = ?
           AND NOT EXISTS (
             SELECT 1 FROM (
               SELECT config_object_id
                 FROM config_objects
                WHERE config_template_set_id IN (${placeholders})
                  AND object_type = ?
             ) existing
           )
        `,
        [to, ...setIds, from, ...setIds, to],
      );
    }

    for (const [from, to] of VIEW_KEY_RENAMES) {
      await queryRunner.query(
        `
        UPDATE config_object_views v
        INNER JOIN config_objects o
          ON o.config_object_id = v.config_object_id
        LEFT JOIN config_object_views existing
          ON existing.config_object_id = v.config_object_id
         AND existing.view_key = ?
           SET v.view_key = ?
         WHERE o.config_template_set_id IN (${placeholders})
           AND v.view_key = ?
           AND existing.config_object_view_id IS NULL
        `,
        [to, to, ...setIds, from],
      );
    }

    for (const [from, to] of PANEL_KEY_RENAMES) {
      await queryRunner.query(
        `
        UPDATE config_object_view_panels p
        INNER JOIN config_object_views v
          ON v.config_object_view_id = p.config_object_view_id
        INNER JOIN config_objects o
          ON o.config_object_id = v.config_object_id
        LEFT JOIN config_object_view_panels existing
          ON existing.config_object_view_id = p.config_object_view_id
         AND existing.panel_key = ?
           SET p.panel_key = ?
         WHERE o.config_template_set_id IN (${placeholders})
           AND p.panel_key = ?
           AND existing.config_object_view_panel_id IS NULL
        `,
        [to, to, ...setIds, from],
      );
    }

    for (const [from, to] of OBJECT_TYPE_RENAMES) {
      await queryRunner.query(
        `
        UPDATE config_object_relationships
           SET from_object_type = ?
         WHERE from_object_type = ?
        `,
        [to, from],
      );
      await queryRunner.query(
        `
        UPDATE config_object_relationships
           SET to_object_type = ?
         WHERE to_object_type = ?
        `,
        [to, from],
      );
    }
  }

  for (const [from, to] of TEMPLATE_NAME_RENAMES) {
    await queryRunner.query(
      `
      UPDATE process_template_descriptions d
      INNER JOIN process_templates pt
        ON pt.process_template_id = d.process_template_id
         SET d.name = ?
       WHERE pt.tenant_id = ?
         AND d.name = ?
         AND NOT EXISTS (
           SELECT 1 FROM (
             SELECT d2.process_template_id
               FROM process_template_descriptions d2
               INNER JOIN process_templates pt2
                 ON pt2.process_template_id = d2.process_template_id
              WHERE pt2.tenant_id = ?
                AND d2.name = ?
           ) existing
         )
      `,
      [to, tenantId, from, tenantId, to],
    );
  }

  for (const [from, to] of NOTIFICATION_NAME_RENAMES) {
    await queryRunner.query(
      `
      UPDATE notification_templates
         SET name = ?
       WHERE name = ?
         AND NOT EXISTS (
           SELECT 1 FROM (
             SELECT template_id FROM notification_templates WHERE name = ?
           ) existing
         )
      `,
      [to, from, to],
    );
  }
}
