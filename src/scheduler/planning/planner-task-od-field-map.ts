import { CORE_FIELD_LOOKUP_SELECT_SCHEMA_VERSION } from '../../config_objects/core-field-descriptor/core-field-descriptor.runtime-metadata.types';
import type { PlannerManageFieldDescriptor } from '../interfaces/planner-manage.interface';

/**
 * Maps catalog `dataType` → Object Designer `field_type` + validation_json
 * for the `planner_task` seed pack (UAT Schedule task form).
 */
export function mapPlannerTaskOdFieldType(
  field: PlannerManageFieldDescriptor,
): { fieldType: string; validation: Record<string, unknown> } {
  const validation: Record<string, unknown> = {};

  switch (field.dataType) {
    case 'number':
    case 'integer':
      validation.type = 'number';
      return { fieldType: 'number', validation };
    case 'boolean':
      validation.type = 'boolean';
      return { fieldType: 'boolean', validation };
    case 'enum':
      validation.type = 'string';
      return { fieldType: 'select', validation };
    case 'datetime':
      validation.type = 'string';
      validation.format = 'date-time';
      return { fieldType: 'date', validation };
    case 'text_long':
      validation.type = 'string';
      return { fieldType: 'textarea', validation };
    case 'lookup':
      validation.type = 'string';
      return { fieldType: 'select', validation };
    case 'multi_lookup':
      validation.type = 'array';
      return { fieldType: 'select', validation };
    case 'structured_json':
      validation.type = 'array';
      if (field.jsonItemSchema) {
        validation.items = field.jsonItemSchema;
      }
      return { fieldType: 'json', validation };
    case 'string_array':
    case 'uuid_array':
      validation.type = 'array';
      validation.items = { type: 'string' };
      return { fieldType: 'json', validation };
    default:
      validation.type = 'string';
      return { fieldType: 'text', validation };
  }
}

export function buildPlannerTaskOdValidationJson(
  field: PlannerManageFieldDescriptor,
): Record<string, unknown> {
  const mapped = mapPlannerTaskOdFieldType(field);
  const validation: Record<string, unknown> = { ...mapped.validation };
  if (field.maxLength) validation.maxLength = field.maxLength;
  if (field.enumValues?.length) validation.enum = field.enumValues;
  if (field.enumLabels && Object.keys(field.enumLabels).length > 0) {
    validation['x-enumLabels'] = field.enumLabels;
  }
  if (field.lookupSelect) {
    validation._six1LookupSelectAuthoring = {
      schemaVersion: CORE_FIELD_LOOKUP_SELECT_SCHEMA_VERSION,
      dataRef: field.lookupSelect.dataRef,
      valueKey: field.lookupSelect.valueKey,
      labelKey: field.lookupSelect.labelKey,
      ...(field.lookupSelect.queryDefaults
        ? { queryDefaults: field.lookupSelect.queryDefaults }
        : {}),
      ...(field.lookupSelect.searchable != null
        ? { searchable: field.lookupSelect.searchable }
        : {}),
      ...(field.lookupSelect.multi != null || field.dataType === 'multi_lookup'
        ? { multi: field.lookupSelect.multi ?? true }
        : {}),
    };
  }
  validation['x-plannerPath'] = field.path;
  return validation;
}
