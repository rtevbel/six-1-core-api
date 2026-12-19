import { QueryRunner } from 'typeorm';
import {
  CUSTOMER_INTAKE_OBJECT_TYPE,
  CUSTOMER_ONBOARDING_TEMPLATE_SET_KEY,
  EXECUTION_WORK_OBJECT_TYPE,
  HANDOVER_CHECKLIST_OBJECT_TYPE,
  PACK_PUBLISH_TENANT_IDENTIFIER,
  PREPARATION_MATERIALS_OBJECT_TYPE,
  PROJECT_REQUIREMENTS_OBJECT_TYPE,
  SITE_SURVEY_OBJECT_TYPE,
} from './customer-onboarding-pack.constants';
import { renameLegacyCustomerOnboardingPackIdentifiers } from './customer-onboarding-pack-rename';

export {
  CUSTOMER_INTAKE_OBJECT_TYPE,
  CUSTOMER_ONBOARDING_TEMPLATE_SET_KEY,
  EXECUTION_WORK_OBJECT_TYPE,
  HANDOVER_CHECKLIST_OBJECT_TYPE,
  PACK_PUBLISH_TENANT_IDENTIFIER,
  PREPARATION_MATERIALS_OBJECT_TYPE,
  PROJECT_REQUIREMENTS_OBJECT_TYPE,
  SITE_SURVEY_OBJECT_TYPE,
};

/**
 * Generic Object Designer pack for customer onboarding → project execution.
 * Published to {@link PACK_PUBLISH_TENANT_IDENTIFIER}; identifiers are not client-specific.
 */

type SeededOdIds = {
  tenantId: number;
  creatorTenantUserId: number;
  templateSetId: number;
  objects: Record<string, number>;
};

type FieldDef = {
  fieldKey: string;
  label: string;
  description: string;
  fieldType: string;
  validation: Record<string, unknown>;
  defaultValue: unknown;
  isRequired: number;
  isSystem?: number;
  orderIndex: number;
  sectionKey: string;
};

