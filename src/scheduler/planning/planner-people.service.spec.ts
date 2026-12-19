import { PlannerPeopleService } from './planner-people.service';

describe('PlannerPeopleService.listAssignees', () => {
  const tenantUsers = {
    assertTenantAccess: jest.fn().mockResolvedValue({ tenantId: 34 }),
  };

  function queryBuilder(rows: unknown[]) {
    return {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      innerJoinAndSelect: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue(rows),
      getOne: jest.fn().mockResolvedValue(null),
    };
  }

  it('lists tenant people and teams as OD lookup rows', async () => {
    const resourceRepo = {
      createQueryBuilder: jest.fn().mockReturnValue(
        queryBuilder([
          {
            resourceId: 14,
            name: 'Lisa',
            tenantId: 34,
            tenantUserId: 20,
            type: 'human',
          },
        ]),
      ),
    };
    const sharedRepo = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder([])),
    };
    const teamRepo = {
      find: jest.fn().mockResolvedValue([
        { tenantTeamId: 3, name: 'Site crew', tenantId: 34 },
      ]),
    };

    const service = new PlannerPeopleService(
      resourceRepo as never,
      sharedRepo as never,
      teamRepo as never,
      tenantUsers as never,
    );

    const result = await service.listAssignees(19, { tenantId: 34 });

    expect(tenantUsers.assertTenantAccess).toHaveBeenCalledWith(19, 34);
    expect(result.items).toEqual([
      expect.objectContaining({
        assigneeKey: 20,
        label: 'Lisa',
        subjectType: 'user',
        tenantUserId: 20,
      }),
      expect.objectContaining({
        assigneeKey: 'team:3',
        label: 'Site crew',
        subjectType: 'team',
        tenantTeamId: 3,
      }),
    ]);
  });
});
