const cron = require('node-cron');
const environment = require('../config/environment');
const { checkAllStockAlerts } = require('./stockAlertService');

let scheduledTask;

const startStockAlertScheduler = () => {
  if (environment.nodeEnv === 'test' || environment.stockAlertSchedulerEnabled === false || scheduledTask) return scheduledTask;
  if (!cron.validate(environment.stockAlertCron)) {
    console.error('Stock alert scheduler disabled: invalid STOCK_ALERT_CRON expression');
    return null;
  }
  scheduledTask = cron.schedule(environment.stockAlertCron, async () => {
    try { await checkAllStockAlerts(); } catch (error) { console.error(`Stock alert check failed: ${error.message}`); }
  });
  console.log(`Stock alert scheduler started (${environment.stockAlertCron})`);
  return scheduledTask;
};

const stopStockAlertScheduler = () => {
  if (scheduledTask) { scheduledTask.stop(); scheduledTask = undefined; }
};

module.exports = { startStockAlertScheduler, stopStockAlertScheduler };