const INTAKE_FIELDS: FieldDef[] = [
  {
    fieldKey: 'contact_first_name',
    label: 'First name',
    description: 'Given name of the primary contact for this request.',
    fieldType: 'text',
    validation: { type: 'string', minLength: 1, maxLength: 100 },
    defaultValue: '',
    isRequired: 1,
    orderIndex: 10,
    sectionKey: 'contact',
  },
  {
    fieldKey: 'contact_last_name',
    label: 'Last name',
    description: 'Family name of the primary contact for this request.',
    fieldType: 'text',
    validation: { type: 'string', minLength: 1, maxLength: 100 },
    defaultValue: '',
    isRequired: 1,
    orderIndex: 20,
    sectionKey: 'contact',
  },
  {
    fieldKey: 'contact_email',
    label: 'Email address',
    description: 'We will use this address to confirm your request and follow up.',
    fieldType: 'text',
    validation: { type: 'string', format: 'email', maxLength: 255 },
    defaultValue: '',
    isRequired: 1,
    orderIndex: 30,
    sectionKey: 'contact',
  },
  {
    fieldKey: 'contact_phone',
    label: 'Phone number',
    description: 'Mobile or landline where we can reach you during business hours.',
    fieldType: 'text',
    validation: { type: 'string', minLength: 8, maxLength: 32 },
    defaultValue: '',
    isRequired: 1,
    orderIndex: 40,
    sectionKey: 'contact',
  },
  {
    fieldKey: 'company_name',
    label: 'Company or organisation',
    description:
      'Legal or trading name if you request on behalf of a business, municipality, or housing corporation. Leave blank for private individuals.',
    fieldType: 'text',
    validation: { type: 'string', maxLength: 200 },
    defaultValue: '',
    isRequired: 0,
    orderIndex: 50,
    sectionKey: 'contact',
  },
  {
    fieldKey: 'customer_type',
    label: 'I am contacting as',
    description: 'Helps us route your request to the right team.',
    fieldType: 'select',
    validation: {
      type: 'string',
      enum: [
        'private_individual',
        'business',
        'municipality',
        'housing_corporation',
        'other',
      ],
    },
    defaultValue: 'private_individual',
    isRequired: 1,
    orderIndex: 60,
    sectionKey: 'contact',
  },
  {
    fieldKey: 'site_address',
    label: 'Project / site address',
    description: 'Street and house number of the construction or renovation site.',
    fieldType: 'text',
    validation: { type: 'string', minLength: 3, maxLength: 255 },
    defaultValue: '',
    isRequired: 1,
    orderIndex: 70,
    sectionKey: 'site',
  },
  {
    fieldKey: 'site_postal_code',
    label: 'Postal code',
    description: 'Dutch postal code of the site (e.g. 8302 AB).',
    fieldType: 'text',
    validation: { type: 'string', minLength: 6, maxLength: 10 },
    defaultValue: '',
    isRequired: 1,
    orderIndex: 80,
    sectionKey: 'site',
  },
  {
    fieldKey: 'site_city',
    label: 'City',
    description: 'City or municipality of the site.',
    fieldType: 'text',
    validation: { type: 'string', minLength: 2, maxLength: 100 },
    defaultValue: '',
    isRequired: 1,
    orderIndex: 90,
    sectionKey: 'site',
  },
  {
    fieldKey: 'business_area',
    label: 'Business area',
    description: 'Primary business area for this request.',
    fieldType: 'select',
    validation: {
      type: 'string',
      enum: ['nieuwbouw', 'renovatie', 'onderhoud', 'afbouw', 'overig'],
    },
    defaultValue: 'nieuwbouw',
    isRequired: 1,
    orderIndex: 100,
    sectionKey: 'request',
  },
  {
    fieldKey: 'service_request',
    label: 'Requested service',
    description: 'What kind of work do you need?',
    fieldType: 'select',
    validation: {
      type: 'string',
      enum: [
        'nieuwbouw_woning',
        'nieuwbouw_utiliteit',
        'renovatie',
        'dakwerken',
        'gevel',
        'installaties_coord',
        'afbouw',
        'onderhoud',
        'other',
      ],
    },
    defaultValue: 'nieuwbouw_woning',
    isRequired: 1,
    orderIndex: 110,
    sectionKey: 'request',
  },
  {
    fieldKey: 'preferred_start_window',
    label: 'Preferred start window',
    description: 'When would you like work to begin? Exact planning follows after verification.',
    fieldType: 'select',
    validation: {
      type: 'string',
      enum: ['asap', 'within_1_month', '1_to_3_months', '3_to_6_months', 'flexible'],
    },
    defaultValue: 'flexible',
    isRequired: 1,
    orderIndex: 120,
    sectionKey: 'request',
  },
  {
    fieldKey: 'project_description',
    label: 'Describe your project',
    description:
      'Briefly describe scope, building type, and any constraints (access, neighbours, occupied building).',
    fieldType: 'textarea',
    validation: { type: 'string', minLength: 20, maxLength: 4000 },
    defaultValue: '',
    isRequired: 1,
    orderIndex: 130,
    sectionKey: 'request',
  },
  {
    fieldKey: 'how_heard',
    label: 'How did you hear about us?',
    description: 'Optional — helps us improve how customers find us.',
    fieldType: 'select',
    validation: {
      type: 'string',
      enum: [
        'referral',
        'website',
        'quotation_request',
        'existing_customer',
        'social',
        'other',
        'prefer_not_to_say',
      ],
    },
    defaultValue: 'prefer_not_to_say',
    isRequired: 0,
    orderIndex: 140,
    sectionKey: 'request',
  },
  {
    fieldKey: 'consent_contact',
    label: 'I agree to be contacted about this request',
    description:
      'Required so we may email or call you about verification and next steps for this request.',
    fieldType: 'boolean',
    validation: { type: 'boolean', const: true },
    defaultValue: false,
    isRequired: 1,
    orderIndex: 150,
    sectionKey: 'consent',
  },
];

const SITE_SURVEY_FIELDS: FieldDef[] = [
  {
    fieldKey: 'site_conditions',
    label: 'Site conditions',
    description:
      'Access, existing structures, ground conditions, and constraints observed on site.',
    fieldType: 'textarea',
    validation: { type: 'string', minLength: 3, maxLength: 4000 },
    defaultValue: '',
    isRequired: 1,
    orderIndex: 10,
    sectionKey: 'survey',
  },
  {
    fieldKey: 'measurements_notes',
    label: 'Measurements and findings',
    description: 'Key dimensions, photos references, and survey findings.',
    fieldType: 'textarea',
    validation: { type: 'string', minLength: 3, maxLength: 4000 },
    defaultValue: '',
    isRequired: 1,
    orderIndex: 20,
    sectionKey: 'survey',
  },
  {
    fieldKey: 'survey_complete',
    label: 'Survey complete',
    description: 'Confirm the site survey is finished and recorded.',
    fieldType: 'boolean',
    validation: { type: 'boolean', const: true },
    defaultValue: false,
    isRequired: 1,
    orderIndex: 30,
    sectionKey: 'survey',
  },
];

const PREPARATION_FIELDS: FieldDef[] = [
  {
    fieldKey: 'materials_ready',
    label: 'Materials ready',
    description: 'Required materials are ordered or on site for the planned work.',
    fieldType: 'boolean',
    validation: { type: 'boolean', const: true },
    defaultValue: false,
    isRequired: 1,
    orderIndex: 10,
    sectionKey: 'prep',
  },
  {
    fieldKey: 'permits_in_place',
    label: 'Permits and access confirmed',
    description: 'Permits, neighbour notices, and site access are in place.',
    fieldType: 'boolean',
    validation: { type: 'boolean', const: true },
    defaultValue: false,
    isRequired: 1,
    orderIndex: 20,
    sectionKey: 'prep',
  },
  {
    fieldKey: 'logistics_notes',
    label: 'Logistics notes',
    description: 'Deliveries, crew coordination, and remaining preparation items.',
    fieldType: 'textarea',
    validation: { type: 'string', minLength: 3, maxLength: 4000 },
    defaultValue: '',
    isRequired: 1,
    orderIndex: 30,
    sectionKey: 'prep',
  },
];

const EXECUTION_FIELDS: FieldDef[] = [
  {
    fieldKey: 'work_completed_notes',
    label: 'Work completed',
    description: 'Describe the construction or renovation work completed on site.',
    fieldType: 'textarea',
    validation: { type: 'string', minLength: 3, maxLength: 4000 },
    defaultValue: '',
    isRequired: 1,
    orderIndex: 10,
    sectionKey: 'work',
  },
  {
    fieldKey: 'remaining_issues',
    label: 'Remaining issues',
    description: 'Open points, defects, or follow-up needed before handover.',
    fieldType: 'textarea',
    validation: { type: 'string', maxLength: 4000 },
    defaultValue: '',
    isRequired: 0,
    orderIndex: 20,
    sectionKey: 'work',
  },
  {
    fieldKey: 'execution_complete',
    label: 'Execution complete',
    description: 'Confirm the contracted execution work is complete.',
    fieldType: 'boolean',
    validation: { type: 'boolean', const: true },
    defaultValue: false,
    isRequired: 1,
    orderIndex: 30,
    sectionKey: 'work',
  },
];

const HANDOVER_FIELDS: FieldDef[] = [
  {
    fieldKey: 'punch_list_cleared',
    label: 'Punch list cleared',
    description: 'Outstanding snag items have been resolved or accepted.',
    fieldType: 'boolean',
    validation: { type: 'boolean', const: true },
    defaultValue: false,
    isRequired: 1,
    orderIndex: 10,
    sectionKey: 'handover',
  },
  {
    fieldKey: 'customer_accepted',
    label: 'Customer accepted handover',
    description: 'The customer has accepted the completed work.',
    fieldType: 'boolean',
    validation: { type: 'boolean', const: true },
    defaultValue: false,
    isRequired: 1,
    orderIndex: 20,
    sectionKey: 'handover',
  },
  {
    fieldKey: 'handover_notes',
    label: 'Handover notes',
    description: 'Inspection notes, warranties, and customer comments.',
    fieldType: 'textarea',
    validation: { type: 'string', minLength: 3, maxLength: 4000 },
    defaultValue: '',
    isRequired: 1,
    orderIndex: 30,
    sectionKey: 'handover',
  },
];

const REQUIREMENTS_FIELDS: FieldDef[] = [
  {
    fieldKey: 'business_area',
    label: 'Confirmed business area',
    description: 'Confirmed business area after intake review.',
    fieldType: 'select',
    validation: {
      type: 'string',
      enum: ['nieuwbouw', 'renovatie', 'onderhoud', 'afbouw', 'overig'],
    },
    defaultValue: 'nieuwbouw',
    isRequired: 1,
    orderIndex: 10,
    sectionKey: 'scope',
  },
  {
    fieldKey: 'service_type',
    label: 'Confirmed service',
    description: 'Service line that will drive project setup and crew skills.',
    fieldType: 'select',
    validation: {
      type: 'string',
      enum: [
        'nieuwbouw_woning',
        'nieuwbouw_utiliteit',
        'renovatie',
        'dakwerken',
        'gevel',
        'installaties_coord',
        'afbouw',
        'onderhoud',
        'other',
      ],
    },
    defaultValue: 'nieuwbouw_woning',
    isRequired: 1,
    orderIndex: 20,
    sectionKey: 'scope',
  },
  {
    fieldKey: 'site_address',
    label: 'Confirmed site address',
    description: 'Verified construction site street address.',
    fieldType: 'text',
    validation: { type: 'string', minLength: 3, maxLength: 255 },
    defaultValue: '',
    isRequired: 1,
    orderIndex: 30,
    sectionKey: 'site',
  },
  {
    fieldKey: 'site_postal_code',
    label: 'Postal code',
    description: 'Verified site postal code.',
    fieldType: 'text',
    validation: { type: 'string', minLength: 6, maxLength: 10 },
    defaultValue: '',
    isRequired: 1,
    orderIndex: 40,
    sectionKey: 'site',
  },
  {
    fieldKey: 'site_city',
    label: 'City',
    description: 'Verified site city.',
    fieldType: 'text',
    validation: { type: 'string', minLength: 2, maxLength: 100 },
    defaultValue: '',
    isRequired: 1,
    orderIndex: 50,
    sectionKey: 'site',
  },
  {
    fieldKey: 'scope_summary',
    label: 'Scope summary',
    description: 'Internal summary of agreed scope before project setup.',
    fieldType: 'textarea',
    validation: { type: 'string', minLength: 10, maxLength: 4000 },
    defaultValue: '',
    isRequired: 1,
    orderIndex: 60,
    sectionKey: 'scope',
  },
  {
    fieldKey: 'required_skills',
    label: 'Required skills',
    description:
      'Crew skills needed (e.g. site_management, steel, concrete, finishing, MEP_coord).',
    fieldType: 'textarea',
    validation: { type: 'string', maxLength: 1000 },
    defaultValue: '',
    isRequired: 0,
    orderIndex: 70,
    sectionKey: 'skills',
  },
  {
    fieldKey: 'estimated_duration_weeks',
    label: 'Estimated duration (weeks)',
    description: 'Rough duration for planning; refined in the Planning step.',
    fieldType: 'number',
    validation: { type: 'number', minimum: 1, maximum: 260 },
    defaultValue: 12,
    isRequired: 0,
    orderIndex: 80,
    sectionKey: 'planning',
  },
  {
    fieldKey: 'permit_needed',
    label: 'Building permit required',
    description: 'Whether a building or environmental permit is expected.',
    fieldType: 'boolean',
    validation: { type: 'boolean' },
    defaultValue: false,
    isRequired: 1,
    orderIndex: 90,
    sectionKey: 'compliance',
  },
  {
    fieldKey: 'access_constraints',
    label: 'Access / site constraints',
    description: 'Occupied building, neighbour impact, crane access, delivery windows, etc.',
    fieldType: 'textarea',
    validation: { type: 'string', maxLength: 2000 },
    defaultValue: '',
    isRequired: 0,
    orderIndex: 100,
    sectionKey: 'compliance',
  },
  {
    fieldKey: 'preferred_start_date',
    label: 'Target start date',
    description: 'Internal target start for project setup (ISO date).',
    fieldType: 'date',
    validation: { type: 'string', format: 'date' },
    defaultValue: '',
    isRequired: 0,
    orderIndex: 110,
    sectionKey: 'planning',
  },
];

