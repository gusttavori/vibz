const dns = require('dns').promises;

const DEFAULT_DISPOSABLE_DOMAINS = [
    'mailinator.com', 'yopmail.com', 'yopmail.net', 'guerrillamail.com',
    'guerrillamailblock.com', '10minutemail.com', '10minutemail.net',
    'tempmail.com', 'temp-mail.org', 'throwawaymail.com', 'trashmail.com',
    'sharklasers.com', 'getnada.com', 'maildrop.cc', 'fakeinbox.com',
    'dispostable.com', 'mintemail.com', 'emailondeck.com', 'mohmal.com',
    'tempail.com', 'burnermail.io', 'mytemp.email'
];

let disposableSet;
try {
    const pkgList = require('disposable-email-domains');
    disposableSet = new Set([...DEFAULT_DISPOSABLE_DOMAINS, ...pkgList.map((d) => d.toLowerCase())]);
} catch {
    disposableSet = new Set(DEFAULT_DISPOSABLE_DOMAINS);
}

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

const resolveMxWithTimeout = (domain, timeoutMs = 4000) => {
    return Promise.race([
        dns.resolveMx(domain),
        new Promise((_, reject) =>
            setTimeout(() => reject(Object.assign(new Error('DNS timeout'), { code: 'ETIMEOUT' })), timeoutMs)
        )
    ]);
};

/**
 * Valida se o e-mail não é descartável e se o domínio possui servidor de e-mail (MX).
 * Obs.: a única prova definitiva de que a caixa postal existe e pertence à pessoa é o OTP.
 */
async function validateEmailDomain(rawEmail) {
    const email = normalizeEmail(rawEmail);
    const parts = email.split('@');

    if (parts.length !== 2 || !parts[0] || !parts[1]) {
        return { valid: false, reason: 'Formato de e-mail inválido.' };
    }

    const domain = parts[1];

    if (disposableSet.has(domain)) {
        return { valid: false, reason: 'E-mails temporários ou descartáveis não são permitidos.' };
    }

    try {
        const records = await resolveMxWithTimeout(domain);
        if (!Array.isArray(records) || records.length === 0) {
            return { valid: false, reason: 'Este domínio de e-mail não recebe mensagens.' };
        }
        return { valid: true, email };
    } catch (err) {
        if (err.code === 'ENOTFOUND' || err.code === 'ENODATA' || err.code === 'EBADNAME') {
            return { valid: false, reason: 'O domínio deste e-mail não existe ou não aceita e-mails.' };
        }
        return { valid: false, reason: 'Não foi possível verificar o domínio do e-mail agora. Tente novamente.' };
    }
}

module.exports = {
    normalizeEmail,
    validateEmailDomain
};