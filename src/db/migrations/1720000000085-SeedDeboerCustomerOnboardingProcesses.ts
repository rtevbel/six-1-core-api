import { MigrationInterface, QueryRunner } from 'typeorm';
import { seedDeboerCustomerOnboardingProcesses } from '../../process_templates/seed/deboer-customer-onboarding-processes.seed';

/**
 * Seeds De Boer OD pack + DP-A / DP-B + start rule for tenant deboer-bouw.
 * Skips quietly if tenant is not present (apply Emmeloord demo seed first).
 */
export class SeedDeboerCustomerOnboardingProcesses1720000000085
  implements MigrationInterface
{
  name = 'SeedDeboerCustomerOnboardingProcesses1720000000085';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const tenantRows: Array<{ tenant_id: number }> = await queryRunner.query(
      `SELECT tenant_id FROM tenants WHERE tenant_indentifier = 'deboer-bouw' LIMIT 1`,
    );
    if (!tenantRows[0]?.tenant_id) {
      return;
    }
    await seedDeboerCustomerOnboardingProcesses(queryRunner);
  }

  public async down(): Promise<void> {
    // Intentionally no-op: templates / OD may already be in use.
  }
}