const CUSTOMER_META_FIELDS: FieldDef[] = [
  {
    fieldKey: 'company_name',
    label: 'Company name',
    description: 'Organisation name when the customer is not a private individual.',
    fieldType: 'text',
    validation: { type: 'string', maxLength: 200 },
    defaultValue: '',
    isRequired: 0,
    orderIndex: 10,
    sectionKey: 'profile',
  },
  {
    fieldKey: 'customer_type',
    label: 'Customer type',
    description: 'Private, business, municipality, or housing corporation.',
    fieldType: 'select',
    validation: {
      type: 'string',
      enum: [
        'private_individual',
        'business',
        'municipality',
        'housing_corporation',
        'other',
      ],
    },
    defaultValue: 'private_individual',
    isRequired: 0,
    orderIndex: 20,
    sectionKey: 'profile',
  },
  {
    fieldKey: 'primary_phone',
    label: 'Primary phone',
    description: 'Primary contact phone for follow-up.',
    fieldType: 'text',
    validation: { type: 'string', maxLength: 32 },
    defaultValue: '',
    isRequired: 0,
    orderIndex: 30,
    sectionKey: 'profile',
  },
];

const PROJECT_META_FIELDS: FieldDef[] = [
  {
    fieldKey: 'site_address',
    label: 'Site address',
    description: 'Construction site street address.',
    fieldType: 'text',
    validation: { type: 'string', maxLength: 255 },
    defaultValue: '',
    isRequired: 1,
    orderIndex: 10,
    sectionKey: 'site',
  },
  {
    fieldKey: 'site_postal_code',
    label: 'Postal code',
    description: 'Site postal code.',
    fieldType: 'text',
    validation: { type: 'string', maxLength: 10 },
    defaultValue: '',
    isRequired: 1,
    orderIndex: 20,
    sectionKey: 'site',
  },
  {
    fieldKey: 'site_city',
    label: 'City',
    description: 'Site city.',
    fieldType: 'text',
    validation: { type: 'string', maxLength: 100 },
    defaultValue: '',
    isRequired: 1,
    orderIndex: 30,
    sectionKey: 'site',
  },
  {
    fieldKey: 'business_area',
    label: 'Business area',
    description: 'Nieuwbouw, renovatie, onderhoud, afbouw, or other.',
    fieldType: 'select',
    validation: {
      type: 'string',
      enum: ['nieuwbouw', 'renovatie', 'onderhoud', 'afbouw', 'overig'],
    },
    defaultValue: 'nieuwbouw',
    isRequired: 1,
    orderIndex: 40,
    sectionKey: 'scope',
  },
  {
    fieldKey: 'service_type',
    label: 'Service type',
    description: 'Confirmed service line for this project.',
    fieldType: 'select',
    validation: {
      type: 'string',
      enum: [
        'nieuwbouw_woning',
        'nieuwbouw_utiliteit',
        'renovatie',
        'dakwerken',
        'gevel',
        'installaties_coord',
        'afbouw',
        'onderhoud',
        'other',
      ],
    },
    defaultValue: 'nieuwbouw_woning',
    isRequired: 1,
    orderIndex: 50,
    sectionKey: 'scope',
  },
  {
    fieldKey: 'scope_summary',
    label: 'Scope summary',
    description: 'Short scope carried into project setup from onboarding.',
    fieldType: 'textarea',
    validation: { type: 'string', maxLength: 4000 },
    defaultValue: '',
    isRequired: 0,
    orderIndex: 60,
    sectionKey: 'scope',
  },
];

