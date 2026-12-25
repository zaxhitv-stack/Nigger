export const TICKET_SUBJECT_MAX_LENGTH = 200;
export const TICKET_MESSAGE_MAX_LENGTH = 2000;
export const TICKET_MAX_IMAGES = 3;
export const TICKET_MAX_IMAGE_BYTES = Math.floor(2.5 * 1024 * 1024);
export const TICKET_RATE_LIMIT_PER_24H = 5;

export const ALLOWED_TICKET_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export const TICKET_ISSUE_TYPES = [
  'Other',
  'Dead / Invalid Card',
  'Deposit Issue',
  'Order / Delivery Issue',
  'Account / Security',
] as const;

export const TICKET_PURCHASE_TYPES = [
  'Card Order',
  'Log Order',
  'Deposit',
  'None',
] as const;

export type TicketIssueType = (typeof TICKET_ISSUE_TYPES)[number];
export type TicketPurchaseType = (typeof TICKET_PURCHASE_TYPES)[number];
export type TicketStatus = 'open' | 'closed';
export type TicketMessageRole = 'user' | 'system' | 'admin';

export interface SupportTicket {
  id: string;
  ownerId: string;
  subject: string;
  issueType: TicketIssueType;
  relatedPurchase: TicketPurchaseType;
  orderRef: string;
  status: TicketStatus;
  messageCount: number;
  proofNames: string[];
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
}

export interface SupportTicketMessage {
  id: string;
  ownerId: string;
  senderRole: TicketMessageRole;
  body: string;
  createdAt: string;
}

export interface ProofImageAttachment {
  name: string;
  size: number;
  type: string;
  previewUrl: string;
}

export function validateTicketSubmission(input: {
  subject: string;
  message: string;
}): { valid: true } | { valid: false; message: string } {
  const subject = input.subject.trim();
  const message = input.message.trim();

  if (!subject) {
    return { valid: false, message: 'Subject is required.' };
  }
  if (subject.length > TICKET_SUBJECT_MAX_LENGTH) {
    return {
      valid: false,
      message: `Subject must be at most ${TICKET_SUBJECT_MAX_LENGTH} characters.`,
    };
  }
  if (!message) {
    return { valid: false, message: 'Message is required.' };
  }
  if (message.length > TICKET_MESSAGE_MAX_LENGTH) {
    return {
      valid: false,
      message: `Message must be at most ${TICKET_MESSAGE_MAX_LENGTH} characters.`,
    };
  }
  return { valid: true };
}

export function validateProofFile(file: {
  name: string;
  size: number;
  type: string;
}): { valid: true } | { valid: false; message: string } {
  if (
    !ALLOWED_TICKET_IMAGE_TYPES.includes(
      file.type as (typeof ALLOWED_TICKET_IMAGE_TYPES)[number]
    )
  ) {
    return {
      valid: false,
      message: `${file.name}: Only JPEG, PNG, WEBP, or GIF images are allowed.`,
    };
  }
  if (file.size > TICKET_MAX_IMAGE_BYTES) {
    return {
      valid: false,
      message: `${file.name}: Image exceeds the ~2.5MB limit.`,
    };
  }
  return { valid: true };
}

export function countRecentTickets(
  tickets: Pick<SupportTicket, 'createdAt'>[],
  nowMs: number = Date.now()
): number {
  const cutoff = nowMs - 24 * 60 * 60 * 1000;
  let count = 0;
  for (const ticket of tickets) {
    const ts = Date.parse(ticket.createdAt);
    if (Number.isFinite(ts) && ts >= cutoff) {
      count += 1;
    }
  }
  return count;
}

export function filterAndSortTickets(
  tickets: SupportTicket[],
  statusFilter: 'all' | TicketStatus
): SupportTicket[] {
  return tickets
    .filter((ticket) => statusFilter === 'all' || ticket.status === statusFilter)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}
