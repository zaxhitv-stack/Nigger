export type PartnerRole = 'seller' | 'reseller';
export type ApplicationStatus = 'pending' | 'approved' | 'rejected';
export type PartnerMessageRole = 'user' | 'admin';

export const PARTNER_APPLICATION_MESSAGE_MAX_LENGTH = 1000;
export const PARTNER_CHAT_MESSAGE_MAX_LENGTH = 2000;
export const PARTNER_CHAT_MAX_IMAGES = 3;
export const PARTNER_CHAT_MAX_IMAGE_BYTES = Math.floor(2.5 * 1024 * 1024);

export const ALLOWED_PARTNER_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export interface PartnerApplication {
  id: string;
  ownerId: string;
  role: PartnerRole;
  status: ApplicationStatus;
  message: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PartnerApplicationMessage {
  id: string;
  ownerId: string;
  senderRole: PartnerMessageRole;
  body: string;
  attachmentNames: string[];
  createdAt: string;
}

export interface RoleEligibility {
  allowed: boolean;
  statusLabel: string;
  blockedReason?: string;
}

export function validateApplicationMessage(
  rawMessage: string
): { valid: true; normalized: string } | { valid: false; message: string } {
  const normalized = rawMessage.trim();
  if (normalized.length > PARTNER_APPLICATION_MESSAGE_MAX_LENGTH) {
    return {
      valid: false,
      message: `Message must be at most ${PARTNER_APPLICATION_MESSAGE_MAX_LENGTH} characters.`,
    };
  }
  return { valid: true, normalized };
}

export function validatePartnerChatMessage(input: {
  body: string;
  attachmentNames: string[];
}): { valid: true } | { valid: false; message: string } {
  const body = input.body.trim();
  if (!body && input.attachmentNames.length === 0) {
    return {
      valid: false,
      message: 'Enter a message or attach an image before sending.',
    };
  }
  if (body.length > PARTNER_CHAT_MESSAGE_MAX_LENGTH) {
    return {
      valid: false,
      message: `Message must be at most ${PARTNER_CHAT_MESSAGE_MAX_LENGTH} characters.`,
    };
  }
  if (input.attachmentNames.length > PARTNER_CHAT_MAX_IMAGES) {
    return {
      valid: false,
      message: `You can attach up to ${PARTNER_CHAT_MAX_IMAGES} images per message.`,
    };
  }
  return { valid: true };
}

export function validatePartnerImageFile(file: {
  name: string;
  size: number;
  type: string;
}): { valid: true } | { valid: false; message: string } {
  if (
    !ALLOWED_PARTNER_IMAGE_TYPES.includes(
      file.type as (typeof ALLOWED_PARTNER_IMAGE_TYPES)[number]
    )
  ) {
    return {
      valid: false,
      message: `${file.name}: Only JPEG, PNG, WEBP, or GIF images are allowed.`,
    };
  }
  if (file.size > PARTNER_CHAT_MAX_IMAGE_BYTES) {
    return {
      valid: false,
      message: `${file.name}: Image exceeds the ~2.5MB limit.`,
    };
  }
  return { valid: true };
}

export function sortApplicationsNewestFirst(
  applications: PartnerApplication[]
): PartnerApplication[] {
  return [...applications].sort((a, b) => {
    const diff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
    if (Number.isFinite(diff) && diff !== 0) {
      return diff;
    }
    return b.id.localeCompare(a.id);
  });
}

export function getRoleEligibility(
  applications: PartnerApplication[],
  role: PartnerRole
): RoleEligibility {
  const roleApps = sortApplicationsNewestFirst(
    applications.filter((app) => app.role === role)
  );

  if (roleApps.some((app) => app.status === 'approved')) {
    return {
      allowed: false,
      statusLabel: role === 'seller' ? 'Approved seller' : 'Approved reseller',
      blockedReason: `Your ${role} role is already approved.`,
    };
  }

  const latest = roleApps[0];
  if (!latest) {
    return {
      allowed: true,
      statusLabel: role === 'seller' ? 'Not a seller yet' : 'Not a reseller yet',
    };
  }

  if (latest.status === 'pending') {
    return {
      allowed: false,
      statusLabel: 'Pending review',
      blockedReason:
        'A pending application blocks a second apply of the same type.',
    };
  }

  return {
    allowed: true,
    statusLabel: 'Rejected (you can re-apply)',
  };
}
