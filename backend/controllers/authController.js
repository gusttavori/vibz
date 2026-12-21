const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { OAuth2Client } = require('google-auth-library');
const { z } = require('zod');
const { createNotification } = require('../utils/notify');
const { normalizeEmail, validateEmailDomain } = require('../utils/emailValidator');

const googleClient = new OAuth2Client(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET
);

const isProduction = process.env.NODE_ENV === 'production';

const ALLOWED_ORIGINS = isProduction
    ? [
        'https://vibzeventos.vercel.app',
        'https://vibzeventos.com.br',
        'https://www.vibzeventos.com.br'
    ]
    : [
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        'https://vibzeventos.vercel.app',
        'https://vibzeventos.com.br',
        'https://www.vibzeventos.com.br'
    ];

const getSafeOrigin = (req) => {
    const reqOrigin = req.headers.origin;
    if (reqOrigin && ALLOWED_ORIGINS.includes(reqOrigin)) return reqOrigin;
    return process.env.FRONTEND_URL || (isProduction ? 'https://vibzeventos.com.br' : 'http://localhost:3000');
};

// ==========================================
// 🛡️ HELPERS DE SEGURANÇA (OTP / HASH / HTML / EMAIL)
// ==========================================

const OTP_EXPIRES_MS = 15 * 60 * 1000; // 15 minutos
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 segundos
const MAX_OTP_ATTEMPTS = 5;

