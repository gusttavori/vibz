const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const authMiddleware = require('../middleware/authMiddleware');
const adminMiddleware = require('../middleware/adminMiddleware');
const {
    loginAdmin,
    getAdminStats,
    getEventsList,
    updateEventStatus,
    updateHighlightStatus,
    getSystemSettings,
    updateSystemSettings,
    getAllEventsAdmin,
    deleteEventAdmin,
    listCoupons,
    createCoupon,
    deleteCoupon
} = require('../controllers/adminController');

const adminLoginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: { message: 'Muitas tentativas de login admin. Aguarde 15 minutos.' },
    standardHeaders: true,
    legacyHeaders: false
});

router.post('/login', adminLoginLimiter, loginAdmin);

// Todas as rotas abaixo exigem sessão válida + isAdmin = true
router.use(authMiddleware, adminMiddleware);

router.get('/stats', getAdminStats);
router.get('/events', getEventsList);
router.put('/events/:id', updateEventStatus);
router.put('/highlights/:id', updateHighlightStatus);
router.get('/settings', getSystemSettings);
router.put('/settings', updateSystemSettings);

router.get('/all-events', getAllEventsAdmin);
router.delete('/events/:id', deleteEventAdmin);

router.get('/coupons', listCoupons);
router.post('/coupons', createCoupon);
router.delete('/coupons/:id', deleteCoupon);

module.exports = router;