export async function seedCustomerOnboardingOd(
  queryRunner: QueryRunner,
): Promise<SeededOdIds> {
  await renameLegacyCustomerOnboardingPackIdentifiers(queryRunner);

  const ids = await resolveBaseIds(queryRunner);
  ids.templateSetId = await ensureTemplateSet(queryRunner, ids);

  ids.objects[CUSTOMER_INTAKE_OBJECT_TYPE] = await ensureStandaloneObject(
    queryRunner,
    ids,
    CUSTOMER_INTAKE_OBJECT_TYPE,
    'Customer intake',
    'Public Step 1 — your details',
  );
  await ensureFields(
    queryRunner,
    ids,
    ids.objects[CUSTOMER_INTAKE_OBJECT_TYPE],
    INTAKE_FIELDS,
  );
  await ensureFormView(
    queryRunner,
    ids,
    ids.objects[CUSTOMER_INTAKE_OBJECT_TYPE],
    'customer_intake_form',
    'Your details',
    'Tell us who you are and what you need',
    [
      {
        panelKey: 'intake_contact',
        title: 'Your contact details',
        orderIndex: 1,
        fields: [
          'contact_first_name',
          'contact_last_name',
          'contact_email',
          'contact_phone',
          'company_name',
          'customer_type',
        ],
      },
      {
        panelKey: 'intake_site',
        title: 'Project location',
        orderIndex: 2,
        fields: ['site_address', 'site_postal_code', 'site_city'],
      },
      {
        panelKey: 'intake_request',
        title: 'Your request',
        orderIndex: 3,
        fields: [
          'business_area',
          'service_request',
          'preferred_start_window',
          'project_description',
          'how_heard',
        ],
      },
      {
        panelKey: 'intake_consent',
        title: 'Consent',
        orderIndex: 4,
        fields: ['consent_contact'],
      },
    ],
  );

  ids.objects[PROJECT_REQUIREMENTS_OBJECT_TYPE] = await ensureStandaloneObject(
    queryRunner,
    ids,
    PROJECT_REQUIREMENTS_OBJECT_TYPE,
    'Project requirements',
    'Internal requirements confirmation before project setup',
  );
  await ensureFields(
    queryRunner,
    ids,
    ids.objects[PROJECT_REQUIREMENTS_OBJECT_TYPE],
    REQUIREMENTS_FIELDS,
  );
  await ensureFormView(
    queryRunner,
    ids,
    ids.objects[PROJECT_REQUIREMENTS_OBJECT_TYPE],
    'project_requirements_form',
    'Requirements',
    'Confirm scope, site, skills, and constraints',
    [
      {
        panelKey: 'req_scope',
        title: 'Scope',
        orderIndex: 1,
        fields: ['business_area', 'service_type', 'scope_summary'],
      },
      {
        panelKey: 'req_site',
        title: 'Site',
        orderIndex: 2,
        fields: ['site_address', 'site_postal_code', 'site_city'],
      },
      {
        panelKey: 'req_skills',
        title: 'Skills & planning',
        orderIndex: 3,
        fields: [
          'required_skills',
          'estimated_duration_weeks',
          'preferred_start_date',
        ],
      },
      {
        panelKey: 'req_compliance',
        title: 'Compliance',
        orderIndex: 4,
        fields: ['permit_needed', 'access_constraints'],
      },
    ],
  );

  ids.objects.customer = await ensureSorBoundObject(
    queryRunner,
    ids,
    'customer',
    'customers',
    'Customer',
    'Customer account',
  );
  await ensureFields(queryRunner, ids, ids.objects.customer, CUSTOMER_META_FIELDS);
  await ensureFormView(
    queryRunner,
    ids,
    ids.objects.customer,
    'customer_form',
    'Verify customer',
    'Create or promote the customer record',
    [
      {
        panelKey: 'cust_identity',
        title: 'Identity',
        orderIndex: 1,
        fields: ['email', 'firstName', 'lastName'],
      },
      {
        panelKey: 'cust_profile',
        title: 'Profile',
        orderIndex: 2,
        fields: ['company_name', 'customer_type', 'primary_phone'],
      },
    ],
  );

  ids.objects.project = await ensureSorBoundObject(
    queryRunner,
    ids,
    'project',
    'projects',
    'Project',
    'Construction / renovation project',
  );
  await ensureFields(queryRunner, ids, ids.objects.project, PROJECT_META_FIELDS);
  await ensureFormView(
    queryRunner,
    ids,
    ids.objects.project,
    'project_form',
    'Confirm project',
    'Confirm prefilled project details before create',
    [
      {
        panelKey: 'proj_core',
        title: 'Project',
        orderIndex: 1,
        fields: ['name', 'description'],
      },
      {
        panelKey: 'proj_site',
        title: 'Site',
        orderIndex: 2,
        fields: ['site_address', 'site_postal_code', 'site_city'],
      },
      {
        panelKey: 'proj_scope',
        title: 'Scope',
        orderIndex: 3,
        fields: ['business_area', 'service_type', 'scope_summary'],
      },
    ],
  );

  ids.objects[SITE_SURVEY_OBJECT_TYPE] = await seedWorkObject(
    queryRunner,
    ids,
    SITE_SURVEY_OBJECT_TYPE,
    'Site survey',
    'On-site survey deliverable before preparation',
    SITE_SURVEY_FIELDS,
    'site_survey_form',
    'Site survey',
    [{ panelKey: 'survey', title: 'Survey', orderIndex: 1, fields: ['site_conditions', 'measurements_notes', 'survey_complete'] }],
  );
  ids.objects[PREPARATION_MATERIALS_OBJECT_TYPE] = await seedWorkObject(
    queryRunner,
    ids,
    PREPARATION_MATERIALS_OBJECT_TYPE,
    'Preparation and materials',
    'Preparation deliverable before execution',
    PREPARATION_FIELDS,
    'preparation_form',
    'Preparation',
    [{ panelKey: 'prep', title: 'Preparation', orderIndex: 1, fields: ['materials_ready', 'permits_in_place', 'logistics_notes'] }],
  );
  ids.objects[EXECUTION_WORK_OBJECT_TYPE] = await seedWorkObject(
    queryRunner,
    ids,
    EXECUTION_WORK_OBJECT_TYPE,
    'Execution work',
    'Execution deliverable before the task can close',
    EXECUTION_FIELDS,
    'execution_form',
    'Execution',
    [{ panelKey: 'exec', title: 'Execution', orderIndex: 1, fields: ['work_completed_notes', 'remaining_issues', 'execution_complete'] }],
  );
  ids.objects[HANDOVER_CHECKLIST_OBJECT_TYPE] = await seedWorkObject(
    queryRunner,
    ids,
    HANDOVER_CHECKLIST_OBJECT_TYPE,
    'Handover checklist',
    'Handover deliverable before project close-out',
    HANDOVER_FIELDS,
    'handover_form',
    'Handover',
    [{ panelKey: 'handover', title: 'Handover', orderIndex: 1, fields: ['punch_list_cleared', 'customer_accepted', 'handover_notes'] }],
  );

  return ids;
}

