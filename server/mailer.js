'use strict';
// Outgoing email. With SMTP_HOST set, mail goes through that server; otherwise it is written to DATA_DIR/outbox (development).
const fs = require('node:fs');
const path = require('node:path');
const { DATA_DIR } = require('./db');

const APP_NAME = process.env.APP_NAME || 'Sahl';
const APP_URL = (process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, '');
let transport = null;
if (process.env.SMTP_HOST) {
  const nodemailer = require('nodemailer');
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), secure: process.env.SMTP_SECURE === '1',
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
}
const FROM = process.env.MAIL_FROM || (process.env.SMTP_USER && /@/.test(process.env.SMTP_USER) ? `${APP_NAME} <${process.env.SMTP_USER}>` : `${APP_NAME} <no-reply@localhost>`);

const T = {
  verify: {
    fr: ['Confirmez votre adresse e-mail', 'Bienvenue sur {app}. Pour activer votre compte, ouvrez ce lien (valable 48 heures) :', 'Confirmer mon adresse'],
    ar: ['أكّد بريدك الإلكتروني', 'مرحبًا بك في {app}. لتفعيل حسابك، افتح هذا الرابط (صالح 48 ساعة):', 'تأكيد بريدي'],
    en: ['Confirm your email address', 'Welcome to {app}. To activate your account, open this link (valid 48 hours):', 'Confirm my email'],
  },
  reset: {
    fr: ['Nouveau mot de passe', 'Une demande de nouveau mot de passe a été faite pour votre compte {app}. Ouvrez ce lien (valable 1 heure). Si ce n’est pas vous, ignorez ce message.', 'Choisir un nouveau mot de passe'],
    ar: ['كلمة مرور جديدة', 'تم طلب كلمة مرور جديدة لحسابك في {app}. افتح هذا الرابط (صالح ساعة واحدة). إذا لم تكن أنت، تجاهل هذه الرسالة.', 'اختيار كلمة مرور جديدة'],
    en: ['New password', 'A new password was requested for your {app} account. Open this link (valid 1 hour). If this was not you, ignore this message.', 'Choose a new password'],
  },
  invite: {
    fr: ['Invitation à rejoindre {org}', '{who} vous invite à rejoindre « {org} » sur {app}. Ouvrez ce lien (valable 7 jours) pour créer votre accès :', 'Rejoindre {org}'],
    ar: ['دعوة للانضمام إلى {org}', 'يدعوك {who} للانضمام إلى «{org}» على {app}. افتح هذا الرابط (صالح 7 أيام) لإنشاء حسابك:', 'الانضمام إلى {org}'],
    en: ['Invitation to join {org}', '{who} invites you to join “{org}” on {app}. Open this link (valid 7 days) to create your access:', 'Join {org}'],
  },
};
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function send(kind, to, lang, link, vars = {}) {
  const [subject, body, button] = (T[kind][lang] || T[kind].fr).map(x => fill(x, { app: APP_NAME, ...vars }));
  const url = APP_URL + link;
  const rtl = lang === 'ar';
  const text = `${body}\n\n${url}\n\n— ${APP_NAME}`;
  const html = `<div dir="${rtl ? 'rtl' : 'ltr'}" style="font-family:Segoe UI,Tahoma,Arial,sans-serif;font-size:16px;color:#16211d;max-width:520px">
    <p style="font-size:20px;font-weight:700;color:#0b5d4b">${esc(APP_NAME)}</p><p>${esc(body)}</p>
    <p><a href="${esc(url)}" style="display:inline-block;background:#0b5d4b;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${esc(button)}</a></p>
    <p style="font-size:13px;color:#5d6863">${esc(url)}</p></div>`;
  if (transport) return transport.sendMail({ from: FROM, to, subject, text, html });
  const dir = path.join(DATA_DIR, 'outbox'); fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, `${Date.now()}-${kind}-${String(to).replace(/[^a-z0-9@.]/gi, '_')}.txt`);
  fs.writeFileSync(f, `To: ${to}\nSubject: ${subject}\n\n${text}\n`);
  console.log(`[mail:outbox] ${kind} → ${to}: ${url}`);
  return { outbox: f };
}

module.exports = { send, APP_URL, APP_NAME, configured: () => !!transport };
