// The local receipt journal: every transaction this browser signed, kept in localStorage.
import { emit } from './state.js';

export const JOURNAL_KEY = 'kult-fuse-predict-journal-v1';
const LIMIT = 100;

export function journal() {
  try {
    const items = JSON.parse(localStorage.getItem(JOURNAL_KEY));
    return Array.isArray(items) ? items : [];
  } catch { return []; }
}

function save(items) {
  localStorage.setItem(JOURNAL_KEY, JSON.stringify(items.slice(0, LIMIT)));
  emit('journal');
}

export const writeJournal = entry => save([entry, ...journal()]);

export const updateJournal = (signature, changes) =>
  save(journal().map(row => (row.signature === signature ? { ...row, ...changes } : row)));

const PENDING = new Set(['SUBMITTED', 'PENDING', 'CONFIRMED', 'SUBMITTED_AWAITING_CONFIRMATION',
  'ONCHAIN_CONFIRMED_PENDING_INDEPENDENT_CHECK', 'PENDING_INDEPENDENT_VERIFICATION']);

/** A buy or sell that has not reached a final state. LP, vault and claim rows carry a `kind`. */
export const isPendingSwap = entry => !entry.kind && PENDING.has(entry.status);

export const hasPendingSwap = wallet => journal().some(row => row.wallet === wallet && isPendingSwap(row));

export const RECEIPT_LABELS = {
  SUBMITTED: 'Submitted', CONFIRMED: 'Confirmed · awaiting finality', FINALIZED: 'Finalized · verified',
  FAILED: 'Failed onchain', EXPIRED: 'Expired', UNAVAILABLE: 'Unavailable', VERIFICATION_REJECTED: 'Unverified',
  INDEPENDENTLY_VERIFIED: 'Legacy · confirmed', ONCHAIN_CONFIRMED_NOT_SWAP: 'Confirmed · vault activity',
  ONCHAIN_CONFIRMED_NOT_COUNTED_AS_TRADE: 'Confirmed · settlement or LP',
};

export const FAILED_STATES = new Set(['FAILED', 'EXPIRED', 'VERIFICATION_REJECTED', 'UNAVAILABLE']);
