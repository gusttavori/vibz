const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function createNotification({ userId, title, message, type = 'info', link = null }) {
    if (!userId) return null;

    try {
        return await prisma.notification.create({
            data: {
                userId,
                title,
                message,
                type,
                link
            }
        });
    } catch (error) {
        console.error('Erro ao criar notificação:', error);
        return null;
    }
}

module.exports = { createNotification };