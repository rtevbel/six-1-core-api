import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import Redis from 'ioredis';
import {
  REDIS_DATABASE_HOST_KEY,
  REDIS_DATABASE_PASSWORD_KEY,
  REDIS_DATABASE_PORT_KEY,
} from '../../auth/constants';
import { SCHEDULER_DOMAIN_EVENT_COLLAB_PRESENCE } from '../constants';
import {
  PlannerCollabPresenceHeartbeatDto,
  PlannerCollabPresenceListDto,
} from '../dto/planner-human-collab.dto';
import {
  PlannerPresenceListView,
  PlannerPresenceUserView,
} from '../interfaces/planner-human-collab.interface';
import { PlannerCollaboratorAccessService } from './planner-collaborator-access.service';

const DEFAULT_TTL_SEC = 45;

@Injectable()
export class PlannerCollabPresenceService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PlannerCollabPresenceService.name);
  private client: Redis | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly access: PlannerCollaboratorAccessService,
    private readonly events: EventEmitter2,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      const host = this.config.get<string>(REDIS_DATABASE_HOST_KEY);
      const port = this.config.get<number>(REDIS_DATABASE_PORT_KEY);
      if (!host || !port) {
        this.logger.warn(
          'Planner collab presence Redis disabled: REDIS host/port missing',
        );
        return;
      }
      this.client = new Redis({
        host,
        port,
        password:
          this.config.get<string>(REDIS_DATABASE_PASSWORD_KEY) || undefined,
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
      });
      await this.client.connect();
    } catch (err) {
      this.logger.warn(
        `Planner collab presence Redis init failed (fail-open): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      this.client = null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.client) return;
    try {
      await this.client.quit();
    } catch {
      this.client.disconnect();
    }
    this.client = null;
  }

  async heartbeat(
    userId: number,
    dto: PlannerCollabPresenceHeartbeatDto,
  ): Promise<PlannerPresenceListView> {
    const ctx = await this.access.assertAccess(
      userId,
      dto.tenantId,
      dto.scenarioId,
      { need: 'read', plannedTaskId: dto.focusedTaskId ?? undefined },
    );

    const entry: PlannerPresenceUserView = {
      userId: ctx.userId,
      homeTenantId: ctx.homeTenantId,
      clientId: dto.clientId,
      focusedTaskId: dto.focusedTaskId ?? null,
      collaboratorKind: ctx.collaboratorKind,
      updatedAt: new Date().toISOString(),
    };

    if (this.client) {
      try {
        const key = this.key(dto.tenantId, dto.scenarioId);
        const ttl = this.ttlSec();
        await this.client.hset(key, String(userId), JSON.stringify(entry));
        await this.client.expire(key, ttl);
      } catch (err) {
        this.logger.warn(
          `Presence heartbeat write failed (fail-open): ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }

    const users = await this.readUsers(dto.tenantId, dto.scenarioId);
    this.events.emit(SCHEDULER_DOMAIN_EVENT_COLLAB_PRESENCE, {
      tenantId: dto.tenantId,
      scenarioId: dto.scenarioId,
      actorId: userId,
      actorHomeTenantId: ctx.homeTenantId,
      action: 'heartbeat',
      users,
    });
    return { users };
  }

  async list(
    userId: number,
    dto: PlannerCollabPresenceListDto,
  ): Promise<PlannerPresenceListView> {
    await this.access.assertAccess(userId, dto.tenantId, dto.scenarioId, {
      need: 'read',
    });
    return { users: await this.readUsers(dto.tenantId, dto.scenarioId) };
  }

  private async readUsers(
    tenantId: number,
    scenarioId: number,
  ): Promise<PlannerPresenceUserView[]> {
    if (!this.client) return [];
    try {
      const raw = await this.client.hgetall(this.key(tenantId, scenarioId));
      const users: PlannerPresenceUserView[] = [];
      for (const value of Object.values(raw)) {
        try {
          users.push(JSON.parse(value) as PlannerPresenceUserView);
        } catch {
          // skip bad entries
        }
      }
      return users;
    } catch (err) {
      this.logger.warn(
        `Presence list failed (fail-open): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return [];
    }
  }

  private key(tenantId: number, scenarioId: number): string {
    return `planner:presence:${tenantId}:${scenarioId}`;
  }

  private ttlSec(): number {
    return (
      this.config.get<number>('PLANNER_COLLAB_PRESENCE_TTL_SEC') ??
      DEFAULT_TTL_SEC
    );
  }
}
