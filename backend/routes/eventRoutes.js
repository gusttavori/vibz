const express = require('express');
const router = express.Router();
const eventController = require('../controllers/eventController');
const configController = require('../controllers/configController');
const geocodeAddressBackend = require('../utils/geocode');
const authMiddleware = require('../middleware/authMiddleware');
const adminMiddleware = require('../middleware/adminMiddleware');

const multer = require('multer');
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }
});

const injectGeocode = (req, res, next) => {
    req.geocodeAddress = geocodeAddressBackend;
    next();
};

// Rota Pública de Preços
router.get('/config/prices', configController.getPublicConfig);

// Rotas Administrativas (ANTES de /:id para não conflitar com /pending)
router.get('/pending', authMiddleware, adminMiddleware, eventController.getPendingEvents);
router.put('/approve/:id', authMiddleware, adminMiddleware, eventController.approveEvent);
router.delete('/reject/:id', authMiddleware, adminMiddleware, eventController.rejectEvent);
router.get('/highlights/pending', authMiddleware, adminMiddleware, eventController.getPendingHighlights);
router.put('/highlight/approve/:id', authMiddleware, adminMiddleware, eventController.approveHighlight);
router.put('/highlight/reject/:id', authMiddleware, adminMiddleware, eventController.rejectHighlight);

// Rota do Organizador
router.get('/organizer/my-events', authMiddleware, eventController.getMyEvents);

// Rotas de Criação e Edição
router.post('/', authMiddleware, upload.single('image'), injectGeocode, eventController.createEvent);
router.put('/:id', authMiddleware, upload.single('image'), injectGeocode, eventController.updateEvent);

// Pausar/Ativar Vendas de Ingresso
router.patch('/tickets/:ticketId/status', authMiddleware, eventController.toggleTicketStatus);

// Favoritos e Participantes
router.post('/:id/favorite', authMiddleware, eventController.toggleFavorite);
router.get('/:id/participants', authMiddleware, eventController.getEventParticipants);

// Rotas Públicas de Listagem (/:id sempre por último)
router.get('/', eventController.getEvents);
router.get('/featured', eventController.getFeaturedEvents);
router.get('/search', eventController.searchEvents);
router.get('/cities', eventController.getEventCities);
router.get('/category/:categoryName', eventController.getEventsByCategory);
router.get('/:id', eventController.getEventById);

module.exports = router;