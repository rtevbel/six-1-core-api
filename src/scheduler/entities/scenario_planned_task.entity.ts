import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { PlannerPlanningPhase, ScenarioPlanningKind } from '../constants';
import { ScheduleScenarioEntity } from './schedule_scenario.entity';
import { ScenarioPlannedShiftEntity } from './scenario_planned_shift.entity';
import { ScenarioResourceAssignmentEntity } from './scenario_resource_assignment.entity';

@Entity('scenario_planned_tasks')
@Unique('uq_scenario_planned_task', ['scheduleScenarioId', 'taskId'])
export class ScenarioPlannedTaskEntity {
  @PrimaryGeneratedColumn({
    name: 'scenario_planned_task_id',
    type: 'bigint',
    unsigned: true,
  })
  scenarioPlannedTaskId!: number;

  @Index('idx_spt_scenario')
  @Column({
    name: 'schedule_scenario_id',
    type: 'bigint',
    unsigned: true,
  })
  scheduleScenarioId!: number;

  @Index('idx_spt_task')
  @Column({ name: 'task_id', type: 'bigint', unsigned: true })
  taskId!: number;

  @Column({
    name: 'team_id',
    type: 'bigint',
    unsigned: true,
    nullable: true,
  })
  teamId!: number | null;

  @Column({
    name: 'planned_start_utc',
    type: 'datetime',
    precision: 6,
  })
  plannedStartUtc!: Date;

  @Column({
    name: 'planned_end_utc',
    type: 'datetime',
    precision: 6,
  })
  plannedEndUtc!: Date;

  @Column({
    name: 'tz_used',
    type: 'varchar',
    length: 50,
    default: 'UTC',
  })
  tzUsed!: string;

  @Column({
    name: 'priority',
    type: 'tinyint',
    unsigned: true,
    default: 0,
  })
  priority!: number;

  @Column({
    name: 'task_status_id',
    type: 'bigint',
    unsigned: true,
    nullable: true,
  })
  taskStatusId!: number | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes!: string | null;

  @Column({ name: 'constraint_snapshot', type: 'json', nullable: true })
  constraintSnapshot!: Record<string, unknown> | null;

  @Column({ name: 'conflict_summary', type: 'json', nullable: true })
  conflictSummary!: Record<string, unknown> | null;

  @Column({ name: 'is_planned', type: 'tinyint', width: 1, default: 1 })
  isPlanned!: boolean;

  @Column({ name: 'is_ready', type: 'tinyint', width: 1, default: 0 })
  isReady!: boolean;

  /** 0–100 readiness for drawer / sheet (Week 11). */
  @Column({
    name: 'ready_pct',
    type: 'tinyint',
    unsigned: true,
    default: 0,
  })
  readyPct!: number;

  @Column({ name: 'is_milestone', type: 'tinyint', width: 1, default: 0 })
  isMilestone!: boolean;

  @Column({
    name: 'planning_kind',
    type: 'enum',
    enum: ['task', 'external', 'milestone'],
    default: 'task',
  })
  planningKind!: ScenarioPlanningKind;

  /** Phase dock / sheet phase (Week 11). */
  @Column({
    name: 'planning_phase',
    type: 'varchar',
    length: 16,
    nullable: true,
    default: 'plan',
  })
  planningPhase!: PlannerPlanningPhase | null;

  @Column({
    name: 'baseline_start_utc',
    type: 'datetime',
    precision: 6,
    nullable: true,
  })
  baselineStartUtc!: Date | null;

  @Column({
    name: 'baseline_end_utc',
    type: 'datetime',
    precision: 6,
    nullable: true,
  })
  baselineEndUtc!: Date | null;

  @Column({
    name: 'deadline_utc',
    type: 'datetime',
    precision: 6,
    nullable: true,
  })
  deadlineUtc!: Date | null;

  /** Rich sheet extras (skills / partners / eq / mat / predecessors). */
  @Column({ name: 'sheet_extras', type: 'json', nullable: true })
  sheetExtras!: Record<string, unknown> | null;

  @ManyToOne(() => ScheduleScenarioEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'schedule_scenario_id' })
  scenario!: ScheduleScenarioEntity;

  @OneToMany(() => ScenarioPlannedShiftEntity, (s) => s.plannedTask)
  shifts!: ScenarioPlannedShiftEntity[];

  @OneToMany(() => ScenarioResourceAssignmentEntity, (a) => a.plannedTask)
  assignments!: ScenarioResourceAssignmentEntity[];
}
