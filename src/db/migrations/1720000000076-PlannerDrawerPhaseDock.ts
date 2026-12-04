import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Week 11 — drawer / phase dock gap fields.
 * - planning_phase + ready_pct on overlay planned tasks
 * - process_runs JSON on schedule_scenarios (drawer Actions Panel)
 */
export class PlannerDrawerPhaseDock1720000000076
  implements MigrationInterface
{
  name = 'PlannerDrawerPhaseDock1720000000076';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await this.columnExists(queryRunner, 'scenario_planned_tasks', 'planning_phase'))) {
      await queryRunner.query(`
        ALTER TABLE \`scenario_planned_tasks\`
        ADD COLUMN \`planning_phase\` VARCHAR(16) NULL DEFAULT 'plan' AFTER \`planning_kind\`
      `);
    }
    if (!(await this.columnExists(queryRunner, 'scenario_planned_tasks', 'ready_pct'))) {
      await queryRunner.query(`
        ALTER TABLE \`scenario_planned_tasks\`
        ADD COLUMN \`ready_pct\` TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER \`is_ready\`
      `);
    }
    if (!(await this.columnExists(queryRunner, 'schedule_scenarios', 'process_runs'))) {
      await queryRunner.query(`
        ALTER TABLE \`schedule_scenarios\`
        ADD COLUMN \`process_runs\` JSON NULL AFTER \`ui_prefs\`
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await this.columnExists(queryRunner, 'schedule_scenarios', 'process_runs')) {
      await queryRunner.query(`
        ALTER TABLE \`schedule_scenarios\`
        DROP COLUMN \`process_runs\`
      `);
    }
    if (await this.columnExists(queryRunner, 'scenario_planned_tasks', 'ready_pct')) {
      await queryRunner.query(`
        ALTER TABLE \`scenario_planned_tasks\`
        DROP COLUMN \`ready_pct\`
      `);
    }
    if (await this.columnExists(queryRunner, 'scenario_planned_tasks', 'planning_phase')) {
      await queryRunner.query(`
        ALTER TABLE \`scenario_planned_tasks\`
        DROP COLUMN \`planning_phase\`
      `);
    }
  }

  private async columnExists(
    queryRunner: QueryRunner,
    table: string,
    column: string,
  ): Promise<boolean> {
    const rows = (await queryRunner.query(
      `
        SELECT 1 AS ok
          FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = ?
           AND COLUMN_NAME = ?
         LIMIT 1
      `,
      [table, column],
    )) as Array<{ ok: number }>;
    return rows.length > 0;
  }
}
