const mongoose = require('mongoose');
const environment = require('./environment');

let connectionPromise;
let listenersRegistered = false;

const redactConnectionString = (connectionString) => {
  if (!connectionString) return '<missing MONGODB_URI>';
  return connectionString.replace(/:\/\/([^:/@]+):([^@]+)@/, '://$1:***@');
};

const registerConnectionListeners = () => {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on('connected', () => {
    console.log('MongoDB connected');
  });

  mongoose.connection.on('error', (error) => {
    console.error(`MongoDB connection error: ${error.message}`);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('MongoDB disconnected');
  });
};

const connectDatabase = async (connectionString = environment.mongoUri) => {
  if (!connectionString) {
    throw new Error('MONGODB_URI is required to connect to MongoDB');
  }

  registerConnectionListeners();

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(connectionString, { serverSelectionTimeoutMS: 10000 })
      .then((instance) => instance.connection)
      .catch((error) => {
        connectionPromise = undefined;
        console.error(`Unable to connect to MongoDB (${redactConnectionString(connectionString)}): ${error.message}`);
        throw error;
      });
  }

  return connectionPromise;
};

const disconnectDatabase = async () => {
  connectionPromise = undefined;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};

module.exports = { connectDatabase, disconnectDatabase, redactConnectionString };
