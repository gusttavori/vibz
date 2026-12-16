const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const authMiddleware = require('../middleware/authMiddleware');

// Listar últimas 20 notificações do usuário logado
router.get('/', authMiddleware, async (req, res) => {
    try {
        const notifications = await prisma.notification.findMany({
            where: { userId: req.user.id },
            orderBy: { createdAt: 'desc' },
            take: 20
        });

        res.json(notifications);
    } catch (error) {
        console.error('Erro ao buscar notificações:', error);
        res.status(500).json({ message: 'Erro ao buscar notificações.' });
    }
});

// Marcar todas como lidas
router.patch('/read-all', authMiddleware, async (req, res) => {
    try {
        await prisma.notification.updateMany({
            where: { userId: req.user.id, read: false },
            data: { read: true }
        });

        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao marcar todas como lidas:', error);
        res.status(500).json({ message: 'Erro ao atualizar notificações.' });
    }
});

// Marcar uma notificação específica como lida
router.patch('/:id/read', authMiddleware, async (req, res) => {
    try {
        await prisma.notification.updateMany({
            where: {
                id: req.params.id,
                userId: req.user.id
            },
            data: { read: true }
        });

        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao marcar notificação como lida:', error);
        res.status(500).json({ message: 'Erro ao marcar notificação.' });
    }
});

module.exports = router;