import { MigrationInterface, QueryRunner } from 'typeorm';
import { seedCustomerOnboardingProcesses } from '../../process_templates/seed/customer-onboarding-processes.seed';
import {
  CUSTOMER_ONBOARDING_NOTIFICATION_TEMPLATE_SEED,
  CUSTOMER_ONBOARDING_SYSTEM_NOTIFICATION_TEMPLATE_SEED,
  CUSTOMER_ONBOARDING_STAFF_DUAL_CHANNEL_TEMPLATE_KEYS,
} from '../../notifications/seed/customer-onboarding-notification.seed';
import { PROJECT_SETUP_EXECUTION_DP_B_NAME } from '../../process_templates/seed/customer-onboarding-processes.seed';
import { renameLegacyCustomerOnboardingPackIdentifiers } from '../../process_templates/seed/customer-onboarding-pack-rename';
import { PACK_PUBLISH_TENANT_IDENTIFIER } from '../../process_templates/seed/customer-onboarding-pack.constants';

/**
 * Project-setup DP-B execution rules: planner/task work surfaces, OD deliverable
 * bindings, assignee/due seed fields, and notification deep links via urls.action.
 */
export class SeedDeboerDpExecutionRules1720000000087
  implements MigrationInterface
{
  name = 'SeedDeboerDpExecutionRules1720000000087';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const tenantRows: Array<{ tenant_id: number }> = await queryRunner.query(
      `SELECT tenant_id FROM tenants WHERE tenant_indentifier = ? LIMIT 1`,
      [PACK_PUBLISH_TENANT_IDENTIFIER],
    );
    if (!tenantRows[0]?.tenant_id) {
      return;
    }
    const tenantId = Number(tenantRows[0].tenant_id);

    await renameLegacyCustomerOnboardingPackIdentifiers(queryRunner);
    await seedCustomerOnboardingProcesses(queryRunner);
    await this.refreshStaffTemplateBodies(queryRunner);
    await this.patchInFlightDpBInstances(queryRunner, tenantId);
  }

  public async down(): Promise<void> {
    // Intentionally no-op: pack templates / OD may already be in use.
  }

  private async refreshStaffTemplateBodies(
    queryRunner: QueryRunner,
  ): Promise<void> {
    const staffKeys = new Set<string>(CUSTOMER_ONBOARDING_STAFF_DUAL_CHANNEL_TEMPLATE_KEYS);
    const templates = [
      ...CUSTOMER_ONBOARDING_NOTIFICATION_TEMPLATE_SEED,
      ...CUSTOMER_ONBOARDING_SYSTEM_NOTIFICATION_TEMPLATE_SEED,
    ];

    for (const template of templates) {
      const baseKey = template.key.replace(/_system$/, '');
      if (!staffKeys.has(baseKey) && !staffKeys.has(template.key)) {
        continue;
      }
      await queryRunner.query(
        `
        UPDATE \`notification_templates\`
           SET \`subject\` = ?,
               \`message\` = ?,
               \`required_paths\` = CAST(? AS JSON)
         WHERE \`name\` = ?
        `,
        [
          template.subject,
          template.message,
          JSON.stringify(template.requiredPaths),
          template.name,
        ],
      );
    }
  }

  private async patchInFlightDpBInstances(
    queryRunner: QueryRunner,
    tenantId: number,
  ): Promise<void> {
    await queryRunner.query(
      `
      UPDATE process_instance_steps pis
      INNER JOIN process_instances pi
        ON pi.process_instance_id = pis.process_instance_id
      INNER JOIN process_templates pt
        ON pt.process_template_id = pi.process_template_id
      INNER JOIN process_template_descriptions d
        ON d.process_template_id = pt.process_template_id
       AND d.language_id = 1
      INNER JOIN process_template_steps pts
        ON pts.process_template_step_id = pis.process_template_step_id
         SET pis.step_extensions_json = pts.step_extensions_json,
             pis.assignee_spec = pts.assignee_spec,
             pis.updated_at = NOW()
       WHERE pi.tenant_id = ?
         AND d.name = ?
         AND pis.status NOT IN ('completed', 'canceled', 'skipped')
      `,
      [tenantId, PROJECT_SETUP_EXECUTION_DP_B_NAME],
    );

    await queryRunner.query(
      `
      INSERT INTO process_instance_step_object_instances (
        step_instance_id,
        binding_id,
        config_object_id,
        config_custom_object_instance_id,
        status
      )
      SELECT pis.step_instance_id,
             b.binding_id,
             b.config_object_id,
             NULL,
             'pending'
        FROM process_instance_steps pis
        INNER JOIN process_instances pi
          ON pi.process_instance_id = pis.process_instance_id
        INNER JOIN process_templates pt
          ON pt.process_template_id = pi.process_template_id
        INNER JOIN process_template_descriptions d
          ON d.process_template_id = pt.process_template_id
         AND d.language_id = 1
        INNER JOIN process_template_step_object_bindings b
          ON b.process_template_step_id = pis.process_template_step_id
       WHERE pi.tenant_id = ?
         AND d.name = ?
         AND NOT EXISTS (
           SELECT 1
             FROM process_instance_step_object_instances oi
            WHERE oi.step_instance_id = pis.step_instance_id
              AND oi.binding_id = b.binding_id
         )
      `,
      [tenantId, PROJECT_SETUP_EXECUTION_DP_B_NAME],
    );
  }
}
