import { getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const GMAIL_SCOPES = [
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.readonly',
];

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of GMAIL_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'select_account' });

// Strictly in JS memory (never localStorage or sessionStorage)
let cachedAccessToken: string | null = null;
let cachedGmailEmail: string | null = null;
let isSigningIn = false;

export interface GmailConnectionState {
  connected: boolean;
  email: string | null;
}

export function initGmailAuth(
  onAuthChange?: (state: GmailConnectionState, user: User | null) => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      cachedGmailEmail = user.email || cachedGmailEmail;
      onAuthChange?.({ connected: true, email: cachedGmailEmail }, user);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      cachedGmailEmail = null;
      onAuthChange?.({ connected: false, email: null }, null);
    }
  });
}

export async function connectGmailAccount(): Promise<{
  email: string;
  displayName: string;
  accessToken: string;
}> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Unable to obtain a Gmail access token from Google Sign-In.');
    }
    cachedAccessToken = credential.accessToken;
    cachedGmailEmail = (result.user.email || '').trim().toLowerCase();
    return {
      email: cachedGmailEmail,
      displayName: (result.user.displayName || '').trim(),
      accessToken: cachedAccessToken,
    };
  } finally {
    isSigningIn = false;
  }
}

export async function disconnectGmailAccount(): Promise<void> {
  cachedAccessToken = null;
  cachedGmailEmail = null;
  try {
    await auth.signOut();
  } catch {
    // Ignore sign-out errors if session already expired
  }
}

export function getGmailAccessToken(): string | null {
  return cachedAccessToken;
}

export function getConnectedGmailEmail(): string | null {
  return cachedGmailEmail;
}

function decodeBase64UrlUtf8(data?: string): string {
  if (!data) return '';
  try {
    const base64 = data.replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4));
    const binary = atob(`${base64}${pad}`);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

interface GmailMessagePart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailMessagePart[];
}

function extractTextFromPayload(part?: GmailMessagePart): string {
  if (!part) return '';
  const chunks: string[] = [];
  if (part.body?.data) {
    chunks.push(decodeBase64UrlUtf8(part.body.data));
  }
  if (Array.isArray(part.parts)) {
    for (const child of part.parts) {
      chunks.push(extractTextFromPayload(child));
    }
  }
  return chunks.join('\n');
}

export async function findVerificationLinkInGmail(
  accessToken: string,
  targetEmail?: string
): Promise<{ email: string; token: string; code?: string } | null> {
  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(
      '"UDSM Presence" verifyToken'
    )}&maxResults=5`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!listRes.ok) {
    if (listRes.status === 401 || listRes.status === 403) {
      cachedAccessToken = null;
      throw new Error('Gmail authorization expired. Please reconnect your Google account.');
    }
    throw new Error('Could not read messages from your Gmail inbox.');
  }

  const listJson = (await listRes.json()) as {
    messages?: Array<{ id: string }>;
  };
  const messages = listJson.messages || [];
  if (messages.length === 0) return null;

  const cleanTarget = (targetEmail || '').trim().toLowerCase();

  for (const msg of messages) {
    const detailRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
        msg.id
      )}?format=full`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (!detailRes.ok) continue;
    const detail = (await detailRes.json()) as {
      snippet?: string;
      payload?: GmailMessagePart;
    };
    const combinedText = `${detail.snippet || ''}\n${extractTextFromPayload(detail.payload)}`.replace(
      /&amp;/g,
      '&'
    );

    const urlMatch = combinedText.match(
      /[?&]verifyEmail=([^&\s"'<>]+)&verifyToken=([A-Za-z0-9_-]+)/
    );
    if (!urlMatch) continue;

    let decodedEmail = '';
    try {
      decodedEmail = decodeURIComponent(urlMatch[1]).trim().toLowerCase();
    } catch {
      decodedEmail = urlMatch[1].trim().toLowerCase();
    }
    const token = urlMatch[2].trim();
    if (cleanTarget && decodedEmail !== cleanTarget) continue;

    const codeMatch = combinedText.match(/\b(\d{6})\b/);
    return {
      email: decodedEmail,
      token,
      code: codeMatch?.[1],
    };
  }

  return null;
}
