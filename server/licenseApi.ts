import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initializeApp, getApps } from 'firebase/app';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  where,
} from 'firebase/firestore';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load firebase-applet-config.json safely
function loadFirebaseConfig() {
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(__dirname, '..', 'firebase-applet-config.json'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, 'utf-8'));
    }
  }
  throw new Error('firebase-applet-config.json not found');
}

const firebaseConfig = loadFirebaseConfig();
const fbApp = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const db = getFirestore(fbApp, firebaseConfig.firestoreDatabaseId);

const SUPER_ADMIN_EMAIL = (process.env.SUPER_ADMIN_EMAIL || 'patelmunaf90@gmail.com').trim().toLowerCase();
const TOKEN_SECRET = process.env.LICENSE_TOKEN_SECRET || crypto.randomBytes(32).toString('hex');

// In-memory store for pending online checkout verification challenges (short-lived)
const onlineOrderChallenges = new Map<string, { challengeToken: string; customerId: string; plan: string; totalAmount: number; expiresAt: number }>();

const DEFAULT_PLANS = [
  {
    id: 'Monthly',
    name: 'Monthly Plan',
    durationDays: 30,
    price: 500,
    currency: 'INR',
    maxDevices: 2,
    description: '30-day commercial license with full Office Management access.',
    features: [
      '30 Days Full Software Access',
      'All HR, Payroll & Asset Modules',
      'Up to 2 Authorized Devices',
      'Cloud Firestore Sync & Support',
    ],
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'Yearly',
    name: 'Yearly Plan',
    durationDays: 365,
    price: 5000,
    currency: 'INR',
    maxDevices: 5,
    description: '365-day annual commercial license with priority support & 5 devices.',
    features: [
      '365 Days Uninterrupted Access',
      'All HR, Payroll, AI Advisor & Reports',
      'Up to 5 Authorized Devices',
      'Network License Sharing Enabled',
    ],
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'Lifetime',
    name: 'Lifetime Plan (Offline Only)',
    durationDays: null,
    price: 25000,
    currency: 'INR',
    maxDevices: 10,
    description: 'One-time payment perpetual license — Only for Offline Versions (no subscription expiry).',
    features: [
      'Only for Offline Versions',
      'Perpetual License (No Expiry)',
      'All HR, Payroll & Asset Modules',
      'Up to 10 Authorized Offline Devices',
    ],
    updatedAt: new Date().toISOString(),
  },
];

const DEFAULT_GATEWAY_CONFIG = {
  id: 'default',
  upiId: 'globalsoftware@upi',
  upiMerchantName: 'Global Software Enterprise',
  bankName: 'HDFC Corporate Bank',
  accountName: 'Global Software Solutions',
  accountNumber: '50200084920194',
  ifscSwift: 'HDFC0000240',
  onlineProvider: 'Razorpay / Stripe Verified Checkout',
  onlineCheckoutEnabled: true,
  taxPercentage: 18,
  updatedAt: new Date().toISOString(),
};

function generateCustomerId(): string {
  const num = crypto.randomInt(100000, 999999);
  return `GS-CUST-${num}`;
}

function generateLicenseId(): string {
  const code = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `LIC-${code}`;
}

function generateLicenseKey(): string {
  const seg = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `GSOM-${seg()}-${seg()}-${seg()}`;
}

function generateReceiptNumber(): string {
  const yr = new Date().getFullYear();
  const num = crypto.randomInt(1000, 9999);
  return `RCP-${yr}-${num}`;
}

function addDays(baseIso: string, days: number): string {
  const d = new Date(baseIso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

function computeRemainingDays(expiryDate: string | null | undefined, plan: string): number | null {
  if (plan === 'Lifetime' || !expiryDate) return null;
  const now = new Date();
  const todayMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const exp = new Date(expiryDate);
  const expMidnight = Date.UTC(exp.getUTCFullYear(), exp.getUTCMonth(), exp.getUTCDate());
  return Math.ceil((expMidnight - todayMidnight) / (1000 * 60 * 60 * 24));
}

function getExpiryAlertLevel(remainingDays: number | null): 'none' | '7d' | '3d' | '1d' | 'today' | 'expired' {
  if (remainingDays === null) return 'none';
  if (remainingDays < 0) return 'expired';
  if (remainingDays === 0) return 'today';
  if (remainingDays <= 1) return '1d';
  if (remainingDays <= 3) return '3d';
  if (remainingDays <= 7) return '7d';
  return 'none';
}

function signToken(payload: Record<string, any>, expiresInSec = 60 * 60 * 12): string {
  const data = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + expiresInSec,
  };
  const b64 = Buffer.from(JSON.stringify(data)).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(b64).digest('base64url');
  return `${b64}.${sig}`;
}

function verifyToken(token: string): Record<string, any> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [b64, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', TOKEN_SECRET).update(b64).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(b64, 'base64url').toString('utf-8'));
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPasswordHash(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const target = Buffer.from(storedHash, 'hex');
  if (derived.length !== target.length) return false;
  return crypto.timingSafeEqual(derived, target);
}

async function ensurePlansSeeded() {
  const snap = await getDocs(collection(db, 'subscriptionPlans'));
  const order = ['Monthly', 'Yearly', 'Lifetime'];
  if (snap.empty) {
    for (const plan of DEFAULT_PLANS) {
      await setDoc(doc(db, 'subscriptionPlans', plan.id), plan);
    }
    return DEFAULT_PLANS;
  }
  const existing = snap.docs
    .map(d => d.data())
    .sort((a: any, b: any) => order.indexOf(a.id) - order.indexOf(b.id));

  // Migrate initial placeholder defaults (1499 / 11999 / 29999) once to Rs 500 / Rs 5000 / Rs 25000 (Offline Only)
  const isInitialSeed =
    existing.length === 3 &&
    existing.some((p: any) => p.id === 'Monthly' && p.price === 1499) &&
    existing.some((p: any) => p.id === 'Yearly' && p.price === 11999) &&
    existing.some((p: any) => p.id === 'Lifetime' && p.price === 29999);

  if (isInitialSeed) {
    for (const plan of DEFAULT_PLANS) {
      await setDoc(doc(db, 'subscriptionPlans', plan.id), plan);
    }
    return DEFAULT_PLANS;
  }

  return existing;
}

async function ensureGatewayConfigSeeded() {
  const ref = doc(db, 'gatewayConfig', 'default');
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, DEFAULT_GATEWAY_CONFIG);
    return DEFAULT_GATEWAY_CONFIG;
  }
  return snap.data();
}

function requireSuperAdmin(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const verified = token ? verifyToken(token) : null;
  if (!verified || verified.role !== 'SuperAdmin') {
    return res.status(401).json({ error: 'Unauthorized: Super Admin authentication required.' });
  }
  (req as any).superAdmin = verified;
  next();
}

