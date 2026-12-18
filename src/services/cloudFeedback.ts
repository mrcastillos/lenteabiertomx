export type CloudFeedbackType = 'success' | 'error' | 'warning';

export interface CloudFeedbackEvent {
  id: string;
  type: CloudFeedbackType;
  title: string;
  message: string;
  durationMs?: number;
  allowRetryLogs?: boolean;
  requireGoogleAuth?: boolean;
}

type Listener = (event: CloudFeedbackEvent) => void;

const listeners = new Set<Listener>();

export function subscribeToCloudFeedback(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitCloudStatus(
  payload: Omit<CloudFeedbackEvent, 'id'>
): void {
  const event: CloudFeedbackEvent = {
    ...payload,
    id: `cloud-fb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  };
  listeners.forEach((listener) => {
    try {
      listener(event);
    } catch (err) {
      console.error('Error in cloud feedback listener:', err);
    }
  });
}

function parseStructuredFirestoreError(
  raw: string
): { error?: string; authInfo?: { userId?: string | null; email?: string | null } } | null {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed;
    }
  } catch {}
  return null;
}

export function isFirestorePermissionAuthMissing(err: unknown): boolean {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : String(err || '');
  const lower = raw.toLowerCase();
  const isPerm =
    lower.includes('permission_denied') ||
    lower.includes('permission-denied') ||
    lower.includes('missing or insufficient permissions');
  if (!isPerm) return false;
  const parsed = parseStructuredFirestoreError(raw);
  return !parsed?.authInfo?.userId;
}

export function isQuotaExceededError(err: unknown): boolean {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : String(err || '');
  const lower = raw.toLowerCase();
  return (
    lower.includes('resource_exhausted') ||
    lower.includes('resource-exhausted') ||
    lower.includes('quota')
  );
}

export function formatFirestoreErrorReason(err: unknown): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : String(err || 'Error desconocido');

  const lower = raw.toLowerCase();
  if (isQuotaExceededError(err)) {
    return 'Se alcanzó el límite de cuota gratuita diaria de Firestore (50,000 unidades de lectura/día). Se restablece automáticamente a la medianoche hora del Pacífico (~02:00 AM CDMX).';
  }
  if (lower.includes('offline') || lower.includes('unavailable') || lower.includes('network')) {
    return 'Sin conexión o Firestore temporalmente inaccesible.';
  }
  if (lower.includes('exceeds the maximum allowed size') || lower.includes('1048576')) {
    return 'El documento supera el límite máximo de 1 MB por registro en Firestore.';
  }

  const parsed = parseStructuredFirestoreError(raw);
  const innerLower = String(parsed?.error || raw).toLowerCase();
  if (
    innerLower.includes('permission_denied') ||
    innerLower.includes('permission-denied') ||
    innerLower.includes('missing or insufficient permissions')
  ) {
    if (!parsed?.authInfo?.userId) {
      return 'Tu sesión de Google (Firebase Auth) no está conectada en este navegador. Presiona "Autorizar con Google" para guardar tus cambios en Firestore.';
    }
    if (parsed.authInfo?.email) {
      return `Permiso denegado en Firestore para ${parsed.authInfo.email}. Verifica que coincida con el correo del estudio o Super Admin, o que la galería cumpla el formato requerido.`;
    }
    return 'Permiso denegado por las reglas de seguridad de Firestore (verifica tu sesión de Google o los campos requeridos).';
  }

  if (parsed && typeof parsed.error === 'string') {
    return parsed.error;
  }

  return raw.length > 180 ? `${raw.slice(0, 177)}...` : raw;
}
