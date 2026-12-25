import { revalidateParsedCardDraft, type ParsedCardDraft } from './cardParser';

export interface BinMetadata {
  bin: string;
  brand: string;
  type: string;
  level: string;
  issuer: string;
  country: string;
  source: 'handyapi' | 'binlist';
}

const clientBinCache = new Map<string, BinMetadata>();

export async function fetchBinMetadataBatch(
  bins: string[]
): Promise<Record<string, BinMetadata>> {
  const results: Record<string, BinMetadata> = {};
  const missing: string[] = [];
  const seen = new Set<string>();

  for (const raw of bins) {
    const clean = raw.replace(/\D/g, '').slice(0, 8);
    if (!/^\d{6,8}$/.test(clean) || seen.has(clean)) continue;
    seen.add(clean);
    const cached = clientBinCache.get(clean);
    if (cached) {
      results[clean] = cached;
    } else {
      missing.push(clean);
    }
  }

  if (missing.length === 0) {
    return results;
  }

  const { auth } = await import('./firebase');
  const fbUser = auth.currentUser;
  if (!fbUser) {
    return results;
  }

  let token = '';
  try {
    token = await fbUser.getIdToken();
  } catch {
    return results;
  }

  const chunkSize = 40;
  for (let i = 0; i < missing.length; i += chunkSize) {
    const chunk = missing.slice(i, i + chunkSize);
    try {
      const res = await fetch('/api/bin/lookup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ bins: chunk }),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        results?: Record<string, BinMetadata>;
      };
      if (data?.results && typeof data.results === 'object') {
        for (const [bin, info] of Object.entries(data.results)) {
          if (info && typeof info === 'object') {
            clientBinCache.set(bin, info);
            results[bin] = info;
          }
        }
      }
    } catch {
      // Keep partial results
    }
  }

  return results;
}

export function applyBinMetadataToDraft(
  draft: ParsedCardDraft,
  meta: BinMetadata | undefined
): ParsedCardDraft {
  if (!meta) return draft;
  const exp = draft.explicitFields;

  const nextBrand =
    !exp?.brand && meta.brand ? meta.brand.toUpperCase().slice(0, 40) : draft.brand;
  const nextType =
    !exp?.type && meta.type ? meta.type.toUpperCase().slice(0, 40) : draft.type;
  const nextLevel =
    !exp?.level && meta.level ? meta.level.toUpperCase().slice(0, 60) : draft.level;
  const nextIssuer =
    !exp?.issuer && meta.issuer ? meta.issuer.trim().slice(0, 160) : draft.issuer;
  const nextCountry =
    !exp?.country && meta.country
      ? meta.country.toUpperCase().slice(0, 40)
      : draft.country;

  return revalidateParsedCardDraft({
    ...draft,
    brand: nextBrand,
    type: nextType,
    level: nextLevel,
    issuer: nextIssuer,
    country: nextCountry,
  });
}
