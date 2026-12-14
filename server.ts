import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

function resolvePort(): number {
  const portFlagIdx = process.argv.indexOf('--port');
  if (portFlagIdx !== -1 && process.argv[portFlagIdx + 1]) {
    const parsed = Number(process.argv[portFlagIdx + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const eqFlag = process.argv.find((arg) => arg.startsWith('--port='));
  if (eqFlag) {
    const parsed = Number(eqFlag.split('=')[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return Number(process.env.PORT || 3000);
}

const PORT = resolvePort();
const ADMIN_EMAILS = new Set(['rawmarket03@gmail.com', 'rawmarket360@gmail.com']);
const DATA_DIR = path.resolve(process.cwd(), 'server_data');
const PAYMENT_CONFIG_PATH = path.join(DATA_DIR, 'payment-config.json');
const EMAIL_CONFIG_PATH = path.join(DATA_DIR, 'email-config.json');
const UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'uploads');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function loadFirebaseApiKey(): string {
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw);
    return parsed.apiKey || '';
  } catch {
    return '';
  }
}

interface CustomPaymentMethod {
  id: string;
  name: string;
  description: string;
  instructions: string;
  accountDetails: string;
  enabled: boolean;
}

interface ProviderConfig {
  stripe: {
    enabled: boolean;
    mode: 'test' | 'live';
    publishableKey: string;
    secretKey: string;
  };
  paystack: {
    enabled: boolean;
    mode: 'test' | 'live';
    publicKey: string;
    secretKey: string;
  };
  paypal: {
    enabled: boolean;
    mode: 'sandbox' | 'live';
    clientId: string;
    clientSecret: string;
  };
  bankTransfer: {
    enabled: boolean;
    accountName: string;
    bankName: string;
    accountReference: string;
    instructions: string;
  };
  customMethods: CustomPaymentMethod[];
}

const DEFAULT_PAYMENT_CONFIG: ProviderConfig = {
  stripe: {
    enabled: Boolean(process.env.STRIPE_SECRET_KEY),
    mode: 'test',
    publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || '',
    secretKey: process.env.STRIPE_SECRET_KEY || '',
  },
  paystack: {
    enabled: Boolean(process.env.PAYSTACK_SECRET_KEY),
    mode: 'test',
    publicKey: process.env.PAYSTACK_PUBLIC_KEY || '',
    secretKey: process.env.PAYSTACK_SECRET_KEY || '',
  },
  paypal: {
    enabled: Boolean(process.env.PAYPAL_CLIENT_SECRET),
    mode: 'sandbox',
    clientId: process.env.PAYPAL_CLIENT_ID || '',
    clientSecret: process.env.PAYPAL_CLIENT_SECRET || '',
  },
  bankTransfer: {
    enabled: true,
    accountName: 'WEALVANO CLOTHING LTD',
    bankName: 'International Clearing Bank',
    accountReference: 'Use your Order Number as payment reference',
    instructions: 'Transfer the exact order total within 48 hours. Your order status remains awaiting payment until funds clear.',
  },
  customMethods: [],
};

type EmailProviderType = 'none' | 'resend' | 'sendgrid' | 'postmark' | 'custom_webhook';

interface EmailProviderConfig {
  provider: EmailProviderType;
  enabled: boolean;
  fromName: string;
  fromEmail: string;
  replyToEmail: string;
  sendingDomain: string;
  webhookUrl: string;
  apiKey: string;
  dnsChecklist: {
    spfRecord: string;
    dkimRecord: string;
    dmarcRecord: string;
    domainVerified: boolean;
  };
  connectionStatus: 'connected' | 'awaiting_configuration' | 'disconnected';
  lastVerifiedAt?: string;
  lastError?: string;
}

const DEFAULT_EMAIL_CONFIG: EmailProviderConfig = {
  provider: process.env.RESEND_API_KEY
    ? 'resend'
    : process.env.SENDGRID_API_KEY
      ? 'sendgrid'
      : process.env.POSTMARK_SERVER_TOKEN
        ? 'postmark'
        : 'none',
  enabled: Boolean(
    process.env.RESEND_API_KEY || process.env.SENDGRID_API_KEY || process.env.POSTMARK_SERVER_TOKEN
  ),
  fromName: 'WEALVANO CLOTHING',
  fromEmail: 'support@wealvano.com',
  replyToEmail: 'support@wealvano.com',
  sendingDomain: 'wealvano.com',
  webhookUrl: '',
  apiKey:
    process.env.RESEND_API_KEY ||
    process.env.SENDGRID_API_KEY ||
    process.env.POSTMARK_SERVER_TOKEN ||
    '',
  dnsChecklist: {
    spfRecord: 'v=spf1 include:_spf.wealvano-mail.com ~all',
    dkimRecord: 'wealvano._domainkey TXT "v=DKIM1; k=rsa; p=..."',
    dmarcRecord: '_dmarc TXT "v=DMARC1; p=quarantine; rua=mailto:support@wealvano.com"',
    domainVerified: false,
  },
  connectionStatus: 'awaiting_configuration',
};

function readPaymentConfig(): ProviderConfig {
  try {
    if (fs.existsSync(PAYMENT_CONFIG_PATH)) {
      const raw = fs.readFileSync(PAYMENT_CONFIG_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      return {
        stripe: { ...DEFAULT_PAYMENT_CONFIG.stripe, ...(parsed.stripe || {}) },
        paystack: { ...DEFAULT_PAYMENT_CONFIG.paystack, ...(parsed.paystack || {}) },
        paypal: { ...DEFAULT_PAYMENT_CONFIG.paypal, ...(parsed.paypal || {}) },
        bankTransfer: { ...DEFAULT_PAYMENT_CONFIG.bankTransfer, ...(parsed.bankTransfer || {}) },
        customMethods: Array.isArray(parsed.customMethods)
          ? parsed.customMethods.filter(
              (m: unknown): m is CustomPaymentMethod =>
                Boolean(m && typeof m === 'object' && typeof (m as CustomPaymentMethod).id === 'string' && typeof (m as CustomPaymentMethod).name === 'string')
            )
          : [],
      };
    }
  } catch (err) {
    console.error('Failed to read payment config:', err);
  }
  return structuredClone(DEFAULT_PAYMENT_CONFIG);
}

function writePaymentConfig(config: ProviderConfig): void {
  fs.writeFileSync(PAYMENT_CONFIG_PATH, JSON.stringify(config, null, 2), { encoding: 'utf8', mode: 0o600 });
}

function readEmailConfig(): EmailProviderConfig {
  try {
    if (fs.existsSync(EMAIL_CONFIG_PATH)) {
      const raw = fs.readFileSync(EMAIL_CONFIG_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_EMAIL_CONFIG,
        ...parsed,
        dnsChecklist: {
          ...DEFAULT_EMAIL_CONFIG.dnsChecklist,
          ...(parsed.dnsChecklist || {}),
        },
      };
    }
  } catch (err) {
    console.error('Failed to read email config:', err);
  }
  return structuredClone(DEFAULT_EMAIL_CONFIG);
}

function writeEmailConfig(config: EmailProviderConfig): void {
  fs.writeFileSync(EMAIL_CONFIG_PATH, JSON.stringify(config, null, 2), { encoding: 'utf8', mode: 0o600 });
}

function maskSecret(secret: string): string {
  if (!secret || secret.length < 6) return secret ? '••••••' : '';
  return `${secret.slice(0, 4)}••••••••${secret.slice(-4)}`;
}

function isSafeHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host === '169.254.169.254' ||
      host === '::1'
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function dispatchRealEmail(
  cfg: EmailProviderConfig,
  params: { to: string; subject: string; html: string }
): Promise<{ ok: boolean; error?: string; providerId?: string }> {
  if (!cfg.enabled || cfg.provider === 'none' || !cfg.fromEmail) {
    return { ok: false, error: 'Email provider is awaiting configuration.' };
  }
  if (!cfg.apiKey && cfg.provider !== 'custom_webhook') {
    return { ok: false, error: 'Email provider API key is missing.' };
  }

  try {
    if (cfg.provider === 'resend') {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `${cfg.fromName} <${cfg.fromEmail}>`,
          to: [params.to],
          reply_to: cfg.replyToEmail || cfg.fromEmail,
          subject: params.subject,
          html: params.html,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!res.ok) {
        return { ok: false, error: data.message || `Resend returned status ${res.status}` };
      }
      return { ok: true, providerId: data.id };
    }

    if (cfg.provider === 'sendgrid') {
      const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: params.to }] }],
          from: { email: cfg.fromEmail, name: cfg.fromName },
          reply_to: { email: cfg.replyToEmail || cfg.fromEmail },
          subject: params.subject,
          content: [{ type: 'text/html', value: params.html }],
        }),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        return { ok: false, error: text || `SendGrid returned status ${res.status}` };
      }
      return { ok: true, providerId: res.headers.get('x-message-id') || 'sendgrid-accepted' };
    }

    if (cfg.provider === 'postmark') {
      const res = await fetch('https://api.postmarkapp.com/email', {
        method: 'POST',
        headers: {
          'X-Postmark-Server-Token': cfg.apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          From: `${cfg.fromName} <${cfg.fromEmail}>`,
          To: params.to,
          ReplyTo: cfg.replyToEmail || cfg.fromEmail,
          Subject: params.subject,
          HtmlBody: params.html,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { MessageID?: string; Message?: string };
      if (!res.ok) {
        return { ok: false, error: data.Message || `Postmark returned status ${res.status}` };
      }
      return { ok: true, providerId: data.MessageID };
    }

    if (cfg.provider === 'custom_webhook') {
      if (!isSafeHttpsUrl(cfg.webhookUrl)) {
        return { ok: false, error: 'Custom webhook must be a valid public HTTPS endpoint.' };
      }
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
      const res = await fetch(cfg.webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          fromName: cfg.fromName,
          fromEmail: cfg.fromEmail,
          replyTo: cfg.replyToEmail || cfg.fromEmail,
          to: params.to,
          subject: params.subject,
          html: params.html,
        }),
      });
      if (!res.ok) {
        return { ok: false, error: `Webhook returned HTTP ${res.status}` };
      }
      return { ok: true, providerId: `webhook-${Date.now()}` };
    }

    return { ok: false, error: 'Unsupported email provider' };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach email provider API',
    };
  }
}

