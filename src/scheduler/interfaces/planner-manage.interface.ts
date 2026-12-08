import { ManageRecordCategory } from '../constants';

export type PlannerManageRecordSource = 'draft' | 'sor' | 'partner';

export interface PlannerManageRecordView {
  scheduleScenarioManageRecordId: number | null;
  recordKey: string;
  category: ManageRecordCategory;
  name: string;
  parentRecordKey: string | null;
  linkedMasterId: number | null;
  attrs: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  /** draft = scenario Manage row; sor = live master; partner = shared-in human ref */
  source: PlannerManageRecordSource;
}

/** Lookup-select authoring embedded in OD `validation_json` for Runner options. */
export interface PlannerFieldLookupSelect {
  dataRef: string;
  valueKey: string;
  labelKey: string;
  multi?: boolean;
  searchable?: boolean;
  queryDefaults?: Record<string, unknown>;
}

/** Object Runner–compatible field descriptor for Manage / Schedule task forms. */
export interface PlannerManageFieldDescriptor {
  fieldKey: string;
  label: string;
  dataType:
    | 'string'
    | 'text_long'
    | 'number'
    | 'integer'
    | 'boolean'
    | 'enum'
    | 'uuid'
    | 'uuid_array'
    | 'string_array'
    | 'datetime'
    /** Single-select backed by `_six1LookupSelectAuthoring` (projects, people, …). */
    | 'lookup'
    /** Multi-select lookup (partners, equipment, …). */
    | 'multi_lookup'
    /**
     * Structured JSON array (materials `{recordKey,qty}`, predecessors
     * `{dependsOnTaskId,dependencyType,lagDays}`).
     */
    | 'structured_json';
  required: boolean;
  maxLength?: number;
  enumValues?: string[];
  /** Display labels for `enumValues` (UAT copy: Planning, not `plan`). */
  enumLabels?: Record<string, string>;
  /** Runner lookup options; written into validation_json for OD/FE. */
  lookupSelect?: PlannerFieldLookupSelect;
  /** JSON Schema `items` (and related) for structured_json fields. */
  jsonItemSchema?: Record<string, unknown>;
  /** Where the value lives on upsert payload (`name` vs `attrs.x`). */
  path: string;
}

export interface PlannerManageCategoryCatalogEntry {
  category: ManageRecordCategory;
  tabLabel: string;
  /** Canonical Object Designer objectType for this category. */
  objectType: string;
  /** Canonical Dynamic Process key for this category. */
  processKey: string;
  /** Published process template English name (seed pack). */
  processTemplateName: string;
  /** Platform template set key hosting the config objects. */
  templateSetKey: string;
  bindingMode: 'scenario_draft';
  runnerKind: 'scenario_draft';
  /**
   * Object Designer binding for the live target after Commit.
   * Runtime Manage writes still use scenario_draft until Commit.
   */
  configObjectBindingMode: 'standalone' | 'sor_bound';
  /** Live table or standalone instances after Commit. */
  liveTarget:
    | 'projects'
    | 'resources'
    | 'tenant_teams'
    | 'config_custom_object_instances'
    | 'planner_guests'
    | 'partner_grants';
  fieldSchemaSource: 'manage_draft_attrs';
  resolveInstanceWith: 'recordKey';
  fields: PlannerManageFieldDescriptor[];
  crudPatterns: {
    list: string;
    upsert: string;
    remove: string;
    resolve: string;
    schema: string;
    catalog: string;
  };
  /** Always false under Option A until Commit to live. */
  writesLiveMaster: false;
}

/**
 * Schedule task / Edit task + direct Project create process catalog (§J).
 * Object Designer binding is standalone; persist scope is scenario_draft.
 */
export interface PlannerTaskProcessCatalogEntry {
  tabLabel: 'Tasks';
  upsertViaManage: false;
  /** false = Object Runner hosts Schedule task modal body (create/edit). */
  openTaskSheet: boolean;
  hostInScheduleTaskModal: true;
  objectType: string;
  templateSetKey: string;
  configObjectBindingMode: 'standalone';
  bindingMode: 'scenario_draft';
  runnerKind: 'scenario_draft';
  createProcessKey: string;
  editProcessKey: string;
  createProcessTemplateName: string;
  editProcessTemplateName: string;
  fields: PlannerManageFieldDescriptor[];
  interimCrudPatterns: {
    upsert: string;
    remove: string;
    assess: string;
  };
  writesLiveMaster: false;
  directProjectCreate: {
    processKey: string;
    processTemplateName: string;
    objectType: string;
    configObjectBindingMode: 'standalone';
    templateSetKey: string;
  };
}

export interface PlannerManageCatalogView {
  bindingMode: 'scenario_draft';
  runnerKind: 'scenario_draft';
  categories: PlannerManageCategoryCatalogEntry[];
  /**
   * Tasks: Dynamic Process + standalone `planner_task` (UAT Schedule task shell).
   * `openTaskSheet: false` → FE hosts Object Runner for create/edit.
   */
  tasksTab: PlannerTaskProcessCatalogEntry;
}

export interface PlannerManageSchemaView {
  category: ManageRecordCategory;
  objectType: string;
  processKey: string;
  processTemplateName: string;
  templateSetKey: string;
  bindingMode: 'scenario_draft';
  runnerKind: 'scenario_draft';
  fields: PlannerManageFieldDescriptor[];
  writesLiveMaster: false;
}

export interface PlannerManageResolveView {
  tenantId: number;
  schedulingRequirementId: number;
  scheduleScenarioId: number;
  revision: number;
  runnerKind: 'scenario_draft';
  resolveInstanceWith: 'recordKey';
  item: PlannerManageRecordView;
  /** Flat map for Runner forms: name + attrs (+ parent/linked). */
  values: Record<string, unknown>;
}

export interface PlannerManageListView {
  tenantId: number;
  schedulingRequirementId: number;
  scheduleScenarioId: number;
  revision: number;
  items: PlannerManageRecordView[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PlannerManageUpsertView {
  tenantId: number;
  scheduleScenarioId: number;
  revision: number;
  item: PlannerManageRecordView;
}

export interface PlannerManageRemoveView {
  tenantId: number;
  scheduleScenarioId: number;
  revision: number;
  recordKey: string;
  removed: true;
}
