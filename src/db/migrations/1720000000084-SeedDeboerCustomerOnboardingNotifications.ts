import { MigrationInterface, QueryRunner } from 'typeorm';
import {
  CUSTOMER_ONBOARDING_NOTIFICATION_RULE_SEED,
  CUSTOMER_ONBOARDING_NOTIFICATION_TEMPLATE_SEED,
  CUSTOMER_ONBOARDING_STEP1_INTERNAL_ALERT_RULE,
} from '../../notifications/seed/customer-onboarding-notification.seed';
import { PACK_PUBLISH_TENANT_IDENTIFIER } from '../../process_templates/seed/customer-onboarding-pack.constants';

/**
 * Seeds generic customer-onboarding notification templates and tenant-scoped rules.
 * Skips quietly if the pack publish tenant is not present yet.
 */
export class SeedDeboerCustomerOnboardingNotifications1720000000084
  implements MigrationInterface
{
  name = 'SeedDeboerCustomerOnboardingNotifications1720000000084';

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
    const emailChannelId = await this.ensureEmailChannel(
      queryRunner,
      systemUserId,
    );

    const templateIdByKey = new Map<string, number>();
    const allTemplates = CUSTOMER_ONBOARDING_NOTIFICATION_TEMPLATE_SEED;

    for (const template of allTemplates) {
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
          emailChannelId,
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

    const rules = [
      ...CUSTOMER_ONBOARDING_NOTIFICATION_RULE_SEED,
      CUSTOMER_ONBOARDING_STEP1_INTERNAL_ALERT_RULE,
    ];

    for (const rule of rules) {
      const templateId = templateIdByKey.get(rule.templateKey);
      if (!templateId) {
        throw new Error(
          `SeedDeboerCustomerOnboardingNotifications1720000000084: missing template ${rule.templateKey}`,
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
        )
        `,
        [
          tenantId,
          rule.eventName,
          rule.filterJson ? JSON.stringify(rule.filterJson) : null,
          emailChannelId,
          templateId,
          JSON.stringify(rule.recipientSpec),
          rule.priority ?? 100,
          systemUserId,
          tenantId,
          rule.eventName,
          templateId,
        ],
      );

      await queryRunner.query(
        `
        INSERT INTO \`events\` (
          \`name\`,
          \`description\`,
          \`category\`,
          \`schema_version\`,
          \`is_system\`,
          \`created_by\`
        )
        SELECT ?, ?, 'domain', '1.0', 1, ?
        WHERE NOT EXISTS (SELECT 1 FROM \`events\` WHERE \`name\` = ?)
        `,
        [
          rule.eventName,
          `Platform event ${rule.eventName}`,
          systemUserId,
          rule.eventName,
        ],
      );
    }
  }

  public async down(): Promise<void> {
    // Intentionally no-op: seeded templates/rules may already be referenced.
  }

  private async ensureEmailChannel(
    queryRunner: QueryRunner,
    systemUserId: number,
  ): Promise<number> {
    await queryRunner.query(
      `
      INSERT INTO \`notification_channels\` (\`name\`, \`description\`, \`created_by\`)
      SELECT 'email', 'Email notifications', ?
      WHERE NOT EXISTS (
        SELECT 1 FROM \`notification_channels\` WHERE \`name\` = 'email'
      )
      `,
      [systemUserId],
    );

    const rows: Array<{ channel_id: number }> = await queryRunner.query(`
      SELECT channel_id FROM notification_channels WHERE name = 'email' LIMIT 1
    `);

    if (!rows[0]?.channel_id) {
      throw new Error(
        'SeedDeboerCustomerOnboardingNotifications1720000000084: email channel missing',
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
        'SeedDeboerCustomerOnboardingNotifications1720000000084: no users row available',
      );
    }

    return Number(fallback[0].user_id);
  }
}
