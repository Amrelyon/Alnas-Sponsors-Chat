import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from '../firebase';
import {
  DEFAULT_SYSTEM_CONFIG,
  DEFAULT_SYSTEM_COUNTERS,
  MAX_LENGTHS,
  PRIMARY_ADMIN_EMAIL,
  type AdminDelegate,
  type AdminSettings,
  type BalancePurchase,
  type BlockedUser,
  type CardReport,
  type ChatMessage,
  type ChatScope,
  type PaymentCurrency,
  type SystemConfig,
  type SystemCounters,
  type UserWallet,
} from '../types';
import {
  clampString,
  generateRandomCode,
  hashPasswordSalted,
  sanitizeHttpUrl,
  sha256Hex,
  verifyPasswordSalted,
} from '../utils/security';
import { computeMessageDurationHours } from '../utils/sponsorship';

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function subscribeSystemConfig(
  onData: (config: SystemConfig) => void
): Unsubscribe {
  const path = 'system/config';
  return onSnapshot(
    doc(db, 'system', 'config'),
    (snap) => {
      if (snap.exists()) {
        onData({ ...DEFAULT_SYSTEM_CONFIG, ...(snap.data() as Partial<SystemConfig>) });
      } else {
        onData(DEFAULT_SYSTEM_CONFIG);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeSystemCounters(
  onData: (counters: SystemCounters) => void
): Unsubscribe {
  const path = 'system/counters';
  return onSnapshot(
    doc(db, 'system', 'counters'),
    (snap) => {
      if (snap.exists()) {
        onData({ ...DEFAULT_SYSTEM_COUNTERS, ...(snap.data() as Partial<SystemCounters>) });
      } else {
        onData(DEFAULT_SYSTEM_COUNTERS);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeMessages(
  onData: (messages: ChatMessage[]) => void
): Unsubscribe {
  const path = 'messages';
  const q = query(collection(db, 'messages'), orderBy('createdAt', 'desc'), limit(250));
  return onSnapshot(
    q,
    (snap) => {
      const list: ChatMessage[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ChatMessage, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeWallet(
  uid: string,
  onData: (wallet: UserWallet | null) => void
): Unsubscribe {
  const path = `wallets/${uid}`;
  return onSnapshot(
    doc(db, 'wallets', uid),
    (snap) => {
      if (snap.exists()) {
        onData(snap.data() as UserWallet);
      } else {
        onData(null);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeUserPurchases(
  uid: string,
  onData: (purchases: BalancePurchase[]) => void
): Unsubscribe {
  const path = 'balance_purchases';
  const q = query(
    collection(db, 'balance_purchases'),
    where('uid', '==', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<BalancePurchase, 'id'>),
      }));
      items.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function ensureUserWallet(user: User): Promise<void> {
  const path = `wallets/${user.uid}`;
  const walletRef = doc(db, 'wallets', user.uid);
  try {
    const snap = await getDoc(walletRef);
    const now = Date.now();
    if (!snap.exists()) {
      const defaultName = clampString(
        user.displayName || user.email?.split('@')[0] || 'Participant',
        MAX_LENGTHS.authorName
      );
      const avatar = clampString(sanitizeHttpUrl(user.photoURL), MAX_LENGTHS.authorAvatarUrl);
      await setDoc(walletRef, {
        uid: user.uid,
        username: defaultName,
        avatarUrl: avatar,
        aliradaBalance: 0,
        aliradaTotalBought: 0,
        aliradaMessageQuota: 0,
        aliradaExpiresAt: null,
        paypalBalance: 0,
        paypalTotalBought: 0,
        paypalMessageQuota: 0,
        paypalExpiresAt: null,
        freeMessageQuotaRemaining: 5,
        freeQuotaResetAt: Timestamp.fromMillis(now + 86400_000),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data() as UserWallet;
      if (existing.freeQuotaResetAt && existing.freeQuotaResetAt.toMillis() <= now) {
        await updateDoc(walletRef, {
          freeMessageQuotaRemaining: 5,
          freeQuotaResetAt: Timestamp.fromMillis(now + 86400_000),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  username: string,
  avatarUrl: string
): Promise<void> {
  const path = `wallets/${uid}`;
  const cleanName = clampString(username, MAX_LENGTHS.authorName) || 'Participant';
  const cleanAvatar = sanitizeHttpUrl(avatarUrl) || '';
  try {
    await updateDoc(doc(db, 'wallets', uid), {
      username: cleanName,
      avatarUrl: cleanAvatar,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function checkIsAdminUser(email: string | null | undefined): Promise<boolean> {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  if (normalized === PRIMARY_ADMIN_EMAIL) return true;
  const path = `admin_delegates/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'admin_delegates', normalized));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function checkMyBlockStatus(
  email: string | null | undefined,
  currentCycle: number
): Promise<BlockedUser | null> {
  if (!email) return null;
  const normalized = email.trim().toLowerCase();
  const path = `blocked_users/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'blocked_users', normalized));
    if (!snap.exists()) return null;
    const data = snap.data() as Omit<BlockedUser, 'id'>;
    if (data.blockedUntilCycle >= currentCycle) {
      return { id: snap.id, ...data };
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface PostMessageInput {
  user: User;
  wallet: UserWallet;
  scope: ChatScope;
  country?: string;
  city?: string;
  text?: string;
  imageUrl?: string;
  videoUrl?: string;
  documentUrl?: string;
  documentName?: string;
  linkUrl?: string;
  linkLabel?: string;
  paymentCurrency: PaymentCurrency;
  amountPaid: number;
}

export async function postChatMessage(input: PostMessageInput): Promise<string> {
  const cleanText = clampString(input.text, MAX_LENGTHS.text);
  const cleanImage = sanitizeHttpUrl(input.imageUrl);
  const cleanVideo = sanitizeHttpUrl(input.videoUrl);
  const cleanDoc = sanitizeHttpUrl(input.documentUrl);
  const cleanDocName = clampString(input.documentName, MAX_LENGTHS.documentName);
  const cleanLink = sanitizeHttpUrl(input.linkUrl);
  const cleanLinkLabel = clampString(input.linkLabel, MAX_LENGTHS.linkLabel);

  if (!cleanText && !cleanImage && !cleanVideo && !cleanDoc && !cleanLink) {
    throw new Error('Include at least text, image, video, document, or link before sending.');
  }

  const cleanCountry =
    input.scope === 'country' || input.scope === 'city'
      ? clampString(input.country, MAX_LENGTHS.country)
      : '';
  const cleanCity =
    input.scope === 'city' ? clampString(input.city, MAX_LENGTHS.city) : '';

  if (input.scope === 'country' && !cleanCountry) {
    throw new Error('Please specify a country for Country-scoped messages.');
  }
  if (input.scope === 'city' && (!cleanCountry || !cleanCity)) {
    throw new Error('Please specify both country and city for City-scoped messages.');
  }

  // Locate oldest message first in case capacity recycling is needed
  let oldestCandidateId: string | null = null;
  try {
    const oldestSnap = await getDocs(
      query(collection(db, 'messages'), orderBy('createdAt', 'asc'), limit(1))
    );
    if (!oldestSnap.empty) {
      oldestCandidateId = oldestSnap.docs[0].id;
    }
  } catch {
    oldestCandidateId = null;
  }

  const newMessageId = makeDocId('msg');
  const messageRef = doc(db, 'messages', newMessageId);
  const countersRef = doc(db, 'system', 'counters');
  const configRef = doc(db, 'system', 'config');
  const walletRef = doc(db, 'wallets', input.user.uid);

  try {
    await runTransaction(db, async (tx) => {
      const [configSnap, countersSnap, walletSnap] = await Promise.all([
        tx.get(configRef),
        tx.get(countersRef),
        tx.get(walletRef),
      ]);

      const config: SystemConfig = configSnap.exists()
        ? { ...DEFAULT_SYSTEM_CONFIG, ...(configSnap.data() as Partial<SystemConfig>) }
        : DEFAULT_SYSTEM_CONFIG;

      const counters: SystemCounters = countersSnap.exists()
        ? { ...DEFAULT_SYSTEM_COUNTERS, ...(countersSnap.data() as Partial<SystemCounters>) }
        : DEFAULT_SYSTEM_COUNTERS;

      if (!walletSnap.exists()) {
        throw new Error('User wallet not initialized. Please wait a moment and try again.');
      }
      const wallet = walletSnap.data() as UserWallet;
      const nowMs = Date.now();

      const isSponsored = input.paymentCurrency !== 'free' && input.amountPaid > 0;
      const actualCurrency: PaymentCurrency = isSponsored ? input.paymentCurrency : 'free';
      const actualAmount = isSponsored ? Number(input.amountPaid.toFixed(2)) : 0;

      // Verify & deduct quota/balance
      let nextAliradaBal = wallet.aliradaBalance;
      let nextAliradaQuota = wallet.aliradaMessageQuota;
      let nextPaypalBal = wallet.paypalBalance;
      let nextPaypalQuota = wallet.paypalMessageQuota;
      let nextFreeQuota = wallet.freeMessageQuotaRemaining;

      if (actualCurrency === 'free') {
        if (nextFreeQuota < 1) {
          throw new Error(
            'Free message quota reached for this cycle. Purchase a sponsorship balance or wait for reset.'
          );
        }
        nextFreeQuota -= 1;
      } else if (actualCurrency === 'alirada') {
        if (!wallet.aliradaExpiresAt || wallet.aliradaExpiresAt.toMillis() <= nowMs) {
          throw new Error('Your Alirada sponsorship balance has expired. Please purchase a new balance.');
        }
        if (nextAliradaQuota < 1) {
          throw new Error('Your Alirada message quota has run out. Please top up.');
        }
        if (nextAliradaBal < actualAmount) {
          throw new Error('Insufficient Alirada balance (pts).');
        }
        nextAliradaBal = Number((nextAliradaBal - actualAmount).toFixed(2));
        nextAliradaQuota -= 1;
      } else {
        if (!wallet.paypalExpiresAt || wallet.paypalExpiresAt.toMillis() <= nowMs) {
          throw new Error('Your PayPal sponsorship balance has expired. Please purchase a new balance.');
        }
        if (nextPaypalQuota < 1) {
          throw new Error('Your PayPal message quota has run out. Please top up.');
        }
        if (nextPaypalBal < actualAmount) {
          throw new Error('Insufficient PayPal balance (USD).');
        }
        nextPaypalBal = Number((nextPaypalBal - actualAmount).toFixed(2));
        nextPaypalQuota -= 1;
      }

      // Capacity recycling check
      const needsRecycle = counters.storedCount >= config.maxCapacity;
      if (needsRecycle && oldestCandidateId) {
        const oldestRef = doc(db, 'messages', oldestCandidateId);
        const oldestCheck = await tx.get(oldestRef);
        if (oldestCheck.exists()) {
          tx.delete(oldestRef);
        }
      }

      const newTotalWrites = counters.totalWrites + 1;
      const newStoredCount = needsRecycle
        ? config.maxCapacity
        : Math.min(config.maxCapacity, counters.storedCount + 1);
      const shouldAdvanceCycle =
        newTotalWrites > 1 && (newTotalWrites - 1) % config.maxCapacity === 0;
      const nextCycle = shouldAdvanceCycle ? counters.recycleCycle + 1 : counters.recycleCycle;
      const capacitySlot = ((newTotalWrites - 1) % config.maxCapacity) + 1;

      const durationHours = computeMessageDurationHours(actualCurrency, actualAmount, config);
      const expiresAt = Timestamp.fromMillis(nowMs + Math.round(durationHours * 3600 * 1000));

      const messagePayload: Record<string, unknown> = {
        authorUid: input.user.uid,
        authorName: clampString(wallet.username, MAX_LENGTHS.authorName) || 'Participant',
        scope: input.scope,
        isSponsored,
        paymentCurrency: actualCurrency,
        amountPaid: actualAmount,
        durationHours,
        capacitySlot,
        capacityLimit: config.maxCapacity,
        cycleNumber: nextCycle,
        expiresAt,
        createdAt: serverTimestamp(),
      };

      if (wallet.avatarUrl) messagePayload.authorAvatarUrl = clampString(wallet.avatarUrl, MAX_LENGTHS.authorAvatarUrl);
      if (cleanCountry) messagePayload.country = cleanCountry;
      if (cleanCity) messagePayload.city = cleanCity;
      if (cleanText) messagePayload.text = cleanText;
      if (cleanImage) messagePayload.imageUrl = cleanImage;
      if (cleanVideo) messagePayload.videoUrl = cleanVideo;
      if (cleanDoc) messagePayload.documentUrl = cleanDoc;
      if (cleanDocName) messagePayload.documentName = cleanDocName;
      if (cleanLink) messagePayload.linkUrl = cleanLink;
      if (cleanLinkLabel) messagePayload.linkLabel = cleanLinkLabel;

      tx.set(messageRef, messagePayload);

      tx.update(walletRef, {
        aliradaBalance: nextAliradaBal,
        aliradaMessageQuota: nextAliradaQuota,
        paypalBalance: nextPaypalBal,
        paypalMessageQuota: nextPaypalQuota,
        freeMessageQuotaRemaining: nextFreeQuota,
        updatedAt: serverTimestamp(),
      });

      if (countersSnap.exists()) {
        tx.update(countersRef, {
          storedCount: newStoredCount,
          totalWrites: newTotalWrites,
          recycleCycle: nextCycle,
          lastMessageId: newMessageId,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(countersRef, {
          storedCount: 1,
          totalWrites: 1,
          totalPurchases: 0,
          recycleCycle: 1,
          totalAliradaBought: 0,
          totalPaypalBought: 0,
          lastMessageId: newMessageId,
          updatedAt: serverTimestamp(),
        });
      }
    });
    return newMessageId;
  } catch (error) {
    if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
      handleFirestoreError(error, OperationType.WRITE, 'messages');
    }
    throw error;
  }
}

export interface PurchaseInput {
  uid: string;
  provider: 'alirada' | 'paypal';
  amount: number;
  quantity: number;
  orderId: string;
}

export async function recordBalancePurchase(input: PurchaseInput): Promise<BalancePurchase> {
  const purchaseId = makeDocId('pur');
  const purchaseRef = doc(db, 'balance_purchases', purchaseId);
  const countersRef = doc(db, 'system', 'counters');
  const configRef = doc(db, 'system', 'config');
  const walletRef = doc(db, 'wallets', input.uid);

  const currency = input.provider === 'alirada' ? 'PTS' : 'USD';
  const cleanAmount = Number(Math.max(0.01, input.amount).toFixed(2));
  const cleanQty = Math.max(1, Math.round(input.quantity));
  const messageQuotaGranted =
    input.provider === 'alirada'
      ? cleanQty * 5
      : Math.max(1, Math.round(cleanAmount * 2));
  const nowMs = Date.now();
  const expiresAt = Timestamp.fromMillis(nowMs + 30 * 86400_000); // 30-day balance validity

  try {
    let createdRecord: BalancePurchase | null = null;
    await runTransaction(db, async (tx) => {
      const [configSnap, countersSnap, walletSnap] = await Promise.all([
        tx.get(configRef),
        tx.get(countersRef),
        tx.get(walletRef),
      ]);

      const config: SystemConfig = configSnap.exists()
        ? { ...DEFAULT_SYSTEM_CONFIG, ...(configSnap.data() as Partial<SystemConfig>) }
        : DEFAULT_SYSTEM_CONFIG;

      const counters: SystemCounters = countersSnap.exists()
        ? { ...DEFAULT_SYSTEM_COUNTERS, ...(countersSnap.data() as Partial<SystemCounters>) }
        : DEFAULT_SYSTEM_COUNTERS;

      if (!walletSnap.exists()) {
        throw new Error('Wallet not ready yet.');
      }
      const wallet = walletSnap.data() as UserWallet;

      const newTotalPurchases = counters.totalPurchases + 1;
      const capacityIndex = ((newTotalPurchases - 1) % config.maxCapacity) + 1;
      const nextAliradaGlobal =
        input.provider === 'alirada'
          ? Number((counters.totalAliradaBought + cleanAmount).toFixed(2))
          : counters.totalAliradaBought;
      const nextPaypalGlobal =
        input.provider === 'paypal'
          ? Number((counters.totalPaypalBought + cleanAmount).toFixed(2))
          : counters.totalPaypalBought;

      if (countersSnap.exists()) {
        tx.update(countersRef, {
          totalPurchases: newTotalPurchases,
          totalAliradaBought: nextAliradaGlobal,
          totalPaypalBought: nextPaypalGlobal,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(countersRef, {
          storedCount: 0,
          totalWrites: 0,
          totalPurchases: 1,
          recycleCycle: 1,
          totalAliradaBought: input.provider === 'alirada' ? cleanAmount : 0,
          totalPaypalBought: input.provider === 'paypal' ? cleanAmount : 0,
          updatedAt: serverTimestamp(),
        });
      }

      if (input.provider === 'alirada') {
        tx.update(walletRef, {
          aliradaBalance: Number((wallet.aliradaBalance + cleanAmount).toFixed(2)),
          aliradaTotalBought: Number((wallet.aliradaTotalBought + cleanAmount).toFixed(2)),
          aliradaMessageQuota: wallet.aliradaMessageQuota + messageQuotaGranted,
          aliradaExpiresAt: expiresAt,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(walletRef, {
          paypalBalance: Number((wallet.paypalBalance + cleanAmount).toFixed(2)),
          paypalTotalBought: Number((wallet.paypalTotalBought + cleanAmount).toFixed(2)),
          paypalMessageQuota: wallet.paypalMessageQuota + messageQuotaGranted,
          paypalExpiresAt: expiresAt,
          updatedAt: serverTimestamp(),
        });
      }

      const payload = {
        uid: input.uid,
        provider: input.provider,
        currency,
        amount: cleanAmount,
        quantity: cleanQty,
        messageQuotaGranted,
        orderId: clampString(input.orderId, 128) || makeDocId('ORD'),
        capacityIndex,
        capacityLimit: config.maxCapacity,
        cycleNumber: counters.recycleCycle,
        expiresAt,
        createdAt: serverTimestamp(),
      };
      tx.set(purchaseRef, payload);

      createdRecord = {
        id: purchaseId,
        uid: input.uid,
        provider: input.provider,
        currency,
        amount: cleanAmount,
        quantity: cleanQty,
        messageQuotaGranted,
        orderId: payload.orderId,
        capacityIndex,
        capacityLimit: config.maxCapacity,
        cycleNumber: counters.recycleCycle,
        expiresAt,
        createdAt: Timestamp.fromMillis(nowMs),
      };
    });

    if (!createdRecord) throw new Error('Failed to record purchase.');
    return createdRecord;
  } catch (error) {
    if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
      handleFirestoreError(error, OperationType.WRITE, 'balance_purchases');
    }
    throw error;
  }
}

export async function uploadMediaFile(
  uid: string,
  file: File,
  folder: 'images' | 'videos' | 'documents'
): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const storageRef = ref(storage, `alnas_uploads/${uid}/${folder}/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file);
  return getDownloadURL(storageRef);
}

export async function submitCardReport(
  message: ChatMessage,
  reporterUid: string,
  reason: string
): Promise<{ reportId: string; cardLink: string }> {
  const reportId = makeDocId('rep');
  const cardLink = `${window.location.origin}${window.location.pathname}?card=${encodeURIComponent(
    message.id
  )}`;
  const preview = clampString(
    message.text || message.linkLabel || message.documentName || message.videoUrl || 'Media card',
    300
  );

  try {
    await setDoc(doc(db, 'reports', reportId), {
      messageId: message.id,
      cardLink: clampString(cardLink, 500),
      messagePreview: preview,
      reportedAuthorName: clampString(message.authorName, MAX_LENGTHS.authorName),
      reporterUid,
      reason: clampString(reason, MAX_LENGTHS.reportReason),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { reportId, cardLink };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${reportId}`);
  }
}

// --- Admin Subscriptions & Actions ---
export function subscribeAdminReports(onData: (reports: CardReport[]) => void): Unsubscribe {
  const q = query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CardReport, 'id'>),
        }))
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'reports')
  );
}

export function subscribeBlockedUsers(onData: (users: BlockedUser[]) => void): Unsubscribe {
  const q = query(collection(db, 'blocked_users'), orderBy('createdAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<BlockedUser, 'id'>),
        }))
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'blocked_users')
  );
}

export function subscribeAdminDelegates(onData: (delegates: AdminDelegate[]) => void): Unsubscribe {
  const q = query(collection(db, 'admin_delegates'), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AdminDelegate, 'id'>),
        }))
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'admin_delegates')
  );
}

export async function getAdminSettings(): Promise<AdminSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'admin_settings', 'security'));
    if (!snap.exists()) return null;
    return snap.data() as AdminSettings;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'admin_settings/security');
  }
}

export async function hasAdminPasscodeConfigured(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'admin_settings', 'security'));
    if (!snap.exists()) return false;
    const data = snap.data() as AdminSettings;
    return Boolean(data.passwordHash);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'admin_settings/security');
  }
}

export async function initializeAdminPasscode(
  newPassword: string,
  adminEmail: string
): Promise<void> {
  if (newPassword.length < 6) {
    throw new Error('Admin password must be at least 6 characters.');
  }
  const settingsRef = doc(db, 'admin_settings', 'security');
  const passwordHash = await hashPasswordSalted(newPassword);
  try {
    await setDoc(
      settingsRef,
      {
        passwordHash,
        adminEmail: clampString(adminEmail, MAX_LENGTHS.email) || PRIMARY_ADMIN_EMAIL,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'admin_settings/security');
  }
}

export async function verifyAdminPasscode(passcode: string): Promise<boolean> {
  const settingsRef = doc(db, 'admin_settings', 'security');
  try {
    const snap = await getDoc(settingsRef);
    if (!snap.exists()) return false;
    const data = snap.data() as AdminSettings;
    if (!data.passwordHash) return false;
    return verifyPasswordSalted(passcode, data.passwordHash);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'admin_settings/security');
  }
}

export async function requestAdminPasswordReset(
  recipientEmail: string
): Promise<{ mailtoUrl: string; webhookSent: boolean }> {
  const code = generateRandomCode(6);
  const resetTokenHash = await sha256Hex(code);
  const resetExpiresAt = Timestamp.fromMillis(Date.now() + 15 * 60_000);
  const settingsRef = doc(db, 'admin_settings', 'security');

  let webhookUrl = '';
  try {
    const existing = await getDoc(settingsRef);
    if (existing.exists()) {
      webhookUrl = (existing.data() as AdminSettings).emailWebhookUrl || '';
      await updateDoc(settingsRef, {
        resetTokenHash,
        resetExpiresAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(settingsRef, {
        adminEmail: PRIMARY_ADMIN_EMAIL,
        resetTokenHash,
        resetExpiresAt,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'admin_settings/security');
  }

  let webhookSent = false;
  const safeWebhook = sanitizeHttpUrl(webhookUrl);
  if (safeWebhook) {
    try {
      const res = await fetch(safeWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: recipientEmail,
          subject: 'Alnas Sponsored Chat — Admin Password Reset Code',
          resetCode: code,
          expiresInMinutes: 15,
        }),
      });
      webhookSent = res.ok;
    } catch {
      webhookSent = false;
    }
  }

  const subject = encodeURIComponent('Alnas Sponsored Chat — Admin Password Reset Code');
  const body = encodeURIComponent(
    `Admin password reset requested for Alnas Sponsored Chat.\n\nVerification Code: ${code}\nExpires in 15 minutes.`
  );
  const mailtoUrl = `mailto:${encodeURIComponent(recipientEmail)}?subject=${subject}&body=${body}`;

  return { mailtoUrl, webhookSent };
}

export async function confirmAdminPasswordReset(
  code: string,
  newPassword: string
): Promise<void> {
  if (newPassword.length < 6) {
    throw new Error('New password must be at least 6 characters.');
  }
  const settingsRef = doc(db, 'admin_settings', 'security');
  try {
    const snap = await getDoc(settingsRef);
    if (!snap.exists()) {
      throw new Error('No pending reset request found.');
    }
    const data = snap.data() as AdminSettings;
    if (!data.resetTokenHash || !data.resetExpiresAt) {
      throw new Error('No active reset code found. Request a new reset email first.');
    }
    if (data.resetExpiresAt.toMillis() < Date.now()) {
      throw new Error('Reset code expired. Please request a new reset email.');
    }
    const submittedHash = await sha256Hex(code.trim());
    if (submittedHash !== data.resetTokenHash) {
      throw new Error('Invalid verification code.');
    }
    const newPasswordHash = await hashPasswordSalted(newPassword);
    await updateDoc(settingsRef, {
      passwordHash: newPasswordHash,
      resetTokenHash: '',
      resetExpiresAt: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
      handleFirestoreError(error, OperationType.UPDATE, 'admin_settings/security');
    }
    throw error;
  }
}

export async function saveAdminConfigAndNotifications(params: {
  config: SystemConfig;
  paypalClientId?: string;
  emailWebhookUrl?: string;
}): Promise<void> {
  try {
    await Promise.all([
      setDoc(doc(db, 'system', 'config'), {
        maxCapacity: Math.max(10, Math.min(5000, Math.round(params.config.maxCapacity))),
        freeDurationMinutes: Math.max(5, Math.min(1440, Math.round(params.config.freeDurationMinutes))),
        aliradaPtsPerPack: 25,
        aliradaHoursPer25Pts: Math.max(1, Math.min(720, Number(params.config.aliradaHoursPer25Pts))),
        paypalHoursPerUsd: Math.max(1, Math.min(720, Number(params.config.paypalHoursPerUsd))),
        paypalHostedButtonId:
          clampString(params.config.paypalHostedButtonId, 64) || '5QJY2M4FWS52W',
        updatedAt: serverTimestamp(),
      }),
      setDoc(
        doc(db, 'admin_settings', 'security'),
        {
          paypalClientId: clampString(params.paypalClientId, 200),
          paypalHostedButtonId:
            clampString(params.config.paypalHostedButtonId, 64) || '5QJY2M4FWS52W',
          emailWebhookUrl: sanitizeHttpUrl(params.emailWebhookUrl) || '',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'system/config');
  }
}

export async function deleteReportedCard(
  report: CardReport,
  adminEmail: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'messages', report.messageId));
    batch.update(doc(db, 'reports', report.id), {
      status: 'deleted',
      reviewedBy: clampString(adminEmail, 128),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `reports/${report.id}`);
  }
}

export async function keepReportedCard(
  report: CardReport,
  adminEmail: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'reports', report.id), {
      status: 'kept',
      reviewedBy: clampString(adminEmail, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${report.id}`);
  }
}

export async function blockUserForCycle(params: {
  email: string;
  username: string;
  imageUrl: string;
  reason?: string;
  currentCycle: number;
  adminEmail: string;
}): Promise<void> {
  const normalized = params.email.trim().toLowerCase();
  if (!normalized || !normalized.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }
  const cleanName = clampString(params.username, MAX_LENGTHS.authorName);
  if (!cleanName) {
    throw new Error('Please enter a username.');
  }
  const cleanImg = sanitizeHttpUrl(params.imageUrl) || '';

  try {
    await setDoc(doc(db, 'blocked_users', normalized), {
      email: normalized,
      username: cleanName,
      imageUrl: cleanImg,
      reason: clampString(params.reason, 300),
      blockedUntilCycle: params.currentCycle,
      blockedBy: clampString(params.adminEmail, MAX_LENGTHS.email),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `blocked_users/${normalized}`);
  }
}

export async function unblockUser(emailId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'blocked_users', emailId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `blocked_users/${emailId}`);
  }
}

export async function addAdminDelegate(
  email: string,
  addedBy: string
): Promise<void> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !normalized.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }
  try {
    await setDoc(doc(db, 'admin_delegates', normalized), {
      email: normalized,
      addedBy: clampString(addedBy, MAX_LENGTHS.email),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admin_delegates/${normalized}`);
  }
}

export async function removeAdminDelegate(emailId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admin_delegates', emailId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admin_delegates/${emailId}`);
  }
}

export async function resetDatabaseCapacityCycle(): Promise<void> {
  const countersRef = doc(db, 'system', 'counters');
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(countersRef);
      const counters = snap.exists()
        ? { ...DEFAULT_SYSTEM_COUNTERS, ...(snap.data() as Partial<SystemCounters>) }
        : DEFAULT_SYSTEM_COUNTERS;
      const nextCycle = counters.recycleCycle + 1;

      if (snap.exists()) {
        tx.update(countersRef, {
          storedCount: 0,
          recycleCycle: nextCycle,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(countersRef, {
          storedCount: 0,
          totalWrites: 0,
          totalPurchases: 0,
          recycleCycle: nextCycle,
          totalAliradaBought: 0,
          totalPaypalBought: 0,
          updatedAt: serverTimestamp(),
        });
      }
    });

    // Clear recycled messages from the feed in batches
    const msgsSnap = await getDocs(collection(db, 'messages'));
    if (!msgsSnap.empty) {
      const batch = writeBatch(db);
      msgsSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'system/counters');
  }
}
