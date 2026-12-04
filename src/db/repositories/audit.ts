import { generateUuid } from '@/lib/uuid';
import { nowIso } from '@/lib/time';

export interface CreateAuditFields {
  id: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: null;
  isSynced: false;
}

export interface UpdateAuditFields {
  updatedAt: string;
  isSynced: false;
}

export interface SoftDeleteAuditFields {
  deletedAt: string;
  updatedAt: string;
  isSynced: false;
}

export function createAuditFields(nowMs?: number): CreateAuditFields {
  const ts = nowIso(nowMs);
  return {
    id: generateUuid(),
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null,
    isSynced: false,
  };
}

export function updateAuditFields(nowMs?: number): UpdateAuditFields {
  return {
    updatedAt: nowIso(nowMs),
    isSynced: false,
  };
}

export function softDeleteAuditFields(nowMs?: number): SoftDeleteAuditFields {
  const ts = nowIso(nowMs);
  return {
    deletedAt: ts,
    updatedAt: ts,
    isSynced: false,
  };
}
