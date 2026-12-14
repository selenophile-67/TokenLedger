import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../../firebase-applet-config.json';
import type { CostOptimizationReport, WorkloadInput } from '../../types/optimizer';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: null,
      email: null,
      emailVerified: null,
      isAnonymous: true,
      tenantId: null,
      providerInfo: [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  testConnection();
}

export interface StoredPublicReport {
  id: string;
  title: string;
  catalogVersion: string;
  routingSimplePct: number;
  originalMonthlySpend: number;
  optimizedMonthlySpend: number;
  monthlySavings: number;
  annualSavings: number;
  savingsPercentage: number;
  committedCapacityMonthlySavings: number;
  workloads: WorkloadInput[];
  reportPayload: CostOptimizationReport;
  createdAtIso?: string;
}

export function generateSecureId(prefix: string): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let suffix = '';
  const arr = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
    for (let i = 0; i < arr.length; i++) {
      suffix += chars[arr[i] % chars.length];
    }
  } else {
    suffix = Math.random().toString(36).slice(2, 14);
  }
  return `${prefix}_${suffix}`;
}

// Strip undefined properties recursively before Firestore writes
function sanitizeForFirestore<T>(obj: T): T {
  if (Array.isArray(obj)) {
    return obj.map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (obj !== null && typeof obj === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = sanitizeForFirestore(v);
      }
    }
    return out as T;
  }
  return obj;
}

export async function savePublicReport(
  reportId: string,
  title: string,
  workloads: WorkloadInput[],
  report: CostOptimizationReport
): Promise<void> {
  const path = `public_reports/${reportId}`;
  try {
    const payload = sanitizeForFirestore({
      id: reportId,
      title: title.slice(0, 140),
      catalogVersion: report.catalogVersion.slice(0, 40),
      routingSimplePct: report.options.routingSimplePct,
      originalMonthlySpend: report.originalMonthlySpend,
      optimizedMonthlySpend: report.optimizedMonthlySpend,
      monthlySavings: report.monthlySavings,
      annualSavings: report.annualSavings,
      savingsPercentage: report.savingsPercentage,
      committedCapacityMonthlySavings: report.committedCapacityMonthlySavings,
      workloads: workloads.slice(0, 20),
      reportPayload: report,
      createdAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'public_reports', reportId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadPublicReport(
  reportId: string
): Promise<StoredPublicReport | null> {
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(reportId)) {
    return null;
  }
  const path = `public_reports/${reportId}`;
  try {
    const snap = await getDoc(doc(db, 'public_reports', reportId));
    if (!snap.exists()) {
      return null;
    }
    const data = snap.data();
    return {
      id: String(data.id),
      title: String(data.title),
      catalogVersion: String(data.catalogVersion),
      routingSimplePct: Number(data.routingSimplePct ?? 70),
      originalMonthlySpend: Number(data.originalMonthlySpend ?? 0),
      optimizedMonthlySpend: Number(data.optimizedMonthlySpend ?? 0),
      monthlySavings: Number(data.monthlySavings ?? 0),
      annualSavings: Number(data.annualSavings ?? 0),
      savingsPercentage: Number(data.savingsPercentage ?? 0),
      committedCapacityMonthlySavings: Number(data.committedCapacityMonthlySavings ?? 0),
      workloads: (data.workloads as WorkloadInput[]) ?? [],
      reportPayload: data.reportPayload as CostOptimizationReport,
      createdAtIso: data.reportPayload?.generatedAtIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface LeadSubmissionInput {
  reportId: string;
  email: string;
  companyName?: string;
  jobRole?: string;
  spendingBand?: string;
  priceAlertsOptIn: boolean;
  consultationRequested: boolean;
  consentAccepted: boolean;
}

export async function saveLeadSubmission(
  leadId: string,
  input: LeadSubmissionInput
): Promise<void> {
  const path = `leads/${leadId}`;
  try {
    const docData: Record<string, unknown> = {
      id: leadId,
      reportId: input.reportId,
      email: input.email.trim().slice(0, 254),
      priceAlertsOptIn: input.priceAlertsOptIn,
      consultationRequested: input.consultationRequested,
      consentAccepted: input.consentAccepted,
      createdAt: serverTimestamp(),
    };
    if (input.companyName?.trim()) {
      docData.companyName = input.companyName.trim().slice(0, 120);
    }
    if (input.jobRole?.trim()) {
      docData.jobRole = input.jobRole.trim().slice(0, 100);
    }
    if (input.spendingBand?.trim()) {
      docData.spendingBand = input.spendingBand.trim().slice(0, 60);
    }
    await setDoc(doc(db, 'leads', leadId), docData);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