async function seedWorkObject(
  queryRunner: QueryRunner,
  ids: SeededOdIds,
  objectType: string,
  displayName: string,
  description: string,
  fields: FieldDef[],
  viewKey: string,
  viewName: string,
  panels: Array<{
    panelKey: string;
    title: string;
    orderIndex: number;
    fields: string[];
  }>,
): Promise<number> {
  const objectId = await ensureStandaloneObject(
    queryRunner,
    ids,
    objectType,
    displayName,
    description,
  );
  await ensureFields(queryRunner, ids, objectId, fields);
  await ensureFormView(
    queryRunner,
    ids,
    objectId,
    viewKey,
    viewName,
    description,
    panels,
  );
  return objectId;
}

async function resolveBaseIds(
  queryRunner: QueryRunner,
): Promise<Omit<SeededOdIds, 'templateSetId' | 'objects'> & {
  templateSetId: number;
  objects: Record<string, number>;
}> {
  const tenantRows: Array<{ tenant_id: number }> = await queryRunner.query(
    `SELECT tenant_id FROM tenants WHERE tenant_indentifier = ? LIMIT 1`,
    [PACK_PUBLISH_TENANT_IDENTIFIER],
  );
  if (!tenantRows[0]?.tenant_id) {
    throw new Error(
      `seedCustomerOnboardingOd: tenant ${PACK_PUBLISH_TENANT_IDENTIFIER} not found`,
    );
  }
  const tenantId = Number(tenantRows[0].tenant_id);

  const tuRows: Array<{ tenant_user_id: number }> = await queryRunner.query(
    `SELECT tenant_user_id FROM tenant_users WHERE tenant_id = ? ORDER BY tenant_user_id ASC LIMIT 1`,
    [tenantId],
  );
  if (!tuRows[0]?.tenant_user_id) {
    throw new Error(
      `seedCustomerOnboardingOd: no tenant_users for ${PACK_PUBLISH_TENANT_IDENTIFIER}`,
    );
  }

  return {
    tenantId,
    creatorTenantUserId: Number(tuRows[0].tenant_user_id),
    templateSetId: 0,
    objects: {},
  };
}

