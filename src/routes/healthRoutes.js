const express = require('express');

const router = express.Router();

router.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      status: 'ok',
      service: 'inventory-supplier-api',
      environment: process.env.NODE_ENV || 'development'
    }
  });
});

module.exports = router;
