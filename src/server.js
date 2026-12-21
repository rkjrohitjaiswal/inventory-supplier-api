const app = require('./app');
const environment = require('./config/environment');
const { connectDatabase, disconnectDatabase } = require('./config/database');
const { startStockAlertScheduler, stopStockAlertScheduler } = require('./services/stockAlertScheduler');

let server;

const startServer = async () => {
  await connectDatabase();
  startStockAlertScheduler();
  server = app.listen(environment.port, () => {
    console.log(`Inventory Supplier API listening on port ${environment.port}`);
  });
  return server;
};

const shutdown = async (signal) => {
  console.log(`${signal} received: closing HTTP server`);
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  stopStockAlertScheduler();
  await disconnectDatabase();
  process.exit(0);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

if (require.main === module) {
  startServer().catch((error) => {
    console.error(`Server startup failed: ${error.message}`);
    process.exit(1);
  });
}

module.exports = { startServer, shutdown };
