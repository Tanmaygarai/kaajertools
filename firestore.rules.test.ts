/**
 * Phase 0 TDD Security Rules Verification Spec
 * Verifies the "Dirty Dozen" adversarial payloads against firestore.rules.
 * Intended to run with @firebase/rules-unit-testing + Firebase Emulator Suite.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid?: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unverified admin email spoof on siteConfig',
    collectionPath: 'siteConfig/main',
    operation: 'update',
    auth: { uid: 'spoof-uid', email: 'quicktakeiqchannel@gmail.com', email_verified: false },
    payload: { tickerText: 'Hacked', updatedBy: 'spoof-uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Public user attempting to list PII submissions',
    collectionPath: 'submissions',
    operation: 'list',
    auth: { uid: 'visitor-1', email: 'visitor@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Non-admin attempting self-promotion in admins collection',
    collectionPath: 'admins/visitor-1',
    operation: 'create',
    auth: { uid: 'visitor-1', email: 'visitor@example.com', email_verified: true },
    payload: { uid: 'visitor-1', email: 'visitor@example.com', role: 'superadmin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow ghost field injection on submission create',
    collectionPath: 'submissions/sub-ghost',
    operation: 'create',
    auth: null,
    payload: {
      type: 'contact',
      name: 'User',
      email: 'u@example.com',
      message: 'Hello',
      searchQuery: '',
      status: 'new',
      adminNote: '',
      isVerified: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Status shortcutting on submission create',
    collectionPath: 'submissions/sub-status',
    operation: 'create',
    auth: null,
    payload: {
      type: 'contact',
      name: 'User',
      email: 'u@example.com',
      message: 'Hello',
      searchQuery: '',
      status: 'resolved',
      adminNote: '',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Non-empty adminNote spoofing on submission create',
    collectionPath: 'submissions/sub-note',
    operation: 'create',
    auth: null,
    payload: {
      type: 'tool-suggestion',
      name: '',
      email: '',
      message: 'Need tool',
      searchQuery: 'gst',
      status: 'new',
      adminNote: 'Pre-approved',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Client-forged timestamp on submission create',
    collectionPath: 'submissions/sub-time',
    operation: 'create',
    auth: null,
    payload: {
      type: 'contact',
      name: 'User',
      email: 'u@example.com',
      message: 'Hello',
      searchQuery: '',
      status: 'new',
      adminNote: '',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Oversized 5000-char message poisoning on submission',
    collectionPath: 'submissions/sub-big',
    operation: 'create',
    auth: null,
    payload: {
      type: 'contact',
      name: 'User',
      email: 'u@example.com',
      message: 'A'.repeat(5000),
      searchQuery: '',
      status: 'new',
      adminNote: '',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Path ID poisoning on toolOverrides',
    collectionPath: `toolOverrides/${'x'.repeat(200)}`,
    operation: 'create',
    auth: { uid: 'admin-1', email: 'quicktakeiqchannel@gmail.com', email_verified: true },
    payload: { toolId: 'x'.repeat(200), enabled: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Unpublished blog scraping without published == true filter',
    collectionPath: 'blogPosts',
    operation: 'list',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Mutation of immutable createdAt on blogPosts update',
    collectionPath: 'blogPosts/browser-pdf-guide',
    operation: 'update',
    auth: { uid: 'admin-1', email: 'quicktakeiqchannel@gmail.com', email_verified: true },
    payload: { createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Empty or unbounded steps list on blogPosts create',
    collectionPath: 'blogPosts/bad-steps',
    operation: 'create',
    auth: { uid: 'admin-1', email: 'quicktakeiqchannel@gmail.com', email_verified: true },
    payload: { id: 'bad-steps', steps: [] },
    expected: 'PERMISSION_DENIED',
  },
];
