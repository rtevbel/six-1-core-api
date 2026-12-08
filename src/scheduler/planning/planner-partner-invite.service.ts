import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { RpcException } from '@nestjs/microservices';
import { DataSource, In, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { TenantUsersService } from '../../tenants/tenant_users/tenant_users.service';
import { ProjectEntity } from '../../projects/entities/project.entity';
import { ResourceEntity } from '../entities/resource.entity';
import { SharedProjectEntity } from '../../sharing/entities/shared_project.entity';
import { SharedResourceEntity } from '../../sharing/entities/shared_resource.entity';
import { SharingInvitationEntity } from '../../sharing/entities/sharing_invitation.entity';
import {
  PLANNER_ASSET_SHARE_PROCESS_KEY,
  PLANNER_PARTNER_COLLABORATE_PROCESS_KEY,
} from '../seed/planner-partner-asset-process-pack.seed';

export type PartnerShareMode = 'share_all_project' | 'pick';

/**
 * Partner company invite / asset share — orchestrates existing shared_* tables.
 * Humans: Partner collaborate. Equipment: Asset share.
 */
@Injectable()
export class PlannerPartnerInviteService {
  constructor(
    private readonly tenantUsers: TenantUsersService,
    private readonly dataSource: DataSource,
    @InjectRepository(ProjectEntity)
    private readonly projectRepo: Repository<ProjectEntity>,
    @InjectRepository(ResourceEntity)
    private readonly resourceRepo: Repository<ResourceEntity>,
    @InjectRepository(SharedProjectEntity)
    private readonly sharedProjectRepo: Repository<SharedProjectEntity>,
    @InjectRepository(SharedResourceEntity)
    private readonly sharedResourceRepo: Repository<SharedResourceEntity>,
    @InjectRepository(SharingInvitationEntity)
    private readonly invitationRepo: Repository<SharingInvitationEntity>,
  ) {}

  catalog() {
    return {
      partnerCollaborate: {
        processKey: PLANNER_PARTNER_COLLABORATE_PROCESS_KEY,
        objectType: 'planner_partner_collaborate',
        shareModes: ['share_all_project', 'pick'],
        humansOnly: true,
      },
      assetShare: {
        processKey: PLANNER_ASSET_SHARE_PROCESS_KEY,
        objectType: 'planner_asset_share',
        nonHumanOnly: true,
      },
    };
  }

  /**
   * Invite partner company to a project: share-all people on project scope or pick resource ids.
   */
  async inviteCompany(
    userId: number,
    input: {
      tenantId: number;
      partnerTenantId: number;
      projectId: number;
      shareMode: PartnerShareMode;
      resourceIds?: number[];
      projectPermission?: 'view' | 'edit' | 'manage';
      resourcePermission?: 'view' | 'use' | 'manage';
      validFrom?: string;
      validUntil?: string | null;
    },
  ): Promise<{
    sharedProjectId: number;
    sharedResourceIds: number[];
    invitationId: number;
    invitationToken: string;
  }> {
    await this.tenantUsers.assertTenantAccess(userId, input.tenantId);
    if (input.partnerTenantId === input.tenantId) {
      throw new RpcException({
        statusCode: 400,
        message: 'Cannot partner with own tenant',
        errorCode: 'partner_same_tenant',
      });
    }

    const project = await this.projectRepo.findOne({
      where: { projectId: input.projectId, tenantId: input.tenantId },
    });
    if (!project) {
      throw new RpcException({
        statusCode: 404,
        message: 'Project not found in tenant',
        errorCode: 'project_not_found',
      });
    }

    const validFrom = input.validFrom ? new Date(input.validFrom) : new Date();
    const validUntil = input.validUntil ? new Date(input.validUntil) : null;
    const projectPermission = input.projectPermission ?? 'edit';
    const resourcePermission = input.resourcePermission ?? 'use';

    let humanIds: number[] = [];
    if (input.shareMode === 'share_all_project') {
      const humans = await this.resourceRepo.find({
        where: { tenantId: input.tenantId, type: 'human' },
        take: 500,
      });
      humanIds = humans.map((h) => h.resourceId);
    } else {
      const ids = [...new Set((input.resourceIds ?? []).map(Number))].filter(
        (n) => Number.isFinite(n) && n > 0,
      );
      if (!ids.length) {
        throw new RpcException({
          statusCode: 400,
          message: 'pick mode requires resourceIds (human resources)',
          errorCode: 'partner_pick_requires_resources',
        });
      }
      const humans = await this.resourceRepo.find({
        where: { tenantId: input.tenantId, type: 'human', resourceId: In(ids) },
      });
      if (humans.length !== ids.length) {
        throw new RpcException({
          statusCode: 400,
          message: 'One or more resourceIds are not owned human resources',
          errorCode: 'partner_invalid_resources',
        });
      }
      humanIds = humans.map((h) => h.resourceId);
    }

    return this.dataSource.transaction(async (manager) => {
      const spRepo = manager.getRepository(SharedProjectEntity);
      const srRepo = manager.getRepository(SharedResourceEntity);
      const invRepo = manager.getRepository(SharingInvitationEntity);

      let sharedProject = await spRepo.findOne({
        where: {
          projectId: input.projectId,
          sharedByTenantId: input.tenantId,
          sharedWithTenantId: input.partnerTenantId,
        },
      });
      if (sharedProject) {
        sharedProject.permissionLevel = projectPermission;
        sharedProject.validFrom = validFrom;
        sharedProject.validUntil = validUntil ?? undefined;
        sharedProject.sharingStatus = 'pending';
        sharedProject = await spRepo.save(sharedProject);
      } else {
        sharedProject = await spRepo.save(
          spRepo.create({
            projectId: input.projectId,
            sharedByTenantId: input.tenantId,
            sharedWithTenantId: input.partnerTenantId,
            permissionLevel: projectPermission,
            validFrom,
            validUntil: validUntil ?? undefined,
            sharingStatus: 'pending',
          }),
        );
      }

      const sharedResourceIds: number[] = [];
      for (const resourceId of humanIds) {
        let row = await srRepo.findOne({
          where: {
            resourceId,
            sharedByTenantId: input.tenantId,
            sharedWithTenantId: input.partnerTenantId,
          },
        });
        if (row) {
          row.permissionLevel = resourcePermission;
          row.validFrom = validFrom;
          row.validUntil = validUntil ?? undefined;
          row.sharingStatus = 'pending';
          row = await srRepo.save(row);
        } else {
          row = await srRepo.save(
            srRepo.create({
              resourceId,
              sharedByTenantId: input.tenantId,
              sharedWithTenantId: input.partnerTenantId,
              permissionLevel: resourcePermission,
              validFrom,
              validUntil: validUntil ?? undefined,
              sharingStatus: 'pending',
            }),
          );
        }
        sharedResourceIds.push(row.sharingId);
      }

      const invitationToken = randomUUID().replace(/-/g, '');
      const expiresAt =
        validUntil ?? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      const invitation = await invRepo.save(
        invRepo.create({
          sharedEntityType: 'project',
          sharedEntityId: input.projectId,
          sharedByTenantId: input.tenantId,
          sharedWithTenantId: input.partnerTenantId,
          invitationToken,
          expiresAt,
          status: 'pending',
        }),
      );

      return {
        sharedProjectId: sharedProject.sharingId,
        sharedResourceIds,
        invitationId: invitation.invitationId,
        invitationToken,
      };
    });
  }

  /**
   * Share equipment (non-human) with another tenant.
   */
  async shareAssets(
    userId: number,
    input: {
      tenantId: number;
      partnerTenantId: number;
      resourceIds: number[];
      permissionLevel?: 'view' | 'use' | 'manage';
      validFrom?: string;
      validUntil?: string | null;
    },
  ): Promise<{ sharedResourceIds: number[]; invitationId: number }> {
    await this.tenantUsers.assertTenantAccess(userId, input.tenantId);
    const ids = [...new Set((input.resourceIds ?? []).map(Number))].filter(
      (n) => Number.isFinite(n) && n > 0,
    );
    if (!ids.length) {
      throw new RpcException({
        statusCode: 400,
        message: 'resourceIds required for asset share',
        errorCode: 'asset_share_requires_resources',
      });
    }

    const equipment = await this.resourceRepo.find({
      where: {
        tenantId: input.tenantId,
        type: 'equipment',
        resourceId: In(ids),
      },
    });
    if (equipment.length !== ids.length) {
      throw new RpcException({
        statusCode: 400,
        message: 'Only owned equipment resources can be asset-shared',
        errorCode: 'asset_share_humans_forbidden',
      });
    }

    const validFrom = input.validFrom ? new Date(input.validFrom) : new Date();
    const validUntil = input.validUntil ? new Date(input.validUntil) : null;
    const permissionLevel = input.permissionLevel ?? 'use';

    return this.dataSource.transaction(async (manager) => {
      const srRepo = manager.getRepository(SharedResourceEntity);
      const invRepo = manager.getRepository(SharingInvitationEntity);
      const sharedResourceIds: number[] = [];

      for (const resourceId of ids) {
        let row = await srRepo.findOne({
          where: {
            resourceId,
            sharedByTenantId: input.tenantId,
            sharedWithTenantId: input.partnerTenantId,
          },
        });
        if (row) {
          row.permissionLevel = permissionLevel;
          row.validFrom = validFrom;
          row.validUntil = validUntil ?? undefined;
          row.sharingStatus = 'pending';
          row = await srRepo.save(row);
        } else {
          row = await srRepo.save(
            srRepo.create({
              resourceId,
              sharedByTenantId: input.tenantId,
              sharedWithTenantId: input.partnerTenantId,
              permissionLevel,
              validFrom,
              validUntil: validUntil ?? undefined,
              sharingStatus: 'pending',
            }),
          );
        }
        sharedResourceIds.push(row.sharingId);
      }

      const invitation = await invRepo.save(
        invRepo.create({
          sharedEntityType: 'resource',
          sharedEntityId: ids[0],
          sharedByTenantId: input.tenantId,
          sharedWithTenantId: input.partnerTenantId,
          invitationToken: randomUUID().replace(/-/g, ''),
          expiresAt:
            validUntil ?? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          status: 'pending',
        }),
      );

      return {
        sharedResourceIds,
        invitationId: invitation.invitationId,
      };
    });
  }
}
