import type {
  ProcessRunnerPayload,
  ProcessRunnerStep,
  ProcessRunnerStepObjectBinding,
} from '../../interfaces/process-runner-payload.interface';

export interface IssueProcessPublicAccessTokenResult {
  processPublicAccessTokenId: number;
  token: string;
  tokenPrefix: string;
  tenantId: number;
  processInstanceId: number;
  allowedStepInstanceIds: number[];
  entrySource: string;
  expiresAt: string;
  status: 'active';
}

export interface PublicAccessBrand {
  tenantId: number;
  tenantKey: string | null;
  tenantName: string | null;
  brandName: string | null;
  brandMark?: string | null;
  brandSub?: string | null;
  logoUrl?: string | null;
  primaryColor?: string | null;
}

export interface PublicFormFieldOption {
  value: string;
  label: string;
}

export interface PublicFormField {
  fieldKey: string;
  label: string;
  description: string | null;
  fieldType: string;
  required: boolean;
  sectionKey: string | null;
  orderIndex: number;
  defaultValue: unknown;
  validation: Record<string, unknown> | null;
  options?: PublicFormFieldOption[];
}

export interface PublicFormPayload {
  configObjectId: number;
  objectType: string;
  instanceId: number | null;
  stepObjectInstanceId: number;
  fields: PublicFormField[];
  values: Record<string, unknown>;
}

export type PublicProcessRunnerObjectBinding = ProcessRunnerStepObjectBinding & {
  publicForm?: PublicFormPayload;
};

export interface ValidateProcessPublicAccessTokenResult {
  valid: boolean;
  reason?: string;
  tenantId?: number;
  tenantKey?: string | null;
  tenantName?: string | null;
  brandName?: string | null;
  brandMark?: string | null;
  brandSub?: string | null;
  logoUrl?: string | null;
  primaryColor?: string | null;
  processInstanceId?: number;
  allowedStepInstanceIds?: number[];
  entrySource?: string;
  expiresAt?: string;
  status?: string;
  confirmationMessage?: string;
}

export interface CompleteProcessStepByPublicTokenResult {
  processInstanceId: number;
  stepInstanceId: number;
  status: 'completed';
  tokenStatus: 'consumed' | 'active';
  confirmation: {
    received: true;
    message: string;
  };
}

export interface SaveProcessStepDraftByPublicTokenResult {
  processInstanceId: number;
  stepInstanceId: number;
  status: 'saved';
  values: Record<string, unknown>;
}

/** Result of website embed / public page auto-start. */
export interface StartPublicOnboardingResult {
  token: string;
  tokenPrefix: string;
  expiresAt: string;
  processInstanceId: number;
  stepInstanceId: number;
  allowedStepInstanceIds: number[];
  entrySource: string;
  brand: PublicAccessBrand;
  confirmationMessage: string;
}

export interface IssuePublicOnboardingEmbedKeyResult {
  embedKey: string;
  tenantId: number;
  tenantKey: string;
  issuedAt: string;
  expiresAt: string | null;
}

export type PublicProcessRunnerStep = Omit<ProcessRunnerStep, 'objectBindings'> & {
  objectBindings: PublicProcessRunnerObjectBinding[];
};

export type PublicProcessRunnerPayload = Omit<ProcessRunnerPayload, 'steps'> & {
  steps: PublicProcessRunnerStep[];
  brand: PublicAccessBrand;
  confirmationMessage: string;
  publicAccess: {
    allowedStepInstanceIds: number[];
    entrySource: string;
    expiresAt: string;
  };
};