const escapeHtml = (str = '') =>
    String(str).replace(/[&<>"']/g, (char) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[char]));

const normalizeValidatedEmail = (rawEmail) => {
    const fallback = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
    if (!fallback) return '';
    const normalized = normalizeEmail(fallback);
    return typeof normalized === 'string' && normalized.trim()
        ? normalized.trim().toLowerCase()
        : fallback;
};

const generateOtpCode = () => crypto.randomInt(100000, 1000000).toString();

const hashCode = (code) =>
    crypto.createHash('sha256').update(String(code)).digest('hex');

const safeCompareHash = (inputCode, storedHash) => {
    if (!storedHash || !inputCode) return false;
    const a = Buffer.from(hashCode(inputCode), 'hex');
    const b = Buffer.from(storedHash, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
};

const safeUserSelect = {
    id: true,
    name: true,
    email: true,
    isAdmin: true,
    emailVerified: true,
    stripeOnboardingComplete: true,
    profilePicture: true,
    coverPicture: true,
    bio: true,
    createdAt: true,
    updatedAt: true
};

// ==========================================
// 🛡️ ESQUEMAS DE VALIDAÇÃO ZOD
// ==========================================

const getFirstZodError = (error) =>
    error?.issues?.[0]?.message || error?.errors?.[0]?.message || 'Dados inválidos.';

const emailSchema = z.string().trim().toLowerCase().email('Formato de e-mail inválido.');

const registerSchema = z.object({
    name: z.string().trim().min(2, 'O nome deve ter no mínimo 2 caracteres.').max(120, 'Nome muito longo.'),
    email: emailSchema,
    password: z.string().min(6, 'A senha deve ter no mínimo 6 caracteres.').max(128, 'Senha muito longa.')
});

const verifyEmailSchema = z.object({
    email: emailSchema,
    code: z.string().trim().regex(/^\d{6}$/, 'O código deve ter exatamente 6 dígitos.')
});

const resendVerificationSchema = z.object({
    email: emailSchema
});

const loginSchema = z.object({
    email: emailSchema,
    password: z.string().min(1, 'A senha é obrigatória.')
});

const forgotPasswordSchema = z.object({
    email: emailSchema
});

const validateCodeSchema = z.object({
    email: emailSchema,
    code: z.string().trim().regex(/^\d{6}$/, 'O código deve ter exatamente 6 dígitos.')
});

const resetPasswordSchema = z.object({
    email: emailSchema,
    code: z.string().trim().regex(/^\d{6}$/, 'O código deve ter exatamente 6 dígitos.'),
    newPassword: z.string().min(6, 'A nova senha deve ter no mínimo 6 caracteres.').max(128, 'Senha muito longa.')
});

// ==========================================
// 🛡️ CONFIGURAÇÃO DE COOKIES E JWT
// ==========================================

const cookieOptions = {
    httpOnly: true,
    secure: isProduction,
    // Se front e API ficarem em domínios raiz diferentes em produção (ex.: vercel.app -> onrender.com), altere para 'none'
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 dias
};

const generateToken = (id) => {
    const secret = process.env.JWT_SECRET;

    if (!secret && isProduction) {
        throw new Error('FATAL ERROR: JWT_SECRET não definido em ambiente de produção.');
    }

    return jwt.sign({ id }, secret || 'secret_temporario_vibz', {
        expiresIn: '7d',
    });
};

const transporter = nodemailer.createTransport({
    host: 'smtp-relay.brevo.com',
    port: 2525,
    secure: false,
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 10000
});

const sendVerificationEmail = async (toEmail, userName, code) => {
    await transporter.sendMail({
        to: toEmail,
        from: '"Vibz" <vibzeventos@gmail.com>',
        subject: 'Confirme seu e-mail - Vibz',
        html: `
            <div style="font-family: sans-serif; padding: 20px; color: #333;">
                <h2 style="color: #4C01B5;">Confirme seu e-mail na Vibz</h2>
                <p>Olá, ${escapeHtml(userName)}!</p>
                <p>Use o código abaixo para confirmar que este e-mail é seu e concluir o cadastro:</p>
                <h1 style="letter-spacing: 5px; background: #f3e8ff; display: inline-block; padding: 10px 20px; border-radius: 8px;">${code}</h1>
                <p>Este código expira em 15 minutos.</p>
                <p style="font-size: 12px; color: #777;">Se você não solicitou este cadastro, pode ignorar este e-mail.</p>
            </div>
        `
    });
};

// ==========================================
// CONTROLLERS
// ==========================================

const registerUser = async (req, res) => {
    const validation = registerSchema.safeParse(req.body);
    if (!validation.success) {
        return res.status(400).json({ msg: getFirstZodError(validation.error) });
    }

    const { name, password } = validation.data;
    const email = normalizeValidatedEmail(validation.data.email);

    try {
        const domainCheck = await validateEmailDomain(email);
        if (!domainCheck.valid) {
            return res.status(400).json({ msg: domainCheck.reason });
        }

        const existingUser = await prisma.user.findUnique({ where: { email } });

        if (existingUser && existingUser.emailVerified) {
            return res.status(400).json({ msg: 'Email já cadastrado.' });
        }

        if (existingUser && !existingUser.emailVerified && existingUser.emailVerificationSentAt) {
            const elapsed = Date.now() - new Date(existingUser.emailVerificationSentAt).getTime();
            if (elapsed < OTP_RESEND_COOLDOWN_MS) {
                const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
                return res.status(429).json({
                    msg: `Já enviamos um código para este e-mail. Aguarde ${waitSec}s para reenviar.`,
                    requiresEmailVerification: true,
                    email,
                    retryAfter: waitSec
                });
            }
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        const code = generateOtpCode();
        const codeHash = hashCode(code);
        const expiresAt = new Date(Date.now() + OTP_EXPIRES_MS);
        const now = new Date();

        let savedUser;
        if (existingUser) {
            savedUser = await prisma.user.update({
                where: { id: existingUser.id },
                data: {
                    name,
                    password: hashedPassword,
                    emailVerificationHash: codeHash,
                    emailVerificationExpires: expiresAt,
                    emailVerificationAttempts: 0,
                    emailVerificationSentAt: now
                }
            });
        } else {
            savedUser = await prisma.user.create({
                data: {
                    name,
                    email,
                    password: hashedPassword,
                    isAdmin: false,
                    emailVerified: false,
                    emailVerificationHash: codeHash,
                    emailVerificationExpires: expiresAt,
                    emailVerificationAttempts: 0,
                    emailVerificationSentAt: now
                }
            });
        }

        try {
            await sendVerificationEmail(email, name, code);
        } catch (mailErr) {
            console.error('Erro ao enviar e-mail de verificação (register):', mailErr);
            await prisma.user.update({
                where: { id: savedUser.id },
                data: {
                    emailVerificationHash: null,
                    emailVerificationExpires: null,
                    emailVerificationSentAt: null
                }
            }).catch(() => {});
            return res.status(500).json({
                msg: 'Erro ao enviar o código de verificação. Tente novamente.'
            });
        }

        return res.status(201).json({
            msg: 'Enviamos um código de 6 dígitos para o seu e-mail. Confirme para ativar sua conta.',
            requiresEmailVerification: true,
            email
        });
    } catch (err) {
        console.error('Erro registro:', err);
        return res.status(500).json({ msg: 'Erro ao realizar cadastro. Tente novamente.' });
    }
};

const verifyEmail = async (req, res) => {
    const validation = verifyEmailSchema.safeParse(req.body);
    if (!validation.success) {
        return res.status(400).json({ msg: getFirstZodError(validation.error) });
    }

    const email = normalizeValidatedEmail(validation.data.email);
    const { code } = validation.data;

    try {
        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) {
            return res.status(400).json({ msg: 'Código inválido ou expirado.' });
        }

        if (user.emailVerified) {
            return res.status(200).json({ msg: 'E-mail já confirmado. Faça login.' });
        }

        if (
            !user.emailVerificationHash ||
            !user.emailVerificationExpires ||
            user.emailVerificationExpires < new Date()
        ) {
            return res.status(400).json({ msg: 'Código expirado. Solicite um novo código.' });
        }

        if (user.emailVerificationAttempts >= MAX_OTP_ATTEMPTS) {
            await prisma.user.update({
                where: { id: user.id },
                data: { emailVerificationHash: null, emailVerificationExpires: null }
            });
            return res.status(429).json({ msg: 'Limite de tentativas excedido. Solicite um novo código.' });
        }

        if (!safeCompareHash(code, user.emailVerificationHash)) {
            await prisma.user.update({
                where: { id: user.id },
                data: { emailVerificationAttempts: { increment: 1 } }
            });
            return res.status(400).json({ msg: 'Código incorreto.' });
        }

        const verifiedUser = await prisma.user.update({
            where: { id: user.id },
            data: {
                emailVerified: true,
                emailVerificationHash: null,
                emailVerificationExpires: null,
                emailVerificationAttempts: 0,
                emailVerificationSentAt: null
            },
            select: safeUserSelect
        });

        await createNotification({
            userId: verifiedUser.id,
            title: 'Bem-vindo à Vibz! 🎉',
            message: 'Explore a agenda cultural da cidade ou divulgue seu próprio evento.',
            type: 'info',
            link: '/eventos'
        }).catch(() => {});

        const token = generateToken(verifiedUser.id);
        res.cookie('vibz_token', token, cookieOptions);

        return res.status(200).json({
            msg: 'E-mail confirmado com sucesso!',
            user: {
                id: verifiedUser.id,
                _id: verifiedUser.id,
                name: verifiedUser.name,
                email: verifiedUser.email,
                isAdmin: verifiedUser.isAdmin,
                emailVerified: true
            }
        });
    } catch (err) {
        console.error('Erro verifyEmail:', err);
        return res.status(500).json({ msg: 'Erro ao confirmar e-mail.' });
    }
};

const resendVerificationCode = async (req, res) => {
    const validation = resendVerificationSchema.safeParse(req.body);
    if (!validation.success) {
        return res.status(400).json({ msg: getFirstZodError(validation.error) });
    }

    const email = normalizeValidatedEmail(validation.data.email);

    try {
        const user = await prisma.user.findUnique({ where: { email } });

        // Resposta genérica para evitar enumeração de contas
        if (!user || user.emailVerified) {
            return res.status(200).json({
                msg: 'Se houver um cadastro pendente para este e-mail, enviaremos um novo código.'
            });
        }

        if (user.emailVerificationSentAt) {
            const elapsed = Date.now() - new Date(user.emailVerificationSentAt).getTime();
            if (elapsed < OTP_RESEND_COOLDOWN_MS) {
                const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
                return res.status(429).json({
                    msg: `Aguarde ${waitSec}s antes de pedir outro código.`,
                    retryAfter: waitSec
                });
            }
        }

        const code = generateOtpCode();
        await prisma.user.update({
            where: { id: user.id },
            data: {
                emailVerificationHash: hashCode(code),
                emailVerificationExpires: new Date(Date.now() + OTP_EXPIRES_MS),
                emailVerificationAttempts: 0,
                emailVerificationSentAt: new Date()
            }
        });

        try {
            await sendVerificationEmail(email, user.name, code);
        } catch (mailErr) {
            console.error('Erro ao reenviar e-mail de verificação:', mailErr);
            await prisma.user.update({
                where: { id: user.id },
                data: {
                    emailVerificationHash: user.emailVerificationHash,
                    emailVerificationExpires: user.emailVerificationExpires,
                    emailVerificationAttempts: user.emailVerificationAttempts,
                    emailVerificationSentAt: user.emailVerificationSentAt
                }
            }).catch(() => {});
            return res.status(500).json({ msg: 'Erro ao reenviar código. Tente novamente.' });
        }

        return res.status(200).json({
            msg: 'Novo código enviado para o seu e-mail.'
        });
    } catch (err) {
        console.error('Erro resendVerificationCode:', err);
        return res.status(500).json({ msg: 'Erro ao reenviar código.' });
    }
};

const loginUser = async (req, res) => {
    const validation = loginSchema.safeParse(req.body);
    if (!validation.success) {
        return res.status(400).json({ msg: getFirstZodError(validation.error) });
    }

    const email = normalizeValidatedEmail(validation.data.email);
    const { password } = validation.data;

    try {
        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) return res.status(400).json({ msg: 'Credenciais inválidas.' });
        if (!user.password) return res.status(400).json({ msg: 'Use login com Google.' });

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) return res.status(400).json({ msg: 'Credenciais inválidas.' });

        if (!user.emailVerified) {
            return res.status(403).json({
                msg: 'Confirme seu e-mail antes de fazer login.',
                requiresEmailVerification: true,
                email: user.email
            });
        }

        const token = generateToken(user.id);
        res.cookie('vibz_token', token, cookieOptions);

        return res.json({
            msg: 'Login OK!',
            user: {
                id: user.id,
                _id: user.id,
                name: user.name,
                email: user.email,
                isAdmin: user.isAdmin,
                emailVerified: true
            }
        });
    } catch (err) {
        console.error('Erro login:', err);
        return res.status(500).json({ msg: 'Erro no servidor.' });
    }
};

const googleLogin = async (req, res) => {
    const { code } = req.body;

    try {
        if (!code || typeof code !== 'string') {
            return res.status(400).json({ msg: 'Código de autorização não fornecido.' });
        }

        const origin = getSafeOrigin(req);
        const REDIRECT_URI = `${origin}/login`;

        const { tokens } = await googleClient.getToken({
            code,
            redirect_uri: REDIRECT_URI
        });

        const ticket = await googleClient.verifyIdToken({
            idToken: tokens.id_token,
            audience: process.env.GOOGLE_CLIENT_ID,
        });

        const payload = ticket.getPayload();
        const email = normalizeValidatedEmail(payload?.email);
        const name = payload?.name;

        if (!email || !payload?.email_verified) {
            return res.status(400).json({ msg: 'Sua conta Google precisa ter um e-mail verificado.' });
        }

        let user = await prisma.user.findUnique({ where: { email } });

        if (user) {
            const updateData = {};
            if (!user.name || user.name === 'Usuário Google') {
                updateData.name = name || user.name;
            }
            if (!user.emailVerified) {
                updateData.emailVerified = true;
                updateData.emailVerificationHash = null;
                updateData.emailVerificationExpires = null;
                updateData.emailVerificationAttempts = 0;
                updateData.emailVerificationSentAt = null;
            }

            if (Object.keys(updateData).length > 0) {
                user = await prisma.user.update({ where: { id: user.id }, data: updateData });
            }

            const token = generateToken(user.id);
            res.cookie('vibz_token', token, cookieOptions);
            return res.json({
                msg: 'Login Google OK!',
                user: {
                    id: user.id,
                    _id: user.id,
                    name: user.name,
                    email: user.email,
                    isAdmin: user.isAdmin,
                    emailVerified: true
                }
            });
        }

        user = await prisma.user.create({
            data: {
                name: name || 'Usuário Google',
                email,
                password: null,
                isAdmin: false,
                emailVerified: true
            }
        });

        await createNotification({
            userId: user.id,
            title: 'Bem-vindo à Vibz! 🎉',
            message: 'Explore a agenda cultural da cidade ou divulgue seu próprio evento.',
            type: 'info',
            link: '/eventos'
        }).catch(() => {});

        const token = generateToken(user.id);
        res.cookie('vibz_token', token, cookieOptions);
        return res.status(201).json({
            msg: 'Cadastro Google OK!',
            user: {
                id: user.id,
                _id: user.id,
                name: user.name,
                email: user.email,
                isAdmin: false,
                emailVerified: true
            }
        });
    } catch (err) {
        console.error('Erro Google Login:', err.response ? err.response.data : err.message);
        return res.status(500).json({ msg: 'Falha na autenticação Google interna.' });
    }
};

const logoutUser = (req, res) => {
    res.clearCookie('vibz_token', {
        httpOnly: true,
        secure: isProduction,
        sameSite: cookieOptions.sameSite,
        path: '/'
    });
    return res.status(200).json({ msg: 'Logout realizado com sucesso' });
};

const forgotPassword = async (req, res) => {
    const validation = forgotPasswordSchema.safeParse(req.body);
    if (!validation.success) {
        return res.status(400).json({ msg: getFirstZodError(validation.error) });
    }

    const email = normalizeValidatedEmail(validation.data.email);
    const genericMsg = 'Se este e-mail estiver cadastrado, enviaremos um código de recuperação.';

    try {
        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) return res.status(200).json({ msg: genericMsg });

        // Cooldown de 60s usando o próprio resetPasswordExpires (sem alterar o schema)
        if (user.resetPasswordExpires) {
            const remainingMs = new Date(user.resetPasswordExpires).getTime() - Date.now();
            const elapsedMs = OTP_EXPIRES_MS - remainingMs;
            if (elapsedMs >= 0 && elapsedMs < OTP_RESEND_COOLDOWN_MS) {
                return res.status(200).json({ msg: genericMsg });
            }
        }

        const code = generateOtpCode();

        await prisma.user.update({
            where: { id: user.id },
            data: {
                resetPasswordToken: hashCode(code),
                resetPasswordExpires: new Date(Date.now() + OTP_EXPIRES_MS),
                resetPasswordAttempts: 0
            }
        });

        try {
            await transporter.sendMail({
                to: user.email,
                from: '"Vibz" <vibzeventos@gmail.com>',
                subject: 'Redefinir Senha - Vibz',
                html: `
                    <div style="font-family: sans-serif; padding: 20px; color: #333;">
                        <h2 style="color: #4C01B5;">Recuperação de Senha</h2>
                        <p>Use o código abaixo para redefinir sua senha:</p>
                        <h1 style="letter-spacing: 5px; background: #f3e8ff; display: inline-block; padding: 10px 20px; border-radius: 8px;">${code}</h1>
                        <p>Válido por 15 minutos.</p>
                    </div>
                `
            });
        } catch (mailErr) {
            console.error('Erro no envio de recuperação de senha:', mailErr);
            await prisma.user.update({
                where: { id: user.id },
                data: {
                    resetPasswordToken: user.resetPasswordToken,
                    resetPasswordExpires: user.resetPasswordExpires,
                    resetPasswordAttempts: user.resetPasswordAttempts
                }
            }).catch(() => {});
            return res.status(500).json({ msg: 'Erro ao enviar email.' });
        }

        return res.status(200).json({ msg: genericMsg });
    } catch (error) {
        console.error('Erro no envio:', error);
        return res.status(500).json({ msg: 'Erro ao enviar email.' });
    }
};

const validateResetCode = async (req, res) => {
    const validation = validateCodeSchema.safeParse(req.body);
    if (!validation.success) {
        return res.status(400).json({ msg: getFirstZodError(validation.error) });
    }

    const email = normalizeValidatedEmail(validation.data.email);
    const { code } = validation.data;

    try {
        const user = await prisma.user.findUnique({ where: { email } });
        if (
            !user ||
            !user.resetPasswordToken ||
            !user.resetPasswordExpires ||
            user.resetPasswordExpires < new Date()
        ) {
            return res.status(400).json({ msg: 'Código inválido ou expirado.' });
        }

        if (user.resetPasswordAttempts >= MAX_OTP_ATTEMPTS) {
            await prisma.user.update({
                where: { id: user.id },
                data: { resetPasswordToken: null, resetPasswordExpires: null }
            });
            return res.status(429).json({ msg: 'Limite de tentativas excedido. Solicite novo código.' });
        }

        if (!safeCompareHash(code, user.resetPasswordToken)) {
            await prisma.user.update({
                where: { id: user.id },
                data: { resetPasswordAttempts: { increment: 1 } }
            });
            return res.status(400).json({ msg: 'Código inválido ou expirado.' });
        }

        return res.status(200).json({ msg: 'Código válido.' });
    } catch (error) {
        console.error('Erro validateResetCode:', error);
        return res.status(500).json({ msg: 'Erro ao validar.' });
    }
};