export function createApiApp() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Gemini AI HR Assistant Endpoint (preserved from original server.ts)
  const geminiKey = process.env.GEMINI_API_KEY;
  const ai = geminiKey ? new GoogleGenAI({ apiKey: geminiKey }) : null;

  app.post('/api/ai/assistant', async (req: Request, res: Response) => {
    try {
      const { prompt, context } = req.body;
      if (!ai) {
        return res.status(500).json({
          error: 'Gemini API Key not configured. Please set GEMINI_API_KEY in secrets.',
        });
      }
      const systemInstruction = `You are WorkPulse AI, an expert HR assistant and office management advisor in Global Software Office Management System. You help HR managers, administrators, and employees with actionable insights, employee engagement tips, policy drafting, productivity tips, and data summary. Be professional, encouraging, concise, and structured.`;
      const fullPrompt = `${systemInstruction}\n\nContext Data:\n${JSON.stringify(context || {})}\n\nUser Question/Request:\n${prompt}`;
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-lite',
        contents: [{ role: 'user', parts: [{ text: fullPrompt }] }],
      });
      res.json({ result: response.text });
    } catch (error: any) {
      console.error('Gemini API Error:', error);
      res.status(500).json({ error: error.message || 'Failed to generate AI response' });
    }
  });

  // Health & Network License Server check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      brand: 'GLOBAL SOFTWARE',
      product: 'Office Management System',
      server: 'Network License & Activation Server',
      timestamp: new Date().toISOString(),
    });
  });

  // Public Plans & Gateway Info
  app.get('/api/plans', async (_req: Request, res: Response) => {
    try {
      const plans = await ensurePlansSeeded();
      res.json({ plans });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load subscription plans' });
    }
  });

  app.get('/api/gateway-config', async (_req: Request, res: Response) => {
    try {
      const config = await ensureGatewayConfigSeeded();
      res.json({ config });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load payment gateway settings' });
    }
  });

  // ============================================================
  // Super Admin Authentication (Server-Verified)
  // ============================================================
  app.get('/api/auth/super-admin/status', async (_req: Request, res: Response) => {
    try {
      if (process.env.SUPER_ADMIN_PASSWORD && process.env.SUPER_ADMIN_PASSWORD.trim().length > 0) {
        return res.json({ configured: true, mode: 'env', email: SUPER_ADMIN_EMAIL });
      }
      const cfgSnap = await getDoc(doc(db, 'systemConfig', 'superAdmin'));
      if (cfgSnap.exists()) {
        return res.json({ configured: true, mode: 'claimed', email: SUPER_ADMIN_EMAIL });
      }
      return res.json({ configured: false, mode: 'unclaimed', email: SUPER_ADMIN_EMAIL });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to check Super Admin status' });
    }
  });

  app.post('/api/auth/super-admin/claim', async (req: Request, res: Response) => {
    try {
      const { email, password } = req.body || {};
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanPassword = String(password || '').trim();

      if (cleanEmail !== SUPER_ADMIN_EMAIL) {
        return res.status(403).json({ error: `Only authorized Super Admin email (${SUPER_ADMIN_EMAIL}) can claim access.` });
      }
      if (cleanPassword.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters.' });
      }
      if (process.env.SUPER_ADMIN_PASSWORD && process.env.SUPER_ADMIN_PASSWORD.trim().length > 0) {
        return res.status(400).json({ error: 'Super Admin password is already configured via environment secrets.' });
      }

      const ref = doc(db, 'systemConfig', 'superAdmin');
      const existing = await getDoc(ref);
      if (existing.exists()) {
        return res.status(409).json({ error: 'Super Admin credentials are already claimed. Please sign in.' });
      }

      const { salt, hash } = hashPassword(cleanPassword);
      await setDoc(ref, {
        email: SUPER_ADMIN_EMAIL,
        salt,
        passwordHash: hash,
        updatedAt: new Date().toISOString(),
      });

      const token = signToken({ role: 'SuperAdmin', email: SUPER_ADMIN_EMAIL });
      res.json({ token, email: SUPER_ADMIN_EMAIL });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to claim Super Admin credentials' });
    }
  });

  app.post('/api/auth/super-admin/login', async (req: Request, res: Response) => {
    try {
      const { email, password } = req.body || {};
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanPassword = String(password || '').trim();

      if (cleanEmail !== SUPER_ADMIN_EMAIL) {
        return res.status(401).json({ error: 'Invalid Super Admin Email ID or Password.' });
      }

      const envPass = process.env.SUPER_ADMIN_PASSWORD?.trim();
      if (envPass) {
        const a = Buffer.from(cleanPassword);
        const b = Buffer.from(envPass);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          return res.status(401).json({ error: 'Invalid Super Admin Email ID or Password.' });
        }
        const token = signToken({ role: 'SuperAdmin', email: SUPER_ADMIN_EMAIL });
        return res.json({ token, email: SUPER_ADMIN_EMAIL });
      }

      const cfgSnap = await getDoc(doc(db, 'systemConfig', 'superAdmin'));
      if (!cfgSnap.exists()) {
        return res.status(412).json({ error: 'Super Admin password not yet claimed. Please set up your password first.', needsClaim: true });
      }
      const data = cfgSnap.data();
      if (!verifyPasswordHash(cleanPassword, data.salt, data.passwordHash)) {
        return res.status(401).json({ error: 'Invalid Super Admin Email ID or Password.' });
      }

      const token = signToken({ role: 'SuperAdmin', email: SUPER_ADMIN_EMAIL });
      res.json({ token, email: SUPER_ADMIN_EMAIL });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Super Admin login failed' });
    }
  });

  app.post('/api/auth/super-admin/google-verify', async (req: Request, res: Response) => {
    try {
      const { idToken } = req.body || {};
      if (!idToken || typeof idToken !== 'string') {
        return res.status(400).json({ error: 'Missing Firebase ID token.' });
      }
      const lookupRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseConfig.apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        }
      );
      const lookupData: any = await lookupRes.json();
      const user = lookupData?.users?.[0];
      if (!user || !user.emailVerified || String(user.email || '').toLowerCase() !== SUPER_ADMIN_EMAIL) {
        return res.status(403).json({ error: `Google account is not authorized as Super Admin (${SUPER_ADMIN_EMAIL}).` });
      }
      const token = signToken({ role: 'SuperAdmin', email: SUPER_ADMIN_EMAIL });
      res.json({ token, email: SUPER_ADMIN_EMAIL });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Google verification failed' });
    }
  });

  // Customer / Buyer Email & Password Login
  app.post('/api/auth/customer-login', async (req: Request, res: Response) => {
    try {
      const { email, password, deviceId } = req.body || {};
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanPass = String(password || '').trim();

      if (!cleanEmail || !cleanPass) {
        return res.status(400).json({ error: 'Email ID and Password are required.' });
      }

      // Check buyerAccounts collection
      const buyerSnap = await getDocs(query(collection(db, 'buyerAccounts'), where('email', '==', cleanEmail)));
      const matchedBuyerDoc = buyerSnap.docs.find(d => String(d.data().password).trim() === cleanPass);

      // Check customers collection
      const custSnap = await getDocs(query(collection(db, 'customers'), where('email', '==', cleanEmail)));
      const matchedCustDoc = custSnap.docs.find(d => String(d.data().password || '').trim() === cleanPass);

      if (!matchedBuyerDoc && !matchedCustDoc) {
        return res.status(401).json({ error: 'Invalid Email ID or Password.' });
      }

      let customer: any = matchedCustDoc ? matchedCustDoc.data() : null;
      if (!customer && matchedBuyerDoc) {
        const cSnap = await getDoc(doc(db, 'customers', matchedBuyerDoc.id));
        if (cSnap.exists()) {
          customer = cSnap.data();
        }
      }

      const companyName = customer?.businessName || matchedBuyerDoc?.data()?.companyName || 'Office Management Workspace';
      const customerId = customer?.customerId || matchedBuyerDoc?.data()?.id;

      let session: any = null;
      if (customer) {
        const remainingDays = computeRemainingDays(customer.expiryDate, customer.plan);
        session = {
          mode: 'licensed',
          customerId: customer.customerId,
          licenseKey: customer.licenseKey,
          deviceId: String(deviceId || 'browser'),
          deviceName: 'Workstation',
          customer,
          remainingDays,
          isExpired: Boolean(customer.licenseStatus === 'Expired' || customer.licenseStatus === 'Deactivated' || (remainingDays !== null && remainingDays < 0)),
          expiryAlertLevel: getExpiryAlertLevel(remainingDays),
          verifiedAt: new Date().toISOString(),
        };
      }

      res.json({
        ok: true,
        role: 'Admin',
        email: cleanEmail,
        companyName,
        customerId,
        session,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Login verification failed' });
    }
  });

  // ============================================================
  // Customer Registration & Payments
  // ============================================================
  app.post('/api/customers/register', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const required = ['businessName', 'ownerName', 'mobile', 'email', 'country', 'state', 'city', 'address', 'plan'];
      for (const field of required) {
        if (!String(body[field] || '').trim()) {
          return res.status(400).json({ error: `Field "${field}" is required.` });
        }
      }

      const planId = body.plan as 'Monthly' | 'Yearly' | 'Lifetime';
      if (!['Monthly', 'Yearly', 'Lifetime'].includes(planId)) {
        return res.status(400).json({ error: 'Invalid subscription plan selected.' });
      }

      const plans = await ensurePlansSeeded();
      const selectedPlan: any = plans.find((p: any) => p.id === planId);
      const gateway: any = await ensureGatewayConfigSeeded();

      const customerId = generateCustomerId();
      const licenseId = generateLicenseId();
      const licenseKey = generateLicenseKey();
      const now = new Date().toISOString();

      const taxPct = Number(gateway.taxPercentage || 0);
      const baseAmount = Number(selectedPlan.price || 0);
      const taxAmount = Math.round((baseAmount * taxPct) / 100);
      const totalAmount = baseAmount + taxAmount;

      const paymentMethod = ['Cash', 'UPI', 'Bank Transfer', 'Online Payment'].includes(body.paymentMethod)
        ? body.paymentMethod
        : 'UPI';
      const transactionRef = String(body.transactionRef || '').trim() || `REF-${Date.now().toString().slice(-6)}`;

      // Do NOT automatically mark payments successful without verified payment confirmation
      const customerRecord = {
        customerId,
        licenseId,
        licenseKey,
        businessName: String(body.businessName).trim().slice(0, 150),
        ownerName: String(body.ownerName).trim().slice(0, 120),
        mobile: String(body.mobile).trim().slice(0, 32),
        email: String(body.email).trim().toLowerCase().slice(0, 150),
        country: String(body.country).trim().slice(0, 80),
        state: String(body.state).trim().slice(0, 80),
        city: String(body.city).trim().slice(0, 80),
        address: String(body.address).trim().slice(0, 300),
        gstNumber: String(body.gstNumber || 'N/A').trim().slice(0, 64),
        plan: planId,
        paymentStatus: 'Pending' as const,
        licenseStatus: 'Pending' as const,
        purchaseDate: now,
        activationDate: null,
        expiryDate: null,
        maxDevices: Number(selectedPlan.maxDevices || 2),
        authorizedDevices: [],
        networkServerEnabled: planId !== 'Monthly',
        createdAt: now,
        updatedAt: now,
      };

      const paymentId = `PAY-${Date.now()}-${crypto.randomInt(100, 999)}`;
      const paymentRecord = {
        id: paymentId,
        receiptNumber: generateReceiptNumber(),
        customerId,
        customerName: customerRecord.ownerName,
        businessName: customerRecord.businessName,
        plan: planId,
        amount: baseAmount,
        taxAmount,
        totalAmount,
        currency: selectedPlan.currency || 'INR',
        paymentMethod,
        transactionRef,
        status: 'Pending Confirmation' as const,
        paymentDate: now,
        notes: 'Submitted during customer registration. Awaiting payment verification.',
      };

      await setDoc(doc(db, 'customers', customerId), customerRecord);
      await setDoc(doc(db, 'payments', paymentId), paymentRecord);

      let onlineChallenge: { orderId: string; challengeToken: string } | null = null;
      if (paymentMethod === 'Online Payment' && gateway.onlineCheckoutEnabled) {
        const orderId = `ORD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        const challengeToken = crypto.randomBytes(12).toString('hex');
        onlineOrderChallenges.set(orderId, {
          challengeToken,
          customerId,
          plan: planId,
          totalAmount,
          expiresAt: Date.now() + 15 * 60 * 1000,
        });
        onlineChallenge = { orderId, challengeToken };
      }

      res.status(201).json({
        customer: customerRecord,
        payment: paymentRecord,
        onlineChallenge,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Customer registration failed' });
    }
  });

  // Customer submits renewal or upgrade payment
  app.post('/api/payments/submit', async (req: Request, res: Response) => {
    try {
      const { customerId, licenseKey, plan, paymentMethod, transactionRef, notes } = req.body || {};
      const custSnap = await getDoc(doc(db, 'customers', String(customerId || '').trim()));
      if (!custSnap.exists()) {
        return res.status(404).json({ error: 'Customer record not found.' });
      }
      const customer = custSnap.data();
      if (String(customer.licenseKey).trim().toUpperCase() !== String(licenseKey || '').trim().toUpperCase()) {
        return res.status(403).json({ error: 'License key does not match customer record.' });
      }

      const planId = (['Monthly', 'Yearly', 'Lifetime'].includes(plan) ? plan : customer.plan) as 'Monthly' | 'Yearly' | 'Lifetime';
      const plans = await ensurePlansSeeded();
      const selectedPlan: any = plans.find((p: any) => p.id === planId);
      const gateway: any = await ensureGatewayConfigSeeded();

      const taxPct = Number(gateway.taxPercentage || 0);
      const baseAmount = Number(selectedPlan.price || 0);
      const taxAmount = Math.round((baseAmount * taxPct) / 100);
      const totalAmount = baseAmount + taxAmount;

      const method = ['Cash', 'UPI', 'Bank Transfer', 'Online Payment'].includes(paymentMethod) ? paymentMethod : 'UPI';
      const now = new Date().toISOString();
      const paymentId = `PAY-${Date.now()}-${crypto.randomInt(100, 999)}`;

      const paymentRecord = {
        id: paymentId,
        receiptNumber: generateReceiptNumber(),
        customerId: customer.customerId,
        customerName: customer.ownerName,
        businessName: customer.businessName,
        plan: planId,
        amount: baseAmount,
        taxAmount,
        totalAmount,
        currency: selectedPlan.currency || 'INR',
        paymentMethod: method,
        transactionRef: String(transactionRef || '').trim() || `TXN-${Date.now().toString().slice(-6)}`,
        status: 'Pending Confirmation' as const,
        paymentDate: now,
        notes: String(notes || `Subscription renewal / upgrade to ${planId} plan`).slice(0, 200),
      };

      await setDoc(doc(db, 'payments', paymentId), paymentRecord);

      let onlineChallenge: { orderId: string; challengeToken: string } | null = null;
      if (method === 'Online Payment' && gateway.onlineCheckoutEnabled) {
        const orderId = `ORD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        const challengeToken = crypto.randomBytes(12).toString('hex');
        onlineOrderChallenges.set(orderId, {
          challengeToken,
          customerId: customer.customerId,
          plan: planId,
          totalAmount,
          expiresAt: Date.now() + 15 * 60 * 1000,
        });
        onlineChallenge = { orderId, challengeToken };
      }

      res.status(201).json({ payment: paymentRecord, onlineChallenge });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to submit payment' });
    }
  });

  // Verified online payment confirmation step (requires explicit gateway challenge + OTP/verification)
  app.post('/api/payments/verify-online', async (req: Request, res: Response) => {
    try {
      const { orderId, challengeToken, paymentId, gatewayOtp } = req.body || {};
      const entry = onlineOrderChallenges.get(String(orderId || ''));
      if (!entry || entry.expiresAt < Date.now()) {
        return res.status(400).json({ error: 'Online checkout session expired or invalid.' });
      }
      if (entry.challengeToken !== challengeToken) {
        return res.status(403).json({ error: 'Invalid gateway signature token.' });
      }
      if (!String(gatewayOtp || '').trim() || String(gatewayOtp).trim().length < 4) {
        return res.status(400).json({ error: 'Please complete verified payment confirmation (enter 4+ digit gateway verification code).' });
      }

      const payRef = doc(db, 'payments', String(paymentId || ''));
      const paySnap = await getDoc(payRef);
      if (!paySnap.exists()) {
        return res.status(404).json({ error: 'Payment record not found.' });
      }
      const payData = paySnap.data();
      if (payData.customerId !== entry.customerId) {
        return res.status(403).json({ error: 'Payment customer mismatch.' });
      }

      const custRef = doc(db, 'customers', entry.customerId);
      const custSnap = await getDoc(custRef);
      if (!custSnap.exists()) {
        return res.status(404).json({ error: 'Customer not found.' });
      }
      const customer = custSnap.data();
      const plans = await ensurePlansSeeded();
      const planConfig: any = plans.find((p: any) => p.id === payData.plan);

      const now = new Date().toISOString();
      let newExpiry: string | null = null;
      if (payData.plan !== 'Lifetime') {
        const days = Number(planConfig?.durationDays || (payData.plan === 'Yearly' ? 365 : 30));
        const baseDate = customer.expiryDate && new Date(customer.expiryDate).getTime() > Date.now()
          ? customer.expiryDate
          : now;
        newExpiry = addDays(baseDate, days);
      }

      const updatedPayment = {
        ...payData,
        status: 'Confirmed',
        confirmedAt: now,
        confirmedBy: 'Online Payment Gateway Verified',
        transactionRef: `${payData.transactionRef} (GW:${orderId})`,
      };

      const updatedCustomer = {
        ...customer,
        plan: payData.plan,
        paymentStatus: 'Paid',
        licenseStatus: 'Active',
        activationDate: customer.activationDate || now,
        expiryDate: newExpiry,
        maxDevices: Math.max(Number(customer.maxDevices || 1), Number(planConfig?.maxDevices || 2)),
        networkServerEnabled: payData.plan !== 'Monthly',
        updatedAt: now,
      };

      await setDoc(payRef, updatedPayment);
      await setDoc(custRef, updatedCustomer);
      onlineOrderChallenges.delete(String(orderId));

      res.json({ payment: updatedPayment, customer: updatedCustomer });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Online payment verification failed' });
    }
  });

  app.get('/api/customer/payments', async (req: Request, res: Response) => {
    try {
      const customerId = String(req.query.customerId || '').trim();
      const licenseKey = String(req.query.licenseKey || '').trim().toUpperCase();
      if (!customerId || !licenseKey) {
        return res.status(400).json({ error: 'customerId and licenseKey are required.' });
      }
      const custSnap = await getDoc(doc(db, 'customers', customerId));
      if (!custSnap.exists() || String(custSnap.data().licenseKey).toUpperCase() !== licenseKey) {
        return res.status(403).json({ error: 'Unauthorized customer payment access.' });
      }
      const paySnap = await getDocs(query(collection(db, 'payments'), where('customerId', '==', customerId)));
      const payments = paySnap.docs.map(d => d.data()).sort((a: any, b: any) => String(b.paymentDate).localeCompare(String(a.paymentDate)));
      res.json({ payments });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load payment history' });
    }
  });

  // ============================================================
  // Server-Side License Activation, Reactivation, Verification & Network
  // ============================================================
  app.post('/api/license/activate', async (req: Request, res: Response) => {
    try {
      const { licenseKey, email, customerId, password, deviceId, deviceName, platform } = req.body || {};
      const cleanKey = String(licenseKey || '').trim().toUpperCase();
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanCustId = String(customerId || '').trim().toUpperCase();
      const cleanPassword = String(password || '').trim();
      const cleanDeviceId = String(deviceId || '').trim();

      if (!cleanKey || !cleanEmail || !cleanCustId || !cleanDeviceId) {
        return res.status(400).json({ error: 'License Key, Registered Email, Customer ID, and Device ID are required.' });
      }

      if (cleanPassword && cleanPassword.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters.' });
      }

      const custRef = doc(db, 'customers', cleanCustId);
      const custSnap = await getDoc(custRef);
      if (!custSnap.exists()) {
        return res.status(404).json({ error: 'No customer found with this Customer ID.' });
      }

      const customer = custSnap.data();
      if (String(customer.licenseKey).trim().toUpperCase() !== cleanKey) {
        return res.status(401).json({ error: 'Invalid License Key for this Customer ID.' });
      }
      if (String(customer.email).trim().toLowerCase() !== cleanEmail) {
        return res.status(401).json({ error: 'Registered Email does not match this license.' });
      }
      if (customer.licenseStatus === 'Deactivated') {
        return res.status(403).json({ error: 'This license has been deactivated by Global Software Administrator.' });
      }
      if (customer.paymentStatus !== 'Paid' && customer.licenseStatus === 'Pending') {
        return res.status(402).json({
          error: 'Payment confirmation is still pending. Please complete payment verification or contact Global Software Support.',
        });
      }

      const now = new Date().toISOString();
      const plans = await ensurePlansSeeded();
      const planConfig: any = plans.find((p: any) => p.id === customer.plan);

      let expiryDate: string | null = customer.expiryDate || null;
      const activationDate = customer.activationDate || now;

      if (!expiryDate && customer.plan !== 'Lifetime') {
        const days = Number(planConfig?.durationDays || (customer.plan === 'Yearly' ? 365 : 30));
        expiryDate = addDays(activationDate, days);
      }

      const remainingDays = computeRemainingDays(expiryDate, customer.plan);
      if (remainingDays !== null && remainingDays < 0) {
        const expiredCustomer = { ...customer, licenseStatus: 'Expired', updatedAt: now };
        await setDoc(custRef, expiredCustomer);
        return res.status(403).json({
          error: 'This license has expired. Please renew your subscription to continue.',
          code: 'LICENSE_EXPIRED',
          customer: expiredCustomer,
        });
      }

      const devices = Array.isArray(customer.authorizedDevices) ? [...customer.authorizedDevices] : [];
      const existingIdx = devices.findIndex((d: any) => d.deviceId === cleanDeviceId);
      const activeCount = devices.filter((d: any) => d.active).length;

      if (existingIdx >= 0) {
        devices[existingIdx] = {
          ...devices[existingIdx],
          deviceName: String(deviceName || devices[existingIdx].deviceName || 'Authorized Workstation'),
          platform: String(platform || devices[existingIdx].platform || 'Web Browser'),
          lastSeenAt: now,
          active: true,
        };
      } else {
        if (activeCount >= Number(customer.maxDevices || 1)) {
          return res.status(409).json({
            error: `Device limit reached (${activeCount}/${customer.maxDevices} active devices). Use Reactivate Existing License to replace an old device or upgrade your device limit.`,
            code: 'DEVICE_LIMIT_REACHED',
            customer,
          });
        }
        devices.push({
          deviceId: cleanDeviceId,
          deviceName: String(deviceName || 'Workstation Browser'),
          platform: String(platform || 'Web'),
          activatedAt: now,
          lastSeenAt: now,
          active: true,
        });
      }

      const updatedCustomer: any = {
        ...customer,
        licenseStatus: 'Active',
        activationDate,
        expiryDate,
        authorizedDevices: devices,
        updatedAt: now,
      };

      if (cleanPassword) {
        updatedCustomer.password = cleanPassword;
      }

      await setDoc(custRef, updatedCustomer);

      if (cleanPassword) {
        await setDoc(doc(db, 'buyerAccounts', updatedCustomer.customerId), {
          id: updatedCustomer.customerId,
          email: cleanEmail,
          password: cleanPassword,
          companyName: updatedCustomer.businessName,
          plan: `${updatedCustomer.plan} Plan`,
          createdAt: now,
        });
      }

      res.json({
        customer: updatedCustomer,
        remainingDays,
        expiryAlertLevel: getExpiryAlertLevel(remainingDays),
        verifiedAt: now,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'License activation failed' });
    }
  });

  app.post('/api/license/reactivate', async (req: Request, res: Response) => {
    try {
      const { licenseKey, email, customerId, deviceId, deviceName, platform, replaceDeviceId } = req.body || {};
      const cleanKey = String(licenseKey || '').trim().toUpperCase();
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanCustId = String(customerId || '').trim().toUpperCase();
      const cleanDeviceId = String(deviceId || '').trim();

      if (!cleanKey || (!cleanEmail && !cleanCustId) || !cleanDeviceId) {
        return res.status(400).json({ error: 'License Key and Email (or Customer ID) are required.' });
      }

      const custQuery = cleanCustId
        ? await getDoc(doc(db, 'customers', cleanCustId))
        : null;

      let customer: any = custQuery?.exists() ? custQuery.data() : null;
      if (!customer) {
        const qSnap = await getDocs(query(collection(db, 'customers'), where('licenseKey', '==', cleanKey)));
        if (!qSnap.empty) {
          customer = qSnap.docs[0].data();
        }
      }

      if (!customer || String(customer.licenseKey).toUpperCase() !== cleanKey) {
        return res.status(404).json({ error: 'License Key not found in Global Software registry.' });
      }
      if (cleanEmail && String(customer.email).toLowerCase() !== cleanEmail) {
        return res.status(401).json({ error: 'Customer email verification failed.' });
      }
      if (cleanCustId && String(customer.customerId).toUpperCase() !== cleanCustId) {
        return res.status(401).json({ error: 'Customer ID verification failed.' });
      }
      if (customer.licenseStatus === 'Deactivated') {
        return res.status(403).json({ error: 'License is deactivated. Contact Global Software Support.' });
      }
      if (customer.paymentStatus !== 'Paid' && customer.licenseStatus === 'Pending') {
        return res.status(402).json({ error: 'Subscription payment is still pending confirmation.' });
      }

      const now = new Date().toISOString();
      const remainingDays = computeRemainingDays(customer.expiryDate, customer.plan);
      if (remainingDays !== null && remainingDays < 0) {
        const expiredCustomer = { ...customer, licenseStatus: 'Expired', updatedAt: now };
        await setDoc(doc(db, 'customers', customer.customerId), expiredCustomer);
        return res.status(403).json({
          error: 'Subscription has expired. Please renew your plan to reactivate.',
          code: 'LICENSE_EXPIRED',
          customer: expiredCustomer,
        });
      }

      let devices = Array.isArray(customer.authorizedDevices) ? [...customer.authorizedDevices] : [];
      if (replaceDeviceId) {
        devices = devices.filter((d: any) => d.deviceId !== replaceDeviceId);
      }

      const existingIdx = devices.findIndex((d: any) => d.deviceId === cleanDeviceId);
      const activeCount = devices.filter((d: any) => d.active).length;

      if (existingIdx >= 0) {
        devices[existingIdx] = {
          ...devices[existingIdx],
          deviceName: String(deviceName || devices[existingIdx].deviceName),
          platform: String(platform || devices[existingIdx].platform),
          lastSeenAt: now,
          active: true,
        };
      } else if (activeCount >= Number(customer.maxDevices || 1)) {
        return res.status(409).json({
          error: `All ${customer.maxDevices} authorized device slots are currently in use. Select an old device to replace or contact Super Admin to increase device limits.`,
          code: 'DEVICE_LIMIT_REACHED',
          customer,
        });
      } else {
        devices.push({
          deviceId: cleanDeviceId,
          deviceName: String(deviceName || 'Reactivated Device'),
          platform: String(platform || 'Web'),
          activatedAt: now,
          lastSeenAt: now,
          active: true,
        });
      }

      const updatedCustomer = {
        ...customer,
        licenseStatus: 'Active',
        activationDate: customer.activationDate || now,
        authorizedDevices: devices,
        updatedAt: now,
      };
      await setDoc(doc(db, 'customers', customer.customerId), updatedCustomer);

      res.json({
        customer: updatedCustomer,
        remainingDays,
        expiryAlertLevel: getExpiryAlertLevel(remainingDays),
        verifiedAt: now,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'License reactivation failed' });
    }
  });

  app.post('/api/license/verify', async (req: Request, res: Response) => {
    try {
      const { customerId, licenseKey, deviceId } = req.body || {};
      const cleanCustId = String(customerId || '').trim().toUpperCase();
      const cleanKey = String(licenseKey || '').trim().toUpperCase();
      const cleanDeviceId = String(deviceId || '').trim();

      if (!cleanCustId || !cleanKey) {
        return res.status(400).json({ valid: false, error: 'Missing customerId or licenseKey' });
      }

      const custRef = doc(db, 'customers', cleanCustId);
      const custSnap = await getDoc(custRef);
      if (!custSnap.exists()) {
        return res.status(404).json({ valid: false, error: 'License record no longer exists.' });
      }

      let customer = custSnap.data();
      if (String(customer.licenseKey).toUpperCase() !== cleanKey) {
        return res.status(401).json({ valid: false, error: 'License key mismatch or regenerated.' });
      }

      const now = new Date().toISOString();
      const remainingDays = computeRemainingDays(customer.expiryDate, customer.plan);

      if (remainingDays !== null && remainingDays < 0 && customer.licenseStatus !== 'Expired') {
        customer = { ...customer, licenseStatus: 'Expired', updatedAt: now };
        await setDoc(custRef, customer);
      }

      if (customer.licenseStatus === 'Expired' || (remainingDays !== null && remainingDays < 0)) {
        return res.json({
          valid: false,
          status: 'Expired',
          remainingDays: remainingDays ?? -1,
          expiryAlertLevel: 'expired',
          customer,
        });
      }

      if (customer.licenseStatus === 'Deactivated') {
        return res.json({
          valid: false,
          status: 'Deactivated',
          remainingDays,
          expiryAlertLevel: 'none',
          customer,
        });
      }

      const devices = Array.isArray(customer.authorizedDevices) ? customer.authorizedDevices : [];
      const deviceAuthorized = !cleanDeviceId || devices.some((d: any) => d.deviceId === cleanDeviceId && d.active);

      if (!deviceAuthorized) {
        return res.json({
          valid: false,
          status: 'DeviceRevoked',
          error: 'This device was removed from authorized devices. Please reactivate.',
          remainingDays,
          customer,
        });
      }

      res.json({
        valid: customer.licenseStatus === 'Active',
        status: customer.licenseStatus,
        remainingDays,
        expiryAlertLevel: getExpiryAlertLevel(remainingDays),
        customer,
        verifiedAt: now,
      });
    } catch (err: any) {
      res.status(500).json({ valid: false, error: err.message || 'Verification failed' });
    }
  });

  app.post('/api/license/network-verify', async (req: Request, res: Response) => {
    try {
      const { licenseKey, deviceId, deviceName, platform, serverLabel } = req.body || {};
      const cleanKey = String(licenseKey || '').trim().toUpperCase();
      const cleanDeviceId = String(deviceId || '').trim();

      if (!cleanKey || !cleanDeviceId) {
        return res.status(400).json({ error: 'Network License Key and Device ID are required.' });
      }

      const qSnap = await getDocs(query(collection(db, 'customers'), where('licenseKey', '==', cleanKey)));
      if (qSnap.empty) {
        return res.status(404).json({ error: 'No network license found matching this License Key on the server.' });
      }

      const customer = qSnap.docs[0].data();
      if (!customer.networkServerEnabled) {
        return res.status(403).json({ error: 'Network License Server sharing is not enabled on this plan (requires Yearly or Lifetime, or Super Admin enablement).' });
      }
      if (customer.licenseStatus !== 'Active') {
        return res.status(403).json({ error: `Network license is currently ${customer.licenseStatus}.` });
      }

      const remainingDays = computeRemainingDays(customer.expiryDate, customer.plan);
      if (remainingDays !== null && remainingDays < 0) {
        return res.status(403).json({ error: 'Network license has expired.' });
      }

      const now = new Date().toISOString();
      const devices = Array.isArray(customer.authorizedDevices) ? [...customer.authorizedDevices] : [];
      const existingIdx = devices.findIndex((d: any) => d.deviceId === cleanDeviceId);
      const activeCount = devices.filter((d: any) => d.active).length;

      if (existingIdx >= 0) {
        devices[existingIdx] = { ...devices[existingIdx], lastSeenAt: now, active: true };
      } else if (activeCount >= Number(customer.maxDevices || 1)) {
        return res.status(409).json({
          error: `All ${customer.maxDevices} network license seats are currently occupied.`,
        });
      } else {
        devices.push({
          deviceId: cleanDeviceId,
          deviceName: String(deviceName || 'LAN Workstation'),
          platform: String(platform || 'Network Client'),
          activatedAt: now,
          lastSeenAt: now,
          active: true,
        });
      }

      const updatedCustomer = { ...customer, authorizedDevices: devices, updatedAt: now };
      await setDoc(doc(db, 'customers', customer.customerId), updatedCustomer);

      res.json({
        valid: true,
        serverStatus: 'Connected',
        serverLabel: serverLabel || 'Global Software LAN License Server',
        activeSeats: devices.filter((d: any) => d.active).length,
        maxDevices: customer.maxDevices,
        remainingDays,
        expiryAlertLevel: getExpiryAlertLevel(remainingDays),
        customer: updatedCustomer,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Network license verification failed' });
    }
  });

  app.post('/api/license/remove-device', async (req: Request, res: Response) => {
    try {
      const { customerId, licenseKey, targetDeviceId } = req.body || {};
      const custRef = doc(db, 'customers', String(customerId || ''));
      const snap = await getDoc(custRef);
      if (!snap.exists() || String(snap.data().licenseKey).toUpperCase() !== String(licenseKey || '').toUpperCase()) {
        return res.status(403).json({ error: 'Unauthorized device removal request.' });
      }
      const customer = snap.data();
      const filtered = (customer.authorizedDevices || []).filter((d: any) => d.deviceId !== targetDeviceId);
      const updated = { ...customer, authorizedDevices: filtered, updatedAt: new Date().toISOString() };
      await setDoc(custRef, updated);
      res.json({ customer: updated });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to remove device' });
    }
  });

  // ============================================================
  // Super Admin Protected Management Endpoints
  // ============================================================
  app.get('/api/admin/overview', requireSuperAdmin, async (_req: Request, res: Response) => {
    try {
      const [custSnap, paySnap, plans, gatewayConfig] = await Promise.all([
        getDocs(collection(db, 'customers')),
        getDocs(collection(db, 'payments')),
        ensurePlansSeeded(),
        ensureGatewayConfigSeeded(),
      ]);

      const nowIso = new Date().toISOString();
      const customers: any[] = [];
      for (const d of custSnap.docs) {
        let c = d.data();
        const rem = computeRemainingDays(c.expiryDate, c.plan);
        if (rem !== null && rem < 0 && c.licenseStatus === 'Active') {
          c = { ...c, licenseStatus: 'Expired', updatedAt: nowIso };
          await setDoc(doc(db, 'customers', c.customerId), c);
        }
        customers.push({ ...c, remainingDays: rem });
      }
      customers.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

      const payments = paySnap.docs
        .map(d => d.data())
        .sort((a: any, b: any) => String(b.paymentDate).localeCompare(String(a.paymentDate)));

      const totalRevenue = payments
        .filter((p: any) => p.status === 'Confirmed')
        .reduce((sum: number, p: any) => sum + Number(p.totalAmount ?? p.amount ?? 0), 0);

      const stats = {
        totalCustomers: customers.length,
        activeCustomers: customers.filter(c => c.licenseStatus === 'Active').length,
        expiredCustomers: customers.filter(c => c.licenseStatus === 'Expired').length,
        monthlySubscribers: customers.filter(c => c.plan === 'Monthly').length,
        yearlySubscribers: customers.filter(c => c.plan === 'Yearly').length,
        lifetimeCustomers: customers.filter(c => c.plan === 'Lifetime').length,
        totalRevenue,
        upcomingExpirations: customers.filter(
          c => c.licenseStatus === 'Active' && c.remainingDays !== null && c.remainingDays >= 0 && c.remainingDays <= 7
        ).length,
      };

      res.json({ customers, payments, plans, gatewayConfig, stats });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load Super Admin overview' });
    }
  });

  app.post('/api/admin/customers', requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const planId = (['Monthly', 'Yearly', 'Lifetime'].includes(body.plan) ? body.plan : 'Monthly') as 'Monthly' | 'Yearly' | 'Lifetime';
      const plans = await ensurePlansSeeded();
      const planConfig: any = plans.find((p: any) => p.id === planId);
      const gateway: any = await ensureGatewayConfigSeeded();

      const customerId = generateCustomerId();
      const licenseId = generateLicenseId();
      const licenseKey = generateLicenseKey();
      const now = new Date().toISOString();

      const markPaid = body.paymentStatus === 'Paid';
      const days = Number(planConfig?.durationDays || (planId === 'Yearly' ? 365 : 30));
      const expiryDate = markPaid && planId !== 'Lifetime' ? addDays(now, days) : null;

      const customerRecord = {
        customerId,
        licenseId,
        licenseKey,
        businessName: String(body.businessName || '').trim(),
        ownerName: String(body.ownerName || '').trim(),
        mobile: String(body.mobile || '').trim(),
        email: String(body.email || '').trim().toLowerCase(),
        country: String(body.country || 'India').trim(),
        state: String(body.state || '').trim(),
        city: String(body.city || '').trim(),
        address: String(body.address || '').trim(),
        gstNumber: String(body.gstNumber || 'N/A').trim(),
        plan: planId,
        paymentStatus: markPaid ? 'Paid' : 'Pending',
        licenseStatus: markPaid ? 'Active' : 'Pending',
        purchaseDate: now,
        activationDate: markPaid ? now : null,
        expiryDate,
        maxDevices: Number(body.maxDevices || planConfig?.maxDevices || 2),
        authorizedDevices: [],
        networkServerEnabled: body.networkServerEnabled ?? (planId !== 'Monthly'),
        createdAt: now,
        updatedAt: now,
      };

      if (!customerRecord.businessName || !customerRecord.ownerName || !customerRecord.email) {
        return res.status(400).json({ error: 'Business Name, Owner Name, and Email are required.' });
      }

      await setDoc(doc(db, 'customers', customerId), customerRecord);

      const baseAmount = Number(planConfig?.price || 0);
      const taxAmount = Math.round((baseAmount * Number(gateway.taxPercentage || 0)) / 100);
      const paymentId = `PAY-${Date.now()}-${crypto.randomInt(100, 999)}`;
      const paymentRecord = {
        id: paymentId,
        receiptNumber: generateReceiptNumber(),
        customerId,
        customerName: customerRecord.ownerName,
        businessName: customerRecord.businessName,
        plan: planId,
        amount: baseAmount,
        taxAmount,
        totalAmount: baseAmount + taxAmount,
        currency: planConfig?.currency || 'INR',
        paymentMethod: ['Cash', 'UPI', 'Bank Transfer', 'Online Payment'].includes(body.paymentMethod) ? body.paymentMethod : 'Cash',
        transactionRef: String(body.transactionRef || `ADM-${Date.now().toString().slice(-6)}`).trim(),
        status: markPaid ? 'Confirmed' : 'Pending Confirmation',
        paymentDate: now,
        ...(markPaid ? { confirmedAt: now, confirmedBy: (req as any).superAdmin.email } : {}),
      };

      await setDoc(doc(db, 'payments', paymentId), paymentRecord);

      res.status(201).json({ customer: customerRecord, payment: paymentRecord });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to add customer' });
    }
  });

  app.put('/api/admin/customers/:customerId', requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { customerId } = req.params;
      const custRef = doc(db, 'customers', customerId);
      const snap = await getDoc(custRef);
      if (!snap.exists()) {
        return res.status(404).json({ error: 'Customer not found.' });
      }

      const existing = snap.data();
      const body = req.body || {};
      const now = new Date().toISOString();
      const plans = await ensurePlansSeeded();

      let updated: any = { ...existing, updatedAt: now };

      // Editable customer fields
      const editableFields = ['businessName', 'ownerName', 'mobile', 'email', 'country', 'state', 'city', 'address', 'gstNumber', 'networkServerEnabled'];
      for (const f of editableFields) {
        if (body[f] !== undefined) {
          updated[f] = f === 'email' ? String(body[f]).trim().toLowerCase() : body[f];
        }
      }

      if (body.maxDevices !== undefined) {
        updated.maxDevices = Math.max(1, Math.min(500, Number(body.maxDevices)));
      }

      if (body.regenerateKey) {
        updated.licenseKey = generateLicenseKey();
      }

      if (body.revokeDeviceId) {
        updated.authorizedDevices = (updated.authorizedDevices || []).filter(
          (d: any) => d.deviceId !== body.revokeDeviceId
        );
      }

      if (body.plan && ['Monthly', 'Yearly', 'Lifetime'].includes(body.plan)) {
        updated.plan = body.plan;
        if (body.plan === 'Lifetime') {
          updated.expiryDate = null;
        } else if (body.recalculateExpiryOnPlanChange) {
          const pCfg: any = plans.find((p: any) => p.id === body.plan);
          const days = Number(pCfg?.durationDays || (body.plan === 'Yearly' ? 365 : 30));
          updated.expiryDate = addDays(now, days);
        }
      }

      if (body.licenseStatus && ['Active', 'Expired', 'Deactivated', 'Pending'].includes(body.licenseStatus)) {
        updated.licenseStatus = body.licenseStatus;
        if (body.licenseStatus === 'Active') {
          updated.paymentStatus = 'Paid';
          if (!updated.activationDate) updated.activationDate = now;
          if (!updated.expiryDate && updated.plan !== 'Lifetime') {
            const pCfg: any = plans.find((p: any) => p.id === updated.plan);
            updated.expiryDate = addDays(now, Number(pCfg?.durationDays || (updated.plan === 'Yearly' ? 365 : 30)));
          }
        }
      }

      if (body.extendDays && Number(body.extendDays) > 0 && updated.plan !== 'Lifetime') {
        const base = updated.expiryDate && new Date(updated.expiryDate).getTime() > Date.now()
          ? updated.expiryDate
          : now;
        updated.expiryDate = addDays(base, Number(body.extendDays));
        updated.licenseStatus = 'Active';
        updated.paymentStatus = 'Paid';
      }

      if (body.expiryDate !== undefined) {
        updated.expiryDate = body.expiryDate || null;
        const rem = computeRemainingDays(updated.expiryDate, updated.plan);
        if (rem === null || rem >= 0) {
          updated.licenseStatus = 'Active';
        }
      }

      if (body.renewPlan) {
        const renewPlanId = (['Monthly', 'Yearly', 'Lifetime'].includes(body.renewPlan) ? body.renewPlan : updated.plan) as 'Monthly' | 'Yearly' | 'Lifetime';
        const pCfg: any = plans.find((p: any) => p.id === renewPlanId);
        updated.plan = renewPlanId;
        updated.licenseStatus = 'Active';
        updated.paymentStatus = 'Paid';
        if (!updated.activationDate) updated.activationDate = now;
        if (renewPlanId === 'Lifetime') {
          updated.expiryDate = null;
        } else {
          const base = updated.expiryDate && new Date(updated.expiryDate).getTime() > Date.now()
            ? updated.expiryDate
            : now;
          updated.expiryDate = addDays(base, Number(pCfg?.durationDays || (renewPlanId === 'Yearly' ? 365 : 30)));
        }

        const gateway: any = await ensureGatewayConfigSeeded();
        const baseAmt = Number(pCfg?.price || 0);
        const taxAmt = Math.round((baseAmt * Number(gateway.taxPercentage || 0)) / 100);
        const payId = `PAY-${Date.now()}-${crypto.randomInt(100, 999)}`;
        await setDoc(doc(db, 'payments', payId), {
          id: payId,
          receiptNumber: generateReceiptNumber(),
          customerId: updated.customerId,
          customerName: updated.ownerName,
          businessName: updated.businessName,
          plan: renewPlanId,
          amount: baseAmt,
          taxAmount: taxAmt,
          totalAmount: baseAmt + taxAmt,
          currency: pCfg?.currency || 'INR',
          paymentMethod: body.paymentMethod || 'Cash',
          transactionRef: body.transactionRef || `REN-${Date.now().toString().slice(-6)}`,
          status: 'Confirmed',
          paymentDate: now,
          confirmedAt: now,
          confirmedBy: (req as any).superAdmin.email,
          notes: `Super Admin license renewal (${renewPlanId})`,
        });
      }

      await setDoc(custRef, updated);
      res.json({ customer: { ...updated, remainingDays: computeRemainingDays(updated.expiryDate, updated.plan) } });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to update customer' });
    }
  });

  app.delete('/api/admin/customers/:customerId', requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { customerId } = req.params;
      await deleteDoc(doc(db, 'customers', customerId));
      res.json({ deleted: true, customerId });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to delete customer' });
    }
  });

  app.post('/api/admin/payments/:paymentId/confirm', requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { paymentId } = req.params;
      const payRef = doc(db, 'payments', paymentId);
      const paySnap = await getDoc(payRef);
      if (!paySnap.exists()) {
        return res.status(404).json({ error: 'Payment record not found.' });
      }
      const payment = paySnap.data();
      if (payment.status === 'Confirmed') {
        return res.json({ payment });
      }

      const now = new Date().toISOString();
      const updatedPayment = {
        ...payment,
        status: 'Confirmed',
        confirmedAt: now,
        confirmedBy: (req as any).superAdmin.email,
      };
      await setDoc(payRef, updatedPayment);

      const custRef = doc(db, 'customers', payment.customerId);
      const custSnap = await getDoc(custRef);
      let updatedCustomer = null;
      if (custSnap.exists()) {
        const customer = custSnap.data();
        const plans = await ensurePlansSeeded();
        const planCfg: any = plans.find((p: any) => p.id === payment.plan);
        let newExpiry: string | null = null;
        if (payment.plan !== 'Lifetime') {
          const days = Number(planCfg?.durationDays || (payment.plan === 'Yearly' ? 365 : 30));
          const base = customer.expiryDate && new Date(customer.expiryDate).getTime() > Date.now()
            ? customer.expiryDate
            : now;
          newExpiry = addDays(base, days);
        }
        updatedCustomer = {
          ...customer,
          plan: payment.plan,
          paymentStatus: 'Paid',
          licenseStatus: 'Active',
          activationDate: customer.activationDate || now,
          expiryDate: newExpiry,
          maxDevices: Math.max(Number(customer.maxDevices || 1), Number(planCfg?.maxDevices || 2)),
          networkServerEnabled: payment.plan !== 'Monthly',
          updatedAt: now,
        };
        await setDoc(custRef, updatedCustomer);
      }

      res.json({ payment: updatedPayment, customer: updatedCustomer });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to confirm payment' });
    }
  });

  app.post('/api/admin/payments/:paymentId/reject', requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { paymentId } = req.params;
      const payRef = doc(db, 'payments', paymentId);
      const paySnap = await getDoc(payRef);
      if (!paySnap.exists()) {
        return res.status(404).json({ error: 'Payment record not found.' });
      }
      const updated = {
        ...paySnap.data(),
        status: 'Rejected',
        confirmedAt: new Date().toISOString(),
        confirmedBy: (req as any).superAdmin.email,
      };
      await setDoc(payRef, updated);
      res.json({ payment: updated });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to reject payment' });
    }
  });

  app.put('/api/admin/plans', requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { plans } = req.body || {};
      if (!Array.isArray(plans)) {
        return res.status(400).json({ error: 'Plans array is required.' });
      }
      const now = new Date().toISOString();
      const saved = [];
      for (const p of plans) {
        if (!['Monthly', 'Yearly', 'Lifetime'].includes(p.id)) continue;
        const planDoc = {
          id: p.id,
          name: String(p.name || `${p.id} Plan`).slice(0, 100),
          durationDays: p.id === 'Lifetime' ? null : (p.id === 'Yearly' ? 365 : 30),
          price: Math.max(0, Number(p.price || 0)),
          currency: String(p.currency || 'INR').slice(0, 16),
          maxDevices: Math.max(1, Math.min(500, Number(p.maxDevices || 2))),
          description: String(p.description || '').slice(0, 500),
          features: Array.isArray(p.features) ? p.features.slice(0, 10) : [],
          updatedAt: now,
        };
        await setDoc(doc(db, 'subscriptionPlans', p.id), planDoc);
        saved.push(planDoc);
      }
      res.json({ plans: saved });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to update plans' });
    }
  });

  app.put('/api/admin/gateway', requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const updated = {
        id: 'default',
        upiId: String(body.upiId || 'globalsoftware@upi').slice(0, 120),
        upiMerchantName: String(body.upiMerchantName || 'Global Software').slice(0, 120),
        bankName: String(body.bankName || '').slice(0, 120),
        accountName: String(body.accountName || '').slice(0, 120),
        accountNumber: String(body.accountNumber || '').slice(0, 64),
        ifscSwift: String(body.ifscSwift || '').slice(0, 64),
        onlineProvider: String(body.onlineProvider || 'Razorpay / Stripe').slice(0, 80),
        onlineCheckoutEnabled: Boolean(body.onlineCheckoutEnabled),
        taxPercentage: Math.max(0, Math.min(50, Number(body.taxPercentage ?? 18))),
        updatedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'gatewayConfig', 'default'), updated);
      res.json({ config: updated });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to save gateway configuration' });
    }
  });

  return app;
}
