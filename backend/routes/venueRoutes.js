const express = require('express');
const router = express.Router();
const { importInstagramFeed, getActiveFeeds, deleteFeed } = require('../controllers/venueController');
const authMiddleware = require('../middleware/authMiddleware');
const adminMiddleware = require('../middleware/adminMiddleware');

// Rota pública para listar os feeds na Home
router.get('/', getActiveFeeds);

// Rotas protegidas (somente admin)
router.post('/import', authMiddleware, adminMiddleware, importInstagramFeed);
router.delete('/:id', authMiddleware, adminMiddleware, deleteFeed);

module.exports = router;