const resetPassword = async (req, res) => {
    const validation = resetPasswordSchema.safeParse(req.body);
    if (!validation.success) {
        return res.status(400).json({ msg: getFirstZodError(validation.error) });
    }

    const email = normalizeValidatedEmail(validation.data.email);
    const { code, newPassword } = validation.data;

    try {
        const user = await prisma.user.findUnique({ where: { email } });
        if (
            !user ||
            !user.resetPasswordToken ||
            !user.resetPasswordExpires ||
            user.resetPasswordExpires < new Date()
        ) {
            return res.status(400).json({ msg: 'Código inválido ou expirado.' });
        }

        if (user.resetPasswordAttempts >= MAX_OTP_ATTEMPTS) {
            await prisma.user.update({
                where: { id: user.id },
                data: { resetPasswordToken: null, resetPasswordExpires: null }
            });
            return res.status(429).json({ msg: 'Limite de tentativas excedido. Solicite novo código.' });
        }

        if (!safeCompareHash(code, user.resetPasswordToken)) {
            await prisma.user.update({
                where: { id: user.id },
                data: { resetPasswordAttempts: { increment: 1 } }
            });
            return res.status(400).json({ msg: 'Código inválido ou expirado.' });
        }

        if (user.password) {
            const isSame = await bcrypt.compare(newPassword, user.password);
            if (isSame) return res.status(400).json({ msg: 'Nova senha não pode ser igual à anterior.' });
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(newPassword, salt);

        await prisma.user.update({
            where: { id: user.id },
            data: {
                password: hashedPassword,
                emailVerified: true,
                emailVerificationHash: null,
                emailVerificationExpires: null,
                emailVerificationAttempts: 0,
                emailVerificationSentAt: null,
                resetPasswordToken: null,
                resetPasswordExpires: null,
                resetPasswordAttempts: 0
            }
        });

        return res.status(200).json({ msg: 'Senha alterada!' });
    } catch (error) {
        console.error('Erro resetPassword:', error);
        return res.status(500).json({ msg: 'Erro ao redefinir senha.' });
    }
};

const getMe = async (req, res) => {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user.id },
            select: safeUserSelect
        });

        if (!user) return res.status(404).json({ message: 'Usuário não encontrado.' });

        const myEvents = await prisma.event.findMany({
            where: { organizerId: req.user.id },
            orderBy: { createdAt: 'desc' }
        });

        return res.json({
            user: { ...user, _id: user.id },
            myEvents: myEvents.map((e) => ({ ...e, _id: e.id })),
            metrics: { activeEvents: myEvents.filter((e) => e.status === 'approved').length }
        });
    } catch (error) {
        console.error('Erro getMe:', error);
        return res.status(500).json({ message: 'Erro ao buscar perfil.' });
    }
};

module.exports = {
    registerUser,
    verifyEmail,
    resendVerificationCode,
    loginUser,
    googleLogin,
    logoutUser,
    forgotPassword,
    resetPassword,
    validateResetCode,
    getMe
};