const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const adminMiddleware = async (req, res, next) => {
    try {
        if (!req.user || !req.user.id) {
            return res.status(401).json({ message: 'Não autorizado. Faça login.' });
        }

        // Reaproveita isAdmin já validado no banco pelo authMiddleware
        if (typeof req.user.isAdmin === 'boolean') {
            if (req.user.isAdmin) return next();
            return res.status(403).json({ message: 'Acesso negado. Apenas administradores.' });
        }

        const user = await prisma.user.findUnique({
            where: { id: req.user.id },
            select: { isAdmin: true }
        });

        if (user && user.isAdmin === true) {
            return next();
        }

        return res.status(403).json({ message: 'Acesso negado. Apenas administradores.' });
    } catch (error) {
        console.error('Erro adminMiddleware:', error);
        return res.status(500).json({ message: 'Erro no servidor.' });
    }
};

module.exports = adminMiddleware;