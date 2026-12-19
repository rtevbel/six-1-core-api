import { AuthService } from './auth.service';
import { RpcException } from '@nestjs/microservices';
import { UserEntity } from '../users/entities/user.entity';
import * as commonFunctions from '../common/functions';
import { NO_RECORD_FOUND_MESSAGE } from '../common/constants';

describe('AuthService', () => {
  let service: AuthService;
  let userService: { findOneBy: jest.Mock };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  beforeEach(() => {
    userService = {
      findOneBy: jest.fn(),
    };

    service = new AuthService(
      userService as any,
      {} as any,
      {} as any,
      { get: jest.fn() } as any,
      { set: jest.fn(), get: jest.fn(), del: jest.fn() } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('returns the user without the password when credentials match', async () => {
    const user = {
      userId: 7,
      username: 'alice',
      email: 'alice@example.com',
      password: 'hashed-password',
      status: 1,
    } as UserEntity;

    userService.findOneBy.mockResolvedValue(user);
    jest
      .spyOn(commonFunctions, 'compare_hashed_content')
      .mockResolvedValueOnce(true);

    await expect(
      service.validateUser('plain-password', 'alice'),
    ).resolves.toEqual({
      userId: 7,
      username: 'alice',
      email: 'alice@example.com',
      status: 1,
    });
    expect(commonFunctions.compare_hashed_content).toHaveBeenCalledWith(
      'hashed-password',
      'plain-password',
    );
  });

  it('returns null when credentials do not match', async () => {
    userService.findOneBy.mockResolvedValue({
      password: 'hashed-password',
      status: 1,
    } as UserEntity);
    jest
      .spyOn(commonFunctions, 'compare_hashed_content')
      .mockResolvedValueOnce(false);

    await expect(
      service.validateUser('wrong-password', 'alice'),
    ).resolves.toBeNull();
  });

  it('returns null when the user record does not exist', async () => {
    userService.findOneBy.mockRejectedValue(
      new RpcException(
        NO_RECORD_FOUND_MESSAGE.replaceAll('{entity_name}', UserEntity.name),
      ),
    );

    await expect(
      service.validateUser('plain-password', 'missing-user'),
    ).resolves.toBeNull();
  });

  describe('getProfile', () => {
    let userRoleRepository: { find: jest.Mock };
    let tenantUserRoleRepository: { find: jest.Mock };
    let tenantUsersRepository: { findOne: jest.Mock };
    let tenantRepository: { findOne: jest.Mock };
    let roleDescriptionRepository: { findOne: jest.Mock };
    let permissionQuery: {
      select: jest.Mock;
      distinct: jest.Mock;
      innerJoin: jest.Mock;
      leftJoin: jest.Mock;
      where: jest.Mock;
      andWhere: jest.Mock;
      getRawMany: jest.Mock;
    };
    let permissionDescriptionRepository: { createQueryBuilder: jest.Mock };

    beforeEach(() => {
      userRoleRepository = { find: jest.fn().mockResolvedValue([]) };
      tenantUserRoleRepository = { find: jest.fn().mockResolvedValue([]) };
      tenantUsersRepository = { findOne: jest.fn() };
      tenantRepository = { findOne: jest.fn() };
      roleDescriptionRepository = { findOne: jest.fn() };
      permissionQuery = {
        select: jest.fn().mockReturnThis(),
        distinct: jest.fn().mockReturnThis(),
        innerJoin: jest.fn().mockReturnThis(),
        leftJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([]),
      };
      permissionDescriptionRepository = {
        createQueryBuilder: jest.fn().mockReturnValue(permissionQuery),
      };

      service = new AuthService(
        userService as never,
        {} as never,
        {} as never,
        { get: jest.fn() } as never,
        { set: jest.fn(), get: jest.fn(), del: jest.fn() } as never,
        userRoleRepository as never,
        tenantUserRoleRepository as never,
        tenantUsersRepository as never,
        tenantRepository as never,
        roleDescriptionRepository as never,
        permissionDescriptionRepository as never,
        {} as never,
      );
    });

    it('loads tenant roles and permissions for a company member when JWT omits tenantUserId', async () => {
      tenantUsersRepository.findOne
        .mockResolvedValueOnce({
          tenantUserId: 22,
          tenantId: 22,
          userId: 32,
          statusId: 1,
        })
        .mockResolvedValueOnce({
          tenantUserId: 22,
          tenantId: 22,
          userId: 32,
          statusId: 1,
        });
      tenantUserRoleRepository.find.mockResolvedValue([{ roleId: 5 }]);
      roleDescriptionRepository.findOne.mockResolvedValue({ name: 'Member' });
      permissionQuery.getRawMany.mockResolvedValue([
        { name: 'process_instances.read' },
        { name: 'process_instances.update' },
      ]);

      await expect(service.getProfile(32)).resolves.toEqual({
        userId: 32,
        roles: [{ id: 5, name: 'Member' }],
        permissions: ['process_instances.read', 'process_instances.update'],
        isTenantUser: true,
        tenantId: 22,
      });

      expect(tenantUsersRepository.findOne).toHaveBeenCalledWith({
        where: { userId: 32, statusId: 1 },
        order: { tenantUserId: 'ASC' },
      });
      expect(tenantUserRoleRepository.find).toHaveBeenCalledWith({
        where: { tenantUserId: 22 },
        relations: ['role', 'role.descriptions'],
      });
      expect(permissionQuery.leftJoin).toHaveBeenCalledWith(
        'user_roles',
        'ur',
        'ur.role_id = rp.role_id',
      );
    });

    it('uses the caller tenantUserId without looking up membership first', async () => {
      tenantUsersRepository.findOne.mockResolvedValue({
        tenantUserId: 22,
        tenantId: 22,
        userId: 32,
        statusId: 1,
      });
      tenantUserRoleRepository.find.mockResolvedValue([{ roleId: 5 }]);
      roleDescriptionRepository.findOne.mockResolvedValue({ name: 'Member' });
      permissionQuery.getRawMany.mockResolvedValue([
        { name: 'process_instances.read' },
      ]);

      await expect(service.getProfile(32, 22)).resolves.toMatchObject({
        userId: 32,
        roles: [{ id: 5, name: 'Member' }],
        permissions: ['process_instances.read'],
        isTenantUser: true,
        tenantId: 22,
      });

      expect(tenantUsersRepository.findOne).toHaveBeenCalledTimes(1);
      expect(tenantUsersRepository.findOne).toHaveBeenCalledWith({
        where: { tenantUserId: 22 },
      });
    });
  });
});
