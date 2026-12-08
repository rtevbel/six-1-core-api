import { MigrationInterface, QueryRunner } from 'typeorm';
import { seedPlannerPartnerAssetProcessPack } from '../../scheduler/seed/planner-partner-asset-process-pack.seed';

/**
 * Partner/Asset DP seeds + guest portal invite columns on planner_guests.
 */
export class PlannerCollabGuestPortal1720000000079
  implements MigrationInterface
{
  name = 'PlannerCollabGuestPortal1720000000079';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const cols: Array<{ COLUMN_NAME: string }> = await queryRunner.query(`
      SELECT COLUMN_NAME FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'planner_guests'
         AND COLUMN_NAME = 'invite_token'
    `);
    if (!cols.length) {
      await queryRunner.query(`
        ALTER TABLE \`planner_guests\`
          ADD COLUMN \`invite_token\` VARCHAR(64) NULL,
          ADD COLUMN \`invite_expires_at\` DATETIME(6) NULL,
          ADD UNIQUE INDEX \`planner_guests_invite_token\` (\`invite_token\`)
      `);
    }

    await seedPlannerPartnerAssetProcessPack(queryRunner);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const cols: Array<{ COLUMN_NAME: string }> = await queryRunner.query(`
      SELECT COLUMN_NAME FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'planner_guests'
         AND COLUMN_NAME = 'invite_token'
    `);
    if (cols.length) {
      await queryRunner.query(`
        ALTER TABLE \`planner_guests\`
          DROP INDEX \`planner_guests_invite_token\`,
          DROP COLUMN \`invite_token\`,
          DROP COLUMN \`invite_expires_at\`
      `);
    }
  }
}
