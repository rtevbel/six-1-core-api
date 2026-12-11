import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 2 human collab Slice C (Modes B + C):
 * - planner_lock_takeover_requests (Override with approval)
 * - schedule_scenarios conflict metadata columns (Conflict scenario fork)
 *
 * Permission scheduler.collab.takeover_resolve was already seeded in 0081.
 */
export class PlannerCollabSliceC1720000000082 implements MigrationInterface {
  name = 'PlannerCollabSliceC1720000000082';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`planner_lock_takeover_requests\` (
        \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`tenant_id\` BIGINT UNSIGNED NOT NULL COMMENT 'Host tenant',
        \`schedule_scenario_id\` BIGINT UNSIGNED NOT NULL,
        \`planned_task_id\` BIGINT UNSIGNED NOT NULL,
        \`requester_user_id\` INT UNSIGNED NOT NULL,
        \`requester_home_tenant_id\` BIGINT UNSIGNED NOT NULL,
        \`holder_user_id\` INT UNSIGNED NOT NULL,
        \`status\` ENUM('pending','approved','denied','expired','cancelled')
          NOT NULL DEFAULT 'pending',
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`resolved_at\` DATETIME(6) NULL,
        \`resolved_by\` INT UNSIGNED NULL,
        PRIMARY KEY (\`id\`),
        KEY \`idx_planner_takeover_tenant_scenario\`
          (\`tenant_id\`, \`schedule_scenario_id\`),
        KEY \`idx_planner_takeover_scenario_task_status\`
          (\`schedule_scenario_id\`, \`planned_task_id\`, \`status\`),
        KEY \`idx_planner_takeover_holder_status\`
          (\`holder_user_id\`, \`status\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    const conflictCols: Array<{ name: string; ddl: string }> = [
      {
        name: 'conflict_of_scenario_id',
        ddl: `ADD COLUMN \`conflict_of_scenario_id\` BIGINT UNSIGNED NULL
          COMMENT 'Parent scenario when this draft is a conflict fork'`,
      },
      {
        name: 'conflict_of_planned_task_id',
        ddl: `ADD COLUMN \`conflict_of_planned_task_id\` BIGINT UNSIGNED NULL
          COMMENT 'Disputed planned task id for conflict fork'`,
      },
      {
        name: 'conflict_opened_by',
        ddl: `ADD COLUMN \`conflict_opened_by\` INT UNSIGNED NULL
          COMMENT 'User who opened the conflict draft'`,
      },
    ];

    for (const col of conflictCols) {
      const rows: Array<{ Field: string }> = await queryRunner.query(
        `SHOW COLUMNS FROM \`schedule_scenarios\` LIKE ?`,
        [col.name],
      );
      if (!rows?.length) {
        await queryRunner.query(
          `ALTER TABLE \`schedule_scenarios\` ${col.ddl}`,
        );
      }
    }

    const indexRows: Array<{ Key_name: string }> = await queryRunner.query(
      `SHOW INDEX FROM \`schedule_scenarios\`
       WHERE Key_name = 'idx_scenario_conflict_of'`,
    );
    if (!indexRows?.length) {
      await queryRunner.query(`
        ALTER TABLE \`schedule_scenarios\`
          ADD KEY \`idx_scenario_conflict_of\` (\`conflict_of_scenario_id\`)
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const indexRows: Array<{ Key_name: string }> = await queryRunner.query(
      `SHOW INDEX FROM \`schedule_scenarios\`
       WHERE Key_name = 'idx_scenario_conflict_of'`,
    );
    if (indexRows?.length) {
      await queryRunner.query(
        `ALTER TABLE \`schedule_scenarios\` DROP KEY \`idx_scenario_conflict_of\``,
      );
    }

    for (const col of [
      'conflict_opened_by',
      'conflict_of_planned_task_id',
      'conflict_of_scenario_id',
    ]) {
      const rows: Array<{ Field: string }> = await queryRunner.query(
        `SHOW COLUMNS FROM \`schedule_scenarios\` LIKE ?`,
        [col],
      );
      if (rows?.length) {
        await queryRunner.query(
          `ALTER TABLE \`schedule_scenarios\` DROP COLUMN \`${col}\``,
        );
      }
    }

    await queryRunner.query(
      `DROP TABLE IF EXISTS \`planner_lock_takeover_requests\``,
    );
  }
}
