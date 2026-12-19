import { MigrationInterface, QueryRunner } from 'typeorm';
import {
  CUSTOMER_ONBOARDING_NOTIFICATION_TEMPLATE_SEED,
  CUSTOMER_ONBOARDING_SYSTEM_NOTIFICATION_RULE_SEED,
  CUSTOMER_ONBOARDING_SYSTEM_NOTIFICATION_TEMPLATE_SEED,
  CUSTOMER_ONBOARDING_STAFF_DUAL_CHANNEL_TEMPLATE_KEYS,
} from '../../notifications/seed/customer-onboarding-notification.seed';
import { PACK_PUBLISH_TENANT_IDENTIFIER } from '../../process_templates/seed/customer-onboarding-pack.constants';

/**
 * DP Runner Shell: dual-channel (email + system) for staff step-ready /
 * intake rules, and refresh email bodies to deep-link `/dp-runner/...`.
 * Publishes to the pack tenant.
 */
export class SeedDeboerDpRunnerShellDualChannelNotifications1720000000086
  implements MigrationInterface
{
  name = 'SeedDeboerDpRunnerShellDualChannelNotifications1720000000086';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const tenantRows: Array<{ tenant_id: number }> = await queryRunner.query(
      `SELECT tenant_id FROM tenants WHERE tenant_indentifier = ? LIMIT 1`,
      [PACK_PUBLISH_TENANT_IDENTIFIER],
    );
    if (!tenantRows[0]?.tenant_id) {
      return;
    }
    const tenantId = Number(tenantRows[0].tenant_id);
    const systemUserId = await this.resolveSystemUserId(queryRunner);
    const systemChannelId = await this.ensureSystemChannel(
      queryRunner,
      systemUserId,
    );

    await this.refreshEmailTemplateBodies(queryRunner);

    const templateIdByKey = new Map<string, number>();
    for (const template of CUSTOMER_ONBOARDING_SYSTEM_NOTIFICATION_TEMPLATE_SEED) {
      await queryRunner.query(
        `
        INSERT INTO \`notification_templates\` (
          \`name\`,
          \`subject\`,
          \`message\`,
          \`required_paths\`,
          \`channel_id\`,
          \`created_by\`
        )
        SELECT ?, ?, ?, CAST(? AS JSON), ?, ?
        WHERE NOT EXISTS (
          SELECT 1 FROM \`notification_templates\` WHERE \`name\` = ?
        )
        `,
        [
          template.name,
          template.subject,
          template.message,
          JSON.stringify(template.requiredPaths),
          systemChannelId,
          systemUserId,
          template.name,
        ],
      );

      const rows: Array<{ template_id: number }> = await queryRunner.query(
        `SELECT template_id FROM notification_templates WHERE name = ? LIMIT 1`,
        [template.name],
      );
      if (rows[0]?.template_id) {
        templateIdByKey.set(template.key, Number(rows[0].template_id));
      }
    }

    for (const rule of CUSTOMER_ONBOARDING_SYSTEM_NOTIFICATION_RULE_SEED) {
      const templateId = templateIdByKey.get(rule.templateKey);
      if (!templateId) {
        throw new Error(
          `SeedDeboerDpRunnerShellDualChannelNotifications1720000000086: missing template ${rule.templateKey}`,
        );
      }

      await queryRunner.query(
        `
        INSERT INTO \`event_notification_rules\` (
          \`tenant_id\`,
          \`event_name\`,
          \`filter_json\`,
          \`channel_id\`,
          \`template_id\`,
          \`recipient_spec\`,
          \`priority\`,
          \`is_active\`,
          \`created_by\`,
          \`updated_by\`
        )
        SELECT ?, ?, CAST(? AS JSON), ?, ?, CAST(? AS JSON), ?, 1, ?, NULL
        WHERE NOT EXISTS (
          SELECT 1
            FROM \`event_notification_rules\` r
           WHERE r.\`tenant_id\` = ?
             AND r.\`event_name\` = ?
             AND r.\`template_id\` = ?
             AND r.\`channel_id\` = ?
        )
        `,
        [
          tenantId,
          rule.eventName,
          rule.filterJson ? JSON.stringify(rule.filterJson) : null,
          systemChannelId,
          templateId,
          JSON.stringify(rule.recipientSpec),
          rule.priority ?? 100,
          systemUserId,
          tenantId,
          rule.eventName,
          templateId,
          systemChannelId,
        ],
      );
    }
  }

  public async down(): Promise<void> {
    // Intentionally no-op: seeded templates/rules may already be referenced.
  }

  private async refreshEmailTemplateBodies(
    queryRunner: QueryRunner,
  ): Promise<void> {
    const staffKeys = new Set<string>(CUSTOMER_ONBOARDING_STAFF_DUAL_CHANNEL_TEMPLATE_KEYS);
    for (const template of CUSTOMER_ONBOARDING_NOTIFICATION_TEMPLATE_SEED) {
      if (!staffKeys.has(template.key)) {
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

  private async ensureSystemChannel(
    queryRunner: QueryRunner,
    systemUserId: number,
  ): Promise<number> {
    await queryRunner.query(
      `
      INSERT INTO \`notification_channels\` (\`name\`, \`description\`, \`created_by\`)
      SELECT 'system', 'In-app (system) notifications', ?
      WHERE NOT EXISTS (
        SELECT 1 FROM \`notification_channels\` WHERE \`name\` = 'system'
      )
      `,
      [systemUserId],
    );

    const rows: Array<{ channel_id: number }> = await queryRunner.query(`
      SELECT channel_id FROM notification_channels WHERE name = 'system' LIMIT 1
    `);

    if (!rows[0]?.channel_id) {
      throw new Error(
        'SeedDeboerDpRunnerShellDualChannelNotifications1720000000086: system channel missing',
      );
    }

    return Number(rows[0].channel_id);
  }

  private async resolveSystemUserId(queryRunner: QueryRunner): Promise<number> {
    const rows: Array<{ user_id: number }> = await queryRunner.query(`
      SELECT user_id FROM users WHERE username = 'system' LIMIT 1
    `);

    if (rows[0]?.user_id) {
      return Number(rows[0].user_id);
    }

    const fallback: Array<{ user_id: number }> = await queryRunner.query(`
      SELECT user_id FROM users ORDER BY user_id ASC LIMIT 1
    `);

    if (!fallback[0]?.user_id) {
      throw new Error(
        'SeedDeboerDpRunnerShellDualChannelNotifications1720000000086: no users row available',
      );
    }

    return Number(fallback[0].user_id);
  }
}
