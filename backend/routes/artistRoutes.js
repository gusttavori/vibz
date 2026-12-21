const express = require('express');
const router = express.Router();
const artistController = require('../controllers/artistController');
const authMiddleware = require('../middleware/authMiddleware');
const adminMiddleware = require('../middleware/adminMiddleware');

// Leitura pública
router.get('/', artistController.getAllArtists);

// Escrita protegida (somente admin)
router.post('/', authMiddleware, adminMiddleware, artistController.createArtist);
router.put('/:id', authMiddleware, adminMiddleware, artistController.updateArtist);
router.delete('/:id', authMiddleware, adminMiddleware, artistController.deleteArtist);

module.exports = router;