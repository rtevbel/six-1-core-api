import { MigrationInterface, QueryRunner } from 'typeorm';
import { renameLegacyCustomerOnboardingPackIdentifiers } from '../../process_templates/seed/customer-onboarding-pack-rename';
import { seedCustomerOnboardingProcesses } from '../../process_templates/seed/customer-onboarding-processes.seed';
import {
  CUSTOMER_ONBOARDING_NOTIFICATION_TEMPLATE_SEED,
  CUSTOMER_ONBOARDING_SYSTEM_NOTIFICATION_TEMPLATE_SEED,
} from '../../notifications/seed/customer-onboarding-notification.seed';
import { PACK_PUBLISH_TENANT_IDENTIFIER } from '../../process_templates/seed/customer-onboarding-pack.constants';

/**
 * Renames previously seeded client-prefixed pack identifiers to generic ones,
 * then refreshes pack content. Publish tenant remains the only client lookup.
 */
export class RenameCustomerOnboardingPackIdentifiers1720000000088
  implements MigrationInterface
{
  name = 'RenameCustomerOnboardingPackIdentifiers1720000000088';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const tenantRows: Array<{ tenant_id: number }> = await queryRunner.query(
      `SELECT tenant_id FROM tenants WHERE tenant_indentifier = ? LIMIT 1`,
      [PACK_PUBLISH_TENANT_IDENTIFIER],
    );
    if (!tenantRows[0]?.tenant_id) {
      return;
    }

    await renameLegacyCustomerOnboardingPackIdentifiers(queryRunner);
    await seedCustomerOnboardingProcesses(queryRunner);
    await this.refreshNotificationTemplates(queryRunner);
  }

  public async down(): Promise<void> {
    // Intentionally no-op: renamed pack rows may already be in use.
  }

  private async refreshNotificationTemplates(
    queryRunner: QueryRunner,
  ): Promise<void> {
    const templates = [
      ...CUSTOMER_ONBOARDING_NOTIFICATION_TEMPLATE_SEED,
      ...CUSTOMER_ONBOARDING_SYSTEM_NOTIFICATION_TEMPLATE_SEED,
    ];
    for (const template of templates) {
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
}