async function verifyAdminBearer(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  const apiKey = loadFirebaseApiKey();
  if (!apiKey) {
    res.status(500).json({ error: 'Firebase configuration missing on server' });
    return;
  }

  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!response.ok) {
      res.status(401).json({ error: 'Invalid or expired session token' });
      return;
    }
    const data = (await response.json()) as {
      users?: Array<{ email?: string; emailVerified?: boolean; localId?: string }>;
    };
    const user = data.users?.[0];
    const normalizedEmail = (user?.email || '').trim().toLowerCase();
    if (!user || !user.emailVerified || !ADMIN_EMAILS.has(normalizedEmail)) {
      res.status(403).json({ error: 'Administrator access required' });
      return;
    }
    next();
  } catch {
    res.status(500).json({ error: 'Failed to verify administrator token' });
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  app.use('/uploads', express.static(UPLOAD_DIR));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Public payment methods metadata (NEVER leaks secrets)
  app.get('/api/payments/methods', (_req, res) => {
    const cfg = readPaymentConfig();
    res.json({
      stripe: {
        enabled: cfg.stripe.enabled && Boolean(cfg.stripe.secretKey && cfg.stripe.publishableKey),
        mode: cfg.stripe.mode,
        publishableKey: cfg.stripe.publishableKey,
      },
      paystack: {
        enabled: cfg.paystack.enabled && Boolean(cfg.paystack.secretKey && cfg.paystack.publicKey),
        mode: cfg.paystack.mode,
        publicKey: cfg.paystack.publicKey,
      },
      paypal: {
        enabled: cfg.paypal.enabled && Boolean(cfg.paypal.clientSecret && cfg.paypal.clientId),
        mode: cfg.paypal.mode,
        clientId: cfg.paypal.clientId,
      },
      bankTransfer: {
        enabled: cfg.bankTransfer.enabled,
        accountName: cfg.bankTransfer.accountName,
        bankName: cfg.bankTransfer.bankName,
        accountReference: cfg.bankTransfer.accountReference,
        instructions: cfg.bankTransfer.instructions,
      },
      customMethods: cfg.customMethods.filter((m) => m.enabled),
    });
  });

  // Admin: read masked payment configuration
  app.get('/api/admin/payment-config', verifyAdminBearer, (_req, res) => {
    const cfg = readPaymentConfig();
    res.json({
      stripe: {
        enabled: cfg.stripe.enabled,
        mode: cfg.stripe.mode,
        publishableKey: cfg.stripe.publishableKey,
        hasSecretKey: Boolean(cfg.stripe.secretKey),
        secretKeyMasked: maskSecret(cfg.stripe.secretKey),
      },
      paystack: {
        enabled: cfg.paystack.enabled,
        mode: cfg.paystack.mode,
        publicKey: cfg.paystack.publicKey,
        hasSecretKey: Boolean(cfg.paystack.secretKey),
        secretKeyMasked: maskSecret(cfg.paystack.secretKey),
      },
      paypal: {
        enabled: cfg.paypal.enabled,
        mode: cfg.paypal.mode,
        clientId: cfg.paypal.clientId,
        hasClientSecret: Boolean(cfg.paypal.clientSecret),
        clientSecretMasked: maskSecret(cfg.paypal.clientSecret),
      },
      bankTransfer: cfg.bankTransfer,
      customMethods: cfg.customMethods,
    });
  });

  // Admin: update payment configuration securely on server
  app.put('/api/admin/payment-config', verifyAdminBearer, (req, res) => {
    const current = readPaymentConfig();
    const body = req.body || {};

    const customMethods: CustomPaymentMethod[] = Array.isArray(body.customMethods)
      ? body.customMethods
          .slice(0, 20)
          .map((raw: unknown): CustomPaymentMethod | null => {
            if (!raw || typeof raw !== 'object') return null;
            const entry = raw as Record<string, unknown>;
            const name = String(entry.name || '').trim().slice(0, 80);
            const rawId = String(entry.id || name)
              .toLowerCase()
              .replace(/[^a-z0-9-]+/g, '-')
              .replace(/(^-|-$)/g, '')
              .slice(0, 40);
            if (!name || !rawId) return null;
            return {
              id: rawId,
              name,
              description: String(entry.description || '').trim().slice(0, 240),
              instructions: String(entry.instructions || '').trim().slice(0, 600),
              accountDetails: String(entry.accountDetails || '').trim().slice(0, 300),
              enabled: entry.enabled !== false,
            };
          })
          .filter((item: CustomPaymentMethod | null): item is CustomPaymentMethod => item !== null)
      : current.customMethods;

    const updated: ProviderConfig = {
      stripe: {
        enabled: Boolean(body.stripe?.enabled),
        mode: body.stripe?.mode === 'live' ? 'live' : 'test',
        publishableKey: String(body.stripe?.publishableKey ?? current.stripe.publishableKey).trim(),
        secretKey: body.stripe?.secretKey ? String(body.stripe.secretKey).trim() : current.stripe.secretKey,
      },
      paystack: {
        enabled: Boolean(body.paystack?.enabled),
        mode: body.paystack?.mode === 'live' ? 'live' : 'test',
        publicKey: String(body.paystack?.publicKey ?? current.paystack.publicKey).trim(),
        secretKey: body.paystack?.secretKey ? String(body.paystack.secretKey).trim() : current.paystack.secretKey,
      },
      paypal: {
        enabled: Boolean(body.paypal?.enabled),
        mode: body.paypal?.mode === 'live' ? 'live' : 'sandbox',
        clientId: String(body.paypal?.clientId ?? current.paypal.clientId).trim(),
        clientSecret: body.paypal?.clientSecret ? String(body.paypal.clientSecret).trim() : current.paypal.clientSecret,
      },
      bankTransfer: {
        enabled: body.bankTransfer?.enabled !== undefined ? Boolean(body.bankTransfer.enabled) : current.bankTransfer.enabled,
        accountName: String(body.bankTransfer?.accountName ?? current.bankTransfer.accountName).trim(),
        bankName: String(body.bankTransfer?.bankName ?? current.bankTransfer.bankName).trim(),
        accountReference: String(body.bankTransfer?.accountReference ?? current.bankTransfer.accountReference).trim(),
        instructions: String(body.bankTransfer?.instructions ?? current.bankTransfer.instructions).trim(),
      },
      customMethods,
    };

    writePaymentConfig(updated);
    res.json({ ok: true });
  });

  // Admin: read masked email provider configuration
  app.get('/api/admin/email-config', verifyAdminBearer, (_req, res) => {
    const cfg = readEmailConfig();
    res.json({
      provider: cfg.provider,
      enabled: cfg.enabled,
      fromName: cfg.fromName,
      fromEmail: cfg.fromEmail,
      replyToEmail: cfg.replyToEmail,
      sendingDomain: cfg.sendingDomain,
      webhookUrl: cfg.webhookUrl,
      hasApiKey: Boolean(cfg.apiKey),
      apiKeyMasked: maskSecret(cfg.apiKey),
      dnsChecklist: cfg.dnsChecklist,
      connectionStatus:
        !cfg.enabled || cfg.provider === 'none' || (!cfg.apiKey && cfg.provider !== 'custom_webhook')
          ? 'awaiting_configuration'
          : cfg.connectionStatus,
      lastVerifiedAt: cfg.lastVerifiedAt,
      lastError: cfg.lastError,
    });
  });

  // Admin: update email provider configuration strictly server-side
  app.put('/api/admin/email-config', verifyAdminBearer, (req, res) => {
    const current = readEmailConfig();
    const body = req.body || {};
    const validProviders: EmailProviderType[] = ['none', 'resend', 'sendgrid', 'postmark', 'custom_webhook'];
    const provider: EmailProviderType = validProviders.includes(body.provider)
      ? body.provider
      : current.provider;

    const apiKey = body.apiKey ? String(body.apiKey).trim() : current.apiKey;
    const webhookUrl = String(body.webhookUrl ?? current.webhookUrl).trim();
    if (provider === 'custom_webhook' && webhookUrl && !isSafeHttpsUrl(webhookUrl)) {
      res.status(400).json({ error: 'Custom email webhook URL must be a public HTTPS URL' });
      return;
    }

    const enabled = Boolean(body.enabled) && provider !== 'none';
    const nextCfg: EmailProviderConfig = {
      provider,
      enabled,
      fromName: String(body.fromName ?? current.fromName).trim() || 'WEALVANO CLOTHING',
      fromEmail: String(body.fromEmail ?? current.fromEmail).trim(),
      replyToEmail: String(body.replyToEmail ?? current.replyToEmail).trim(),
      sendingDomain: String(body.sendingDomain ?? current.sendingDomain).trim(),
      webhookUrl,
      apiKey,
      dnsChecklist: {
        spfRecord: String(body.dnsChecklist?.spfRecord ?? current.dnsChecklist.spfRecord).trim(),
        dkimRecord: String(body.dnsChecklist?.dkimRecord ?? current.dnsChecklist.dkimRecord).trim(),
        dmarcRecord: String(body.dnsChecklist?.dmarcRecord ?? current.dnsChecklist.dmarcRecord).trim(),
        domainVerified: Boolean(body.dnsChecklist?.domainVerified ?? current.dnsChecklist.domainVerified),
      },
      connectionStatus:
        !enabled || (!apiKey && provider !== 'custom_webhook')
          ? 'awaiting_configuration'
          : current.connectionStatus === 'connected'
            ? 'connected'
            : 'awaiting_configuration',
      lastVerifiedAt: current.lastVerifiedAt,
      lastError: undefined,
    };

    writeEmailConfig(nextCfg);
    res.json({ ok: true });
  });

  // Admin: send a real verification test email
  app.post('/api/emails/test', verifyAdminBearer, async (req, res) => {
    const { to, subject, html } = req.body || {};
    if (typeof to !== 'string' || !to.includes('@')) {
      res.status(400).json({ error: 'Enter a valid recipient email address for the test send.' });
      return;
    }
    const cfg = readEmailConfig();
    const result = await dispatchRealEmail(cfg, {
      to: to.trim(),
      subject: typeof subject === 'string' && subject.trim() ? subject.trim() : 'WEALVANO Test Email Verification',
      html:
        typeof html === 'string' && html.trim()
          ? html
          : '<p>WEALVANO CLOTHING mail provider configuration verified successfully.</p>',
    });

    const updated = { ...cfg };
    if (result.ok) {
      updated.connectionStatus = 'connected';
      updated.lastVerifiedAt = new Date().toISOString();
      updated.lastError = undefined;
      writeEmailConfig(updated);
      res.json({ ok: true, providerId: result.providerId, status: 'connected' });
    } else {
      updated.connectionStatus =
        !cfg.enabled || cfg.provider === 'none' ? 'awaiting_configuration' : 'disconnected';
      updated.lastError = result.error;
      writeEmailConfig(updated);
      res.status(400).json({ ok: false, error: result.error, status: updated.connectionStatus });
    }
  });

  // Transactional email trigger (checkout confirmation, dispatch, return, etc.)
  app.post('/api/emails/transactional', async (req, res) => {
    const { to, subject, html } = req.body || {};
    if (typeof to !== 'string' || !to.includes('@') || typeof subject !== 'string' || typeof html !== 'string') {
      res.status(400).json({ error: 'Invalid transactional email payload' });
      return;
    }
    const cfg = readEmailConfig();
    if (!cfg.enabled || cfg.provider === 'none' || (!cfg.apiKey && cfg.provider !== 'custom_webhook')) {
      res.json({
        sent: false,
        status: 'awaiting_configuration',
        message: 'Email provider is awaiting administrator configuration.',
      });
      return;
    }
    const result = await dispatchRealEmail(cfg, { to: to.trim(), subject: subject.slice(0, 200), html });
    if (!result.ok) {
      res.json({ sent: false, status: 'failed', error: result.error });
      return;
    }
    res.json({ sent: true, status: 'sent', providerId: result.providerId });
  });

  // Admin: batch dispatch campaign emails
  app.post('/api/emails/campaign', verifyAdminBearer, async (req, res) => {
    const { recipients, subject, html } = req.body || {};
    if (!Array.isArray(recipients) || recipients.length === 0 || typeof subject !== 'string' || typeof html !== 'string') {
      res.status(400).json({ error: 'Recipients, subject, and HTML body are required' });
      return;
    }
    const cfg = readEmailConfig();
    if (!cfg.enabled || cfg.provider === 'none' || (!cfg.apiKey && cfg.provider !== 'custom_webhook')) {
      res.status(400).json({
        error: 'Configure and enable an email provider (Resend, SendGrid, Postmark, or Webhook) in Settings > Email Settings before sending campaigns.',
      });
      return;
    }

    const capped = recipients
      .map((r) => String(r).trim().toLowerCase())
      .filter((e) => e.includes('@'))
      .slice(0, 200);

    let deliveredCount = 0;
    let failedCount = 0;
    const errors: string[] = [];

    for (const email of capped) {
      const result = await dispatchRealEmail(cfg, { to: email, subject, html });
      if (result.ok) deliveredCount += 1;
      else {
        failedCount += 1;
        if (result.error && errors.length < 3) errors.push(`${email}: ${result.error}`);
      }
    }

    res.json({
      ok: deliveredCount > 0,
      recipientCount: capped.length,
      deliveredCount,
      failedCount,
      errors,
    });
  });

  // Server-side payment initialization / verification (no fake success responses)
  app.post('/api/payments/process', async (req, res) => {
    const { provider, orderNumber, amount, currency = 'GBP', customerEmail } = req.body || {};
    if (!provider || !orderNumber || typeof amount !== 'number' || amount <= 0 || !customerEmail) {
      res.status(400).json({ error: 'Missing required payment fields' });
      return;
    }

    const cfg = readPaymentConfig();

    if (provider === 'bank_transfer') {
      if (!cfg.bankTransfer.enabled) {
        res.status(400).json({ error: 'Bank transfer payment method is currently disabled' });
        return;
      }
      const ref = `WLV-TRF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      res.json({
        ok: true,
        provider: 'bank_transfer',
        paymentStatus: 'awaiting_payment',
        paymentReference: ref,
        instructions: cfg.bankTransfer,
        message: 'Order recorded. Payment is awaiting bank transfer confirmation.',
      });
      return;
    }

    if (provider === 'stripe') {
      if (!cfg.stripe.enabled || !cfg.stripe.secretKey) {
        res.status(400).json({
          error: 'Stripe credentials are not configured by the store administrator. Select Bank Transfer or configure Stripe API keys in Admin.',
        });
        return;
      }
      try {
        const params = new URLSearchParams({
          amount: String(Math.round(amount * 100)),
          currency: String(currency).toLowerCase(),
          'metadata[orderNumber]': String(orderNumber),
          receipt_email: String(customerEmail),
          'automatic_payment_methods[enabled]': 'true',
        });
        const stripeRes = await fetch('https://api.stripe.com/v1/payment_intents', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.stripe.secretKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
        });
        const stripeData = (await stripeRes.json()) as { id?: string; client_secret?: string; error?: { message?: string } };
        if (!stripeRes.ok || !stripeData.id) {
          res.status(402).json({
            error: stripeData.error?.message || 'Stripe could not create a payment intent with the configured credentials.',
          });
          return;
        }
        res.json({
          ok: true,
          provider: 'stripe',
          paymentStatus: 'awaiting_payment',
          paymentReference: stripeData.id,
          clientSecret: stripeData.client_secret,
          message: 'Stripe PaymentIntent initialized. Complete authorization with your card details to finalize payment.',
        });
        return;
      } catch {
        res.status(502).json({ error: 'Unable to reach Stripe payment gateway.' });
        return;
      }
    }

    if (provider === 'paystack') {
      if (!cfg.paystack.enabled || !cfg.paystack.secretKey) {
        res.status(400).json({
          error: 'Paystack credentials are not configured by the store administrator.',
        });
        return;
      }
      try {
        const psRes = await fetch('https://api.paystack.co/transaction/initialize', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.paystack.secretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: customerEmail,
            amount: Math.round(amount * 100),
            currency: String(currency || 'NGN').toUpperCase(),
            reference: `${orderNumber}-${Date.now()}`,
          }),
        });
        const psData = (await psRes.json()) as {
          status?: boolean;
          message?: string;
          data?: { authorization_url?: string; reference?: string };
        };
        if (!psRes.ok || !psData.status) {
          res.status(402).json({ error: psData.message || 'Paystack initialization failed.' });
          return;
        }
        res.json({
          ok: true,
          provider: 'paystack',
          paymentStatus: 'awaiting_payment',
          paymentReference: psData.data?.reference || orderNumber,
          authorizationUrl: psData.data?.authorization_url,
          message: 'Paystack checkout session created. Redirect to authorize payment.',
        });
        return;
      } catch {
        res.status(502).json({ error: 'Unable to reach Paystack gateway.' });
        return;
      }
    }

    if (provider === 'paypal') {
      if (!cfg.paypal.enabled || !cfg.paypal.clientId || !cfg.paypal.clientSecret) {
        res.status(400).json({
          error: 'PayPal credentials are not configured by the store administrator.',
        });
        return;
      }
      const baseUrl = cfg.paypal.mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
      try {
        const auth = Buffer.from(`${cfg.paypal.clientId}:${cfg.paypal.clientSecret}`).toString('base64');
        const tokenRes = await fetch(`${baseUrl}/v1/oauth2/token`, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: 'grant_type=client_credentials',
        });
        const tokenData = (await tokenRes.json()) as { access_token?: string; error_description?: string };
        if (!tokenRes.ok || !tokenData.access_token) {
          res.status(402).json({ error: tokenData.error_description || 'PayPal authentication failed.' });
          return;
        }
        const orderRes = await fetch(`${baseUrl}/v2/checkout/orders`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${tokenData.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            intent: 'CAPTURE',
            purchase_units: [
              {
                reference_id: orderNumber,
                amount: { currency_code: currency, value: amount.toFixed(2) },
              },
            ],
          }),
        });
        const orderData = (await orderRes.json()) as {
          id?: string;
          links?: Array<{ rel: string; href: string }>;
          message?: string;
        };
        if (!orderRes.ok || !orderData.id) {
          res.status(402).json({ error: orderData.message || 'PayPal order creation failed.' });
          return;
        }
        const approveLink = orderData.links?.find((l) => l.rel === 'approve')?.href;
        res.json({
          ok: true,
          provider: 'paypal',
          paymentStatus: 'awaiting_payment',
          paymentReference: orderData.id,
          authorizationUrl: approveLink,
          message: 'PayPal order initialized. Authorize payment to complete.',
        });
        return;
      } catch {
        res.status(502).json({ error: 'Unable to reach PayPal gateway.' });
        return;
      }
    }

    const customId = typeof provider === 'string' && provider.startsWith('custom:')
      ? provider.slice('custom:'.length)
      : String(provider);
    const customMethod = cfg.customMethods.find((m) => m.id === customId);
    if (customMethod) {
      if (!customMethod.enabled) {
        res.status(400).json({ error: `${customMethod.name} is currently disabled.` });
        return;
      }
      const ref = `WLV-PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      res.json({
        ok: true,
        provider: `custom:${customMethod.id}`,
        paymentStatus: 'awaiting_payment',
        paymentReference: ref,
        customInstructions: {
          name: customMethod.name,
          accountDetails: customMethod.accountDetails,
          instructions: customMethod.instructions,
        },
        message: `Order recorded with ${customMethod.name}. Follow the payment instructions to complete settlement.`,
      });
      return;
    }

    res.status(400).json({ error: 'Unsupported payment provider' });
  });

  app.get('/api/geo', (req, res) => {
    const headerCountry =
      req.headers['x-appengine-country'] ||
      req.headers['cf-ipcountry'] ||
      req.headers['x-vercel-ip-country'] ||
      req.headers['x-country-code'] ||
      req.headers['x-geo-country'] ||
      req.headers['fastly-client-country'];

    const rawCode = Array.isArray(headerCountry)
      ? headerCountry[0]
      : typeof headerCountry === 'string'
        ? headerCountry.trim().toUpperCase()
        : '';

    const normalizedCode =
      rawCode && rawCode !== 'ZZ' && rawCode !== 'XX' && rawCode !== 'T1' ? rawCode : null;

    const acceptLang = String(req.headers['accept-language'] || '').split(',')[0] || '';
    const langParts = acceptLang.trim().split(/[-_]/);
    const langRegion = langParts.length > 1 ? langParts[langParts.length - 1].toUpperCase() : null;

    const mapCode = (code: string | null) => {
      if (!code) return null;
      if (code === 'NG') return 'NG';
      if (code === 'GB' || code === 'UK') return 'GB';
      if (code === 'US') return 'US';
      if (code === 'CA') return 'CA';
      if (
        ['FR', 'DE', 'IT', 'ES', 'NL', 'BE', 'IE', 'PT', 'AT', 'FI', 'GR', 'PL', 'SE', 'DK', 'CH', 'NO'].includes(code)
      ) {
        return 'EU';
      }
      return null;
    };

    const detectedRegion = mapCode(normalizedCode) || mapCode(langRegion);
    res.json({
      ok: true,
      countryCode: normalizedCode || langRegion,
      detectedRegion,
      source: normalizedCode ? 'header' : langRegion ? 'accept-language' : 'none',
    });
  });

  // Admin: server-side refund execution (Stripe, Paystack, PayPal, or verified manual reference)
  app.post('/api/payments/refund', verifyAdminBearer, async (req, res) => {
    const { provider, paymentReference, amount, manualReference, currency = 'GBP' } = req.body || {};
    if (typeof amount !== 'number' || amount <= 0) {
      res.status(400).json({ error: 'Valid positive refund amount is required.' });
      return;
    }

    if (manualReference && typeof manualReference === 'string' && manualReference.trim()) {
      res.json({
        ok: true,
        refundStatus: 'refunded',
        refundReference: manualReference.trim(),
        message: 'Verified manual refund reference recorded.',
      });
      return;
    }

    const cfg = readPaymentConfig();

    if (provider === 'stripe') {
      if (!cfg.stripe.secretKey || !paymentReference) {
        res.status(400).json({
          error: 'Stripe secret key and PaymentIntent reference (pi_...) are required to process an automatic refund, or supply a verified manual refund reference.',
        });
        return;
      }
      try {
        const params = new URLSearchParams({
          payment_intent: String(paymentReference),
          amount: String(Math.round(amount * 100)),
        });
        const stRes = await fetch('https://api.stripe.com/v1/refunds', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.stripe.secretKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
        });
        const stData = (await stRes.json()) as { id?: string; error?: { message?: string } };
        if (!stRes.ok || !stData.id) {
          res.status(402).json({ error: stData.error?.message || 'Stripe refund request rejected.' });
          return;
        }
        res.json({
          ok: true,
          refundStatus: 'refunded',
          refundReference: stData.id,
          message: `Stripe refund ${stData.id} confirmed.`,
        });
        return;
      } catch {
        res.status(502).json({ error: 'Unable to reach Stripe refund API.' });
        return;
      }
    }

    if (provider === 'paystack') {
      if (!cfg.paystack.secretKey || !paymentReference) {
        res.status(400).json({
          error: 'Paystack secret key and transaction reference are required, or supply a verified manual refund reference.',
        });
        return;
      }
      try {
        const psRes = await fetch('https://api.paystack.co/refund', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.paystack.secretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            transaction: String(paymentReference),
            amount: Math.round(amount * 100),
          }),
        });
        const psData = (await psRes.json()) as { status?: boolean; message?: string; data?: { id?: number | string } };
        if (!psRes.ok || !psData.status) {
          res.status(402).json({ error: psData.message || 'Paystack refund rejected.' });
          return;
        }
        res.json({
          ok: true,
          refundStatus: 'refunded',
          refundReference: String(psData.data?.id || `PS-REF-${Date.now()}`),
          message: 'Paystack refund initiated and verified.',
        });
        return;
      } catch {
        res.status(502).json({ error: 'Unable to reach Paystack refund API.' });
        return;
      }
    }

    if (provider === 'paypal') {
      if (!cfg.paypal.clientId || !cfg.paypal.clientSecret || !paymentReference) {
        res.status(400).json({
          error: 'PayPal credentials and Capture ID are required, or supply a verified manual refund reference.',
        });
        return;
      }
      const baseUrl = cfg.paypal.mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
      try {
        const auth = Buffer.from(`${cfg.paypal.clientId}:${cfg.paypal.clientSecret}`).toString('base64');
        const tokenRes = await fetch(`${baseUrl}/v1/oauth2/token`, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: 'grant_type=client_credentials',
        });
        const tokenData = (await tokenRes.json()) as { access_token?: string };
        if (!tokenRes.ok || !tokenData.access_token) {
          res.status(402).json({ error: 'PayPal authentication failed during refund.' });
          return;
        }
        const rfRes = await fetch(`${baseUrl}/v2/payments/captures/${encodeURIComponent(String(paymentReference))}/refund`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${tokenData.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: { currency_code: String(currency || 'GBP').toUpperCase(), value: amount.toFixed(2) },
          }),
        });
        const rfData = (await rfRes.json()) as { id?: string; message?: string };
        if (!rfRes.ok || !rfData.id) {
          res.status(402).json({ error: rfData.message || 'PayPal refund rejected (verify Capture ID).' });
          return;
        }
        res.json({
          ok: true,
          refundStatus: 'refunded',
          refundReference: rfData.id,
          message: `PayPal refund ${rfData.id} confirmed.`,
        });
        return;
      } catch {
        res.status(502).json({ error: 'Unable to reach PayPal refund API.' });
        return;
      }
    }

    res.status(400).json({
      error: 'Provide a verified manual bank/settlement refund reference to complete this refund.',
    });
  });

  // Admin: upload product or campaign image to public/uploads
  app.post('/api/admin/upload-image', verifyAdminBearer, (req, res) => {
    const { filename, dataUrl } = req.body || {};
    if (typeof filename !== 'string' || typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'Invalid upload payload' });
      return;
    }
    const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      res.status(400).json({ error: 'Only PNG, JPEG, and WebP images are supported' });
      return;
    }
    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 5 * 1024 * 1024) {
      res.status(400).json({ error: 'Image must be smaller than 5MB' });
      return;
    }
    const safeBase = path
      .basename(filename, path.extname(filename))
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40) || 'wealvano_asset';
    const outName = `${safeBase}_${Date.now()}.${ext}`;
    fs.writeFileSync(path.join(UPLOAD_DIR, outName), buffer);
    res.json({ url: `/uploads/${outName}` });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
        watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res) => {
      if (
        req.path.startsWith('/assets/') ||
        req.path.startsWith('/src/') ||
        /\.(js|mjs|css|map|png|jpg|jpeg|webp|svg|ico|woff2?)$/i.test(req.path)
      ) {
        res.status(404).end();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WEALVANO server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
