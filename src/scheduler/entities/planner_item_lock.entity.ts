import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('planner_item_locks')
@Index('uq_planner_item_lock_scenario_task', ['scheduleScenarioId', 'plannedTaskId'], {
  unique: true,
})
export class PlannerItemLockEntity {
  @PrimaryGeneratedColumn({ name: 'id', type: 'bigint', unsigned: true })
  id!: number;

  @Index('idx_planner_item_locks_tenant_scenario')
  @Column({ name: 'tenant_id', type: 'bigint', unsigned: true })
  tenantId!: number;

  @Column({ name: 'schedule_scenario_id', type: 'bigint', unsigned: true })
  scheduleScenarioId!: number;

  @Column({ name: 'planned_task_id', type: 'bigint', unsigned: true })
  plannedTaskId!: number;

  @Column({ name: 'holder_user_id', type: 'int', unsigned: true })
  holderUserId!: number;

  @Column({ name: 'holder_home_tenant_id', type: 'bigint', unsigned: true })
  holderHomeTenantId!: number;

  @Column({
    name: 'mode',
    type: 'enum',
    enum: ['exclusive'],
    default: 'exclusive',
  })
  mode!: 'exclusive';

  @Column({ name: 'client_id', type: 'varchar', length: 64 })
  clientId!: string;

  @Column({
    name: 'revision_at_acquire',
    type: 'int',
    unsigned: true,
    nullable: true,
  })
  revisionAtAcquire!: number | null;

  @CreateDateColumn({
    name: 'acquired_at',
    type: 'datetime',
    precision: 6,
  })
  acquiredAt!: Date;

  @Index('idx_planner_item_locks_expires')
  @Column({ name: 'expires_at', type: 'datetime', precision: 6 })
  expiresAt!: Date;
}
