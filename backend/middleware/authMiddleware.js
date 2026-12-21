const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const isAuthMeRoute = (req) =>
    req.method === 'GET' && req.baseUrl === '/api/auth' && req.path === '/me';

const protect = async (req, res, next) => {
    const authHeader = req.header('Authorization');

    let token =
        req.cookies?.vibz_token ||
        (authHeader?.startsWith('Bearer ')
            ? authHeader.split(' ')[1]
            : req.header('x-auth-token'));

    if (typeof token === 'string') {
        token = token.replace(/"/g, '').trim();
    } else {
        token = null;
    }

    if (!token) {
        if (isAuthMeRoute(req)) {
            return res.status(200).json({ logado: false, user: null });
        }
        return res.status(401).json({ msg: 'Nenhum token, autorização negada.' });
    }

    try {
        const secret = process.env.JWT_SECRET;

        if (!secret && process.env.NODE_ENV === 'production') {
            console.error('FATAL ERROR: JWT_SECRET não definido em produção.');
            return res.status(500).json({ msg: 'Erro interno de configuração do servidor.' });
        }

        const decoded = jwt.verify(token, secret || 'secret_temporario_vibz');
        const userId = decoded.id || decoded.user?.id;

        if (!userId) {
            if (isAuthMeRoute(req)) {
                return res.status(200).json({ logado: false, user: null });
            }
            return res.status(401).json({ msg: 'Token inválido.' });
        }

        // Busca o estado real no banco (garante isAdmin atualizado e invalida contas excluídas)
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, isAdmin: true, emailVerified: true }
        });

        if (!user) {
            if (isAuthMeRoute(req)) {
                return res.status(200).json({ logado: false, user: null });
            }
            return res.status(401).json({ msg: 'Usuário não encontrado ou sessão inválida.' });
        }

        req.user = {
            id: user.id,
            isAdmin: user.isAdmin,
            emailVerified: user.emailVerified
        };

        return next();
    } catch (err) {
        if (isAuthMeRoute(req)) {
            return res.status(200).json({ logado: false, user: null });
        }
        if (err.name === 'TokenExpiredError') {
            return res.status(401).json({ msg: 'Sessão expirada.' });
        }
        return res.status(401).json({ msg: 'Token não é válido.' });
    }
};

module.exports = protect;