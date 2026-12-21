const express = require('express');
const router = express.Router();
const placeController = require('../controllers/placeController');
const authMiddleware = require('../middleware/authMiddleware');
const adminMiddleware = require('../middleware/adminMiddleware');

// Leitura pública
router.get('/', placeController.getAllPlaces);

// Escrita protegida (somente admin)
router.post('/', authMiddleware, adminMiddleware, placeController.createPlace);
router.put('/:id', authMiddleware, adminMiddleware, placeController.updatePlace);
router.delete('/:id', authMiddleware, adminMiddleware, placeController.deletePlace);

module.exports = router;