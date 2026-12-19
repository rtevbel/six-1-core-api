import { MigrationInterface, QueryRunner } from 'typeorm';
import { seedCustomerOnboardingProcesses } from '../../process_templates/seed/customer-onboarding-processes.seed';
import { PACK_PUBLISH_TENANT_IDENTIFIER } from '../../process_templates/seed/customer-onboarding-pack.constants';

/**
 * Split De Boer work across Admin, Planner, and Member:
 * - Admin confirms/verifies the customer and project
 * - Planner only plans
 * - Member executes assigned tasks
 */
export class SeedPlannerRoleAndDeboerWorkSplit1720000000089
  implements MigrationInterface
{
  name = 'SeedPlannerRoleAndDeboerWorkSplit1720000000089';

  private readonly plannerRoleId = 133;
  private readonly plannerPermissionNames = [
    'projects.read',
    'tasks.read',
    'scheduler.create',
    'scheduler.read',
    'scheduler.update',
    'storage.read',
    'notifications.read',
    'scheduler.scenario.manage',
    'scheduler.promote',
  ];
  private readonly memberSchedulerPermissionNames = [
    'scheduler.create',
    'scheduler.read',
    'scheduler.update',
    'scheduler.delete',
    'scheduler.manage',
    'scheduler.scenario.manage',
    'scheduler.promote',
  ];
  private readonly memberRevokedPermissionNames = [
    'tasks.create',
    'process_templates.read',
    'process_instances.create',
    'process_instances.update',
  ];

  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.ensurePlannerRole(queryRunner);
    await this.grantPlannerPermissions(queryRunner);
    await this.revokeMemberPlanningAndAdminWork(queryRunner);
    await this.assignDeboerUsers(queryRunner);

    const tenantRows: Array<{ tenant_id: number }> = await queryRunner.query(
      `SELECT tenant_id FROM tenants WHERE tenant_indentifier = ? LIMIT 1`,
      [PACK_PUBLISH_TENANT_IDENTIFIER],
    );
    if (tenantRows[0]?.tenant_id) {
      await seedCustomerOnboardingProcesses(queryRunner);
    }
  }

  public async down(): Promise<void> {
    // Intentionally no-op: role assignments and pack assignees may already be in use.
  }

  private async ensurePlannerRole(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `
      INSERT INTO roles (
        role_id, status_id, tenant_id, is_tenant_role, is_tenant_team_role,
        is_customer_role, created_at, updated_at
      )
      SELECT ?, 1, 0, 1, 0, 0, NOW(6), NOW(6)
      FROM DUAL
      WHERE NOT EXISTS (
        SELECT 1
          FROM role_descriptions
         WHERE name = 'Planner' AND language_id = 1
      )
        AND NOT EXISTS (
          SELECT 1 FROM roles WHERE role_id = ?
        )
      `,
      [this.plannerRoleId, this.plannerRoleId],
    );

    await queryRunner.query(
      `
      INSERT INTO role_descriptions (
        role_id, language_id, name, description, created_at, updated_at
      )
      SELECT r.role_id, 1, 'Planner',
             'Planner who schedules project work and commits the plan',
             NOW(6), NOW(6)
        FROM roles r
       WHERE r.role_id = ?
         AND NOT EXISTS (
           SELECT 1 FROM role_descriptions
            WHERE role_id = r.role_id AND language_id = 1
         )
      `,
      [this.plannerRoleId],
    );
  }

  private async grantPlannerPermissions(
    queryRunner: QueryRunner,
  ): Promise<void> {
    const roleId = await this.resolvePlannerRoleId(queryRunner);
    if (roleId == null) {
      return;
    }

    for (const permissionName of this.plannerPermissionNames) {
      await queryRunner.query(
        `
        INSERT INTO role_permissions (role_id, permission_id, created_at)
        SELECT ?, pd.permission_id, NOW(6)
          FROM permission_descriptions pd
         WHERE pd.name = ? AND pd.language_id = 1
           AND NOT EXISTS (
             SELECT 1 FROM role_permissions rp
              WHERE rp.role_id = ? AND rp.permission_id = pd.permission_id
           )
        `,
        [roleId, permissionName, roleId],
      );
    }
  }

  private async revokeMemberPlanningAndAdminWork(
    queryRunner: QueryRunner,
  ): Promise<void> {
    const names = [
      ...this.memberSchedulerPermissionNames,
      ...this.memberRevokedPermissionNames,
    ];
    await queryRunner.query(
      `
      DELETE rp
        FROM role_permissions rp
        JOIN permission_descriptions pd
          ON pd.permission_id = rp.permission_id
         AND pd.language_id = 1
       WHERE rp.role_id = 5
         AND pd.name IN (${names.map(() => '?').join(', ')})
      `,
      names,
    );
  }

  private async assignDeboerUsers(queryRunner: QueryRunner): Promise<void> {
    const plannerRoleId = await this.resolvePlannerRoleId(queryRunner);
    if (plannerRoleId == null) {
      return;
    }

    await queryRunner.query(
      `
      DELETE tur
        FROM tenant_user_roles tur
        JOIN tenant_users tu ON tu.tenant_user_id = tur.tenant_user_id
        JOIN users u ON u.user_id = tu.user_id
        JOIN tenants t ON t.tenant_id = tu.tenant_id
       WHERE t.tenant_indentifier = ?
         AND u.email = 'deboer.site@deboer.demo'
         AND tur.role_id = 2
      `,
      [PACK_PUBLISH_TENANT_IDENTIFIER],
    );

    await queryRunner.query(
      `
      DELETE tur
        FROM tenant_user_roles tur
        JOIN tenant_users tu ON tu.tenant_user_id = tur.tenant_user_id
        JOIN users u ON u.user_id = tu.user_id
        JOIN tenants t ON t.tenant_id = tu.tenant_id
       WHERE t.tenant_indentifier = ?
         AND u.email = 'deboer.structure@deboer.demo'
         AND tur.role_id = 5
      `,
      [PACK_PUBLISH_TENANT_IDENTIFIER],
    );

    await queryRunner.query(
      `
      INSERT INTO tenant_user_roles (tenant_user_id, role_id, created_by, created_at)
      SELECT tu.tenant_user_id, ?, admin_tu.tenant_user_id, NOW(6)
        FROM tenant_users tu
        JOIN users u ON u.user_id = tu.user_id
        JOIN tenants t ON t.tenant_id = tu.tenant_id
        JOIN tenant_users admin_tu
          ON admin_tu.tenant_id = t.tenant_id
        JOIN users admin_u
          ON admin_u.user_id = admin_tu.user_id
         AND admin_u.email = 'deboer.admin@deboer.demo'
       WHERE t.tenant_indentifier = ?
         AND u.email = 'deboer.structure@deboer.demo'
         AND NOT EXISTS (
           SELECT 1 FROM tenant_user_roles existing
            WHERE existing.tenant_user_id = tu.tenant_user_id
              AND existing.role_id = ?
         )
      `,
      [plannerRoleId, PACK_PUBLISH_TENANT_IDENTIFIER, plannerRoleId],
    );
  }

  private async resolvePlannerRoleId(
    queryRunner: QueryRunner,
  ): Promise<number | null> {
    const rows: Array<{ role_id: number }> = await queryRunner.query(
      `
      SELECT role_id
        FROM role_descriptions
       WHERE name = 'Planner' AND language_id = 1
       LIMIT 1
      `,
    );
    const roleId = Number(rows[0]?.role_id);
    return Number.isInteger(roleId) && roleId > 0 ? roleId : null;
  }
}
