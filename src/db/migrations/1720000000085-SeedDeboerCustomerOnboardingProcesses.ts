import { MigrationInterface, QueryRunner } from 'typeorm';
import { seedCustomerOnboardingProcesses } from '../../process_templates/seed/customer-onboarding-processes.seed';
import { PACK_PUBLISH_TENANT_IDENTIFIER } from '../../process_templates/seed/customer-onboarding-pack.constants';

/**
 * Seeds the generic customer-onboarding OD pack, DP-A / DP-B, and start rule.
 * Publishes to the pack tenant. Skips quietly if that tenant is not present.
 */
export class SeedDeboerCustomerOnboardingProcesses1720000000085
  implements MigrationInterface
{
  name = 'SeedDeboerCustomerOnboardingProcesses1720000000085';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const tenantRows: Array<{ tenant_id: number }> = await queryRunner.query(
      `SELECT tenant_id FROM tenants WHERE tenant_indentifier = ? LIMIT 1`,
      [PACK_PUBLISH_TENANT_IDENTIFIER],
    );
    if (!tenantRows[0]?.tenant_id) {
      return;
    }
    await seedCustomerOnboardingProcesses(queryRunner);
  }

  public async down(): Promise<void> {
    // Intentionally no-op: templates / OD may already be in use.
  }
}