async function ensureTemplateSet(
  queryRunner: QueryRunner,
  ids: SeededOdIds,
): Promise<number> {
  await queryRunner.query(
    `
    INSERT INTO config_template_sets (
      tenant_id, \`key\`, name, description, status,
      created_by, updated_by, created_at, updated_at
    )
    SELECT ?, ?, ?, ?, 'PUBLISHED', ?, ?, NOW(6), NOW(6)
    WHERE NOT EXISTS (
      SELECT 1 FROM config_template_sets
       WHERE tenant_id = ? AND \`key\` = ?
    )
    `,
    [
      ids.tenantId,
      CUSTOMER_ONBOARDING_TEMPLATE_SET_KEY,
      'Customer onboarding OD',
      'Object Designer pack for customer intake, requirements, customer, and project forms.',
      ids.creatorTenantUserId,
      ids.creatorTenantUserId,
      ids.tenantId,
      CUSTOMER_ONBOARDING_TEMPLATE_SET_KEY,
    ],
  );

  const rows: Array<{ config_template_set_id: number }> =
    await queryRunner.query(
      `
      SELECT config_template_set_id FROM config_template_sets
       WHERE tenant_id = ? AND \`key\` = ? LIMIT 1
      `,
      [ids.tenantId, CUSTOMER_ONBOARDING_TEMPLATE_SET_KEY],
    );
  if (!rows[0]?.config_template_set_id) {
    throw new Error('seedCustomerOnboardingOd: template set missing');
  }
  return Number(rows[0].config_template_set_id);
}

async function ensureStandaloneObject(
  queryRunner: QueryRunner,
  ids: SeededOdIds,
  objectType: string,
  displayName: string,
  description: string,
): Promise<number> {
  return ensureObject(queryRunner, ids, {
    objectType,
    bindingMode: 'standalone',
    sorTableName: null,
    displayName,
    description,
  });
}

async function ensureSorBoundObject(
  queryRunner: QueryRunner,
  ids: SeededOdIds,
  objectType: string,
  sorTableName: string,
  displayName: string,
  description: string,
): Promise<number> {
  return ensureObject(queryRunner, ids, {
    objectType,
    bindingMode: 'sor_bound',
    sorTableName,
    displayName,
    description,
  });
}

async function ensureObject(
  queryRunner: QueryRunner,
  ids: SeededOdIds,
  params: {
    objectType: string;
    bindingMode: string;
    sorTableName: string | null;
    displayName: string;
    description: string;
  },
): Promise<number> {
  await queryRunner.query(
    `
    INSERT INTO config_objects (
      config_template_set_id, object_type, binding_mode, sor_table_name,
      display_name, description, status, created_at, updated_at
    )
    SELECT ?, ?, ?, ?, ?, ?, 'PUBLISHED', NOW(6), NOW(6)
    WHERE NOT EXISTS (
      SELECT 1 FROM config_objects
       WHERE config_template_set_id = ? AND object_type = ?
    )
    `,
    [
      ids.templateSetId,
      params.objectType,
      params.bindingMode,
      params.sorTableName,
      params.displayName,
      params.description,
      ids.templateSetId,
      params.objectType,
    ],
  );

  const rows: Array<{ config_object_id: number }> = await queryRunner.query(
    `
    SELECT config_object_id FROM config_objects
     WHERE config_template_set_id = ? AND object_type = ? LIMIT 1
    `,
    [ids.templateSetId, params.objectType],
  );
  if (!rows[0]?.config_object_id) {
    throw new Error(
      `seedCustomerOnboardingOd: missing object ${params.objectType}`,
    );
  }

  await queryRunner.query(
    `
    UPDATE config_objects
       SET display_name = ?, description = ?, binding_mode = ?,
           sor_table_name = ?, status = 'PUBLISHED', updated_at = NOW(6)
     WHERE config_object_id = ?
    `,
    [
      params.displayName,
      params.description,
      params.bindingMode,
      params.sorTableName,
      rows[0].config_object_id,
    ],
  );

  return Number(rows[0].config_object_id);
}

