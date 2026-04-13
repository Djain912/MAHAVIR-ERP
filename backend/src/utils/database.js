/**
 * MongoDB Database Connection
 * Handles connection to MongoDB database with optimizations
 */

import mongoose from 'mongoose';
import dns from 'node:dns';

const configureDnsForSrv = (uri) => {
  if (!uri?.startsWith('mongodb+srv://')) return;

  const configuredServers = (process.env.MONGODB_DNS_SERVERS || '8.8.8.8,1.1.1.1')
    .split(',')
    .map((server) => server.trim())
    .filter(Boolean);

  if (configuredServers.length === 0) return;

  try {
    dns.setServers(configuredServers);
    console.log(`🌐 Using DNS servers for MongoDB SRV: ${configuredServers.join(', ')}`);
  } catch (error) {
    console.warn(`⚠️ Could not set custom DNS servers: ${error.message}`);
  }
};

/**
 * Connect to MongoDB with optimized settings for production
 */
export const connectDB = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI;
    configureDnsForSrv(mongoUri);

    const conn = await mongoose.connect(mongoUri, {
      // ========== CONNECTION POOL OPTIMIZATION ==========
      maxPoolSize: 50,              // Max connections in pool (default: 100, reduced for free tier)
      minPoolSize: 5,               // Min connections to maintain (keeps connections ready)
      maxIdleTimeMS: 30000,         // Close idle connections after 30s (save resources)
      
      // ========== SOCKET TIMEOUT SETTINGS ==========
      socketTimeoutMS: 45000,       // Socket timeout (45s for slow free tier)
      connectTimeoutMS: 30000,      // Connection timeout (30s)
      serverSelectionTimeoutMS: 30000, // Server selection timeout (30s)
      
      // ========== PERFORMANCE OPTIMIZATIONS ==========
      compressors: ['zlib'],        // Enable compression (reduces data transfer)
      retryWrites: true,            // Retry writes automatically
      retryReads: true,             // Retry reads automatically
      
      // ========== WRITE CONCERN (for free tier) ==========
      w: 'majority',                // Wait for majority acknowledgment
      wtimeoutMS: 10000,            // Write timeout
    });
    
    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
    console.log(`📊 Database: ${conn.connection.name}`);
    
    // Handle connection events
    mongoose.connection.on('error', (err) => {
      console.error(`❌ MongoDB connection error: ${err}`);
    });
    
    mongoose.connection.on('disconnected', () => {
      console.warn('⚠️ MongoDB disconnected');
    });
    
    // Graceful shutdown
    process.on('SIGINT', async () => {
      await mongoose.connection.close();
      console.log('🛑 MongoDB connection closed due to app termination');
      process.exit(0);
    });
    
  } catch (error) {
    console.error(`❌ Error connecting to MongoDB: ${error.message}`);
    if (error.message?.includes('querySrv ECONNREFUSED')) {
      console.error('💡 DNS SRV query was refused. Try setting MONGODB_DNS_SERVERS=8.8.8.8,1.1.1.1 in .env and restart.');
    }
    process.exit(1);
  }
};

export default connectDB;