async function ensureFields(
  queryRunner: QueryRunner,
  ids: SeededOdIds,
  configObjectId: number,
  fields: FieldDef[],
): Promise<void> {
  for (const field of fields) {
    const existing: Array<{ config_object_field_id: number }> =
      await queryRunner.query(
        `
        SELECT config_object_field_id FROM config_object_fields
         WHERE config_object_id = ? AND field_key = ? LIMIT 1
        `,
        [configObjectId, field.fieldKey],
      );

    const defaultJson =
      field.defaultValue === null || field.defaultValue === undefined
        ? null
        : JSON.stringify(field.defaultValue);

    if (existing[0]?.config_object_field_id) {
      await queryRunner.query(
        `
        UPDATE config_object_fields
           SET label = ?, description = ?, field_type = ?,
               validation_json = CAST(? AS JSON),
               default_value = CAST(? AS JSON),
               is_required = ?, is_system = ?, order_index = ?,
               section_key = ?, updated_by = ?, updated_at = NOW(6)
         WHERE config_object_field_id = ?
        `,
        [
          field.label,
          field.description,
          field.fieldType,
          JSON.stringify(field.validation),
          defaultJson,
          field.isRequired,
          field.isSystem ?? 0,
          field.orderIndex,
          field.sectionKey,
          ids.creatorTenantUserId,
          existing[0].config_object_field_id,
        ],
      );
      continue;
    }

    await queryRunner.query(
      `
      INSERT INTO config_object_fields (
        config_object_id, field_key, label, description, field_type,
        validation_json, default_value, is_required, is_system, order_index,
        section_key, created_by, updated_by, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, CAST(? AS JSON), CAST(? AS JSON), ?, ?, ?, ?, ?, ?, NOW(6), NOW(6)
      )
      `,
      [
        configObjectId,
        field.fieldKey,
        field.label,
        field.description,
        field.fieldType,
        JSON.stringify(field.validation),
        defaultJson,
        field.isRequired,
        field.isSystem ?? 0,
        field.orderIndex,
        field.sectionKey,
        ids.creatorTenantUserId,
        ids.creatorTenantUserId,
      ],
    );
  }
}

async function ensureFormView(
  queryRunner: QueryRunner,
  ids: SeededOdIds,
  configObjectId: number,
  viewKey: string,
  name: string,
  description: string,
  panels: Array<{
    panelKey: string;
    title: string;
    orderIndex: number;
    fields: string[];
  }>,
): Promise<void> {
  const configJson = {
    schemaVersion: 1,
    panels: panels.map((p) => p.panelKey),
  };

  await queryRunner.query(
    `
    INSERT INTO config_object_views (
      config_object_id, view_key, view_type, name, description,
      role_key, is_default, tenant_id, is_active, config_json,
      created_by, updated_by, created_at, updated_at
    )
    SELECT ?, ?, 'form', ?, ?, NULL, 1, ?, 1, CAST(? AS JSON),
           ?, ?, NOW(6), NOW(6)
    WHERE NOT EXISTS (
      SELECT 1 FROM config_object_views
       WHERE config_object_id = ? AND view_key = ?
    )
    `,
    [
      configObjectId,
      viewKey,
      name,
      description,
      ids.tenantId,
      JSON.stringify(configJson),
      ids.creatorTenantUserId,
      ids.creatorTenantUserId,
      configObjectId,
      viewKey,
    ],
  );

  const viewRows: Array<{ config_object_view_id: number }> =
    await queryRunner.query(
      `
      SELECT config_object_view_id FROM config_object_views
       WHERE config_object_id = ? AND view_key = ? LIMIT 1
      `,
      [configObjectId, viewKey],
    );
  const viewId = Number(viewRows[0]?.config_object_view_id);
  if (!viewId) {
    throw new Error(`seedCustomerOnboardingOd: missing view ${viewKey}`);
  }

  await queryRunner.query(
    `
    UPDATE config_object_views
       SET name = ?, description = ?, config_json = CAST(? AS JSON),
           is_default = 1, is_active = 1, tenant_id = ?,
           updated_by = ?, updated_at = NOW(6)
     WHERE config_object_view_id = ?
    `,
    [
      name,
      description,
      JSON.stringify(configJson),
      ids.tenantId,
      ids.creatorTenantUserId,
      viewId,
    ],
  );

  for (const panel of panels) {
    const layout = {
      schemaVersion: 1,
      displayMode: 'form-section',
      dataBinding: 'main',
      layout: {
        sections: [{ title: panel.title, fields: panel.fields }],
      },
    };

    const existing: Array<{ config_object_view_panel_id: number }> =
      await queryRunner.query(
        `
        SELECT config_object_view_panel_id FROM config_object_view_panels
         WHERE config_object_view_id = ? AND panel_key = ? LIMIT 1
        `,
        [viewId, panel.panelKey],
      );

    if (existing[0]?.config_object_view_panel_id) {
      await queryRunner.query(
        `
        UPDATE config_object_view_panels
           SET title = ?, panel_type = 'form-section',
               layout_config = CAST(? AS JSON), order_index = ?
         WHERE config_object_view_panel_id = ?
        `,
        [
          panel.title,
          JSON.stringify(layout),
          panel.orderIndex,
          existing[0].config_object_view_panel_id,
        ],
      );
      continue;
    }

    await queryRunner.query(
      `
      INSERT INTO config_object_view_panels (
        config_object_view_id, panel_key, title, panel_type,
        layout_config, order_index
      ) VALUES (?, ?, ?, 'form-section', CAST(? AS JSON), ?)
      `,
      [
        viewId,
        panel.panelKey,
        panel.title,
        JSON.stringify(layout),
        panel.orderIndex,
      ],
    );
  }
}
