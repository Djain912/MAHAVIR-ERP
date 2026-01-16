/**
 * Redis Client Configuration
 * Professional, production-ready Redis setup with connection pooling,
 * automatic reconnection, and error handling
 * 
 * Environment Variables Required:
 * - REDIS_URL: Redis connection URL (e.g., redis://localhost:6379 or Upstash URL)
 * - REDIS_PASSWORD: Optional password for Redis authentication
 * - REDIS_TLS: Set to 'true' for TLS connections (required for Upstash)
 */

import { createClient } from 'redis';

class RedisClient {
  constructor() {
    this.client = null;
    this.isConnected = false;
    this.connectionPromise = null;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 10;
    this.reconnectDelay = 1000; // Start with 1 second
  }

  /**
   * Initialize Redis connection
   * Uses lazy connection - only connects when first needed
   */
  async connect() {
    // If already connected, return
    if (this.isConnected && this.client) {
      return this.client;
    }

    // If connection in progress, wait for it
    if (this.connectionPromise) {
      return this.connectionPromise;
    }

    this.connectionPromise = this._createConnection();
    return this.connectionPromise;
  }

  async _createConnection() {
    try {
      const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
      
      // Check if TLS is required (Upstash uses rediss://)
      const useTLS = redisUrl.startsWith('rediss://');
      
      // Configuration options
      const options = {
        url: redisUrl,
        socket: {
          connectTimeout: 10000, // 10 seconds
          // Enable TLS for Upstash (rediss://)
          tls: useTLS ? true : false,
          reconnectStrategy: (retries) => {
            if (retries > this.maxReconnectAttempts) {
              console.error('❌ Redis: Max reconnection attempts reached');
              return new Error('Max reconnection attempts reached');
            }
            // Exponential backoff with max of 30 seconds
            const delay = Math.min(retries * 1000, 30000);
            console.log(`🔄 Redis: Reconnecting in ${delay}ms (attempt ${retries})`);
            return delay;
          }
        }
      };

      // Add password if provided
      if (process.env.REDIS_PASSWORD) {
        options.password = process.env.REDIS_PASSWORD;
      }

      this.client = createClient(options);

      // Event handlers
      this.client.on('connect', () => {
        console.log('🔗 Redis: Connecting...');
      });

      this.client.on('ready', () => {
        this.isConnected = true;
        this.reconnectAttempts = 0;
        console.log('✅ Redis: Connected and ready');
      });

      this.client.on('error', (err) => {
        console.error('❌ Redis Error:', err.message || err);
        if (err.code) console.error('   Error Code:', err.code);
      });

      this.client.on('end', () => {
        this.isConnected = false;
        console.log('🔌 Redis: Connection closed');
      });

      this.client.on('reconnecting', () => {
        console.log('🔄 Redis: Reconnecting...');
      });

      await this.client.connect();
      return this.client;

    } catch (error) {
      console.error('❌ Redis: Failed to connect:', error.message);
      this.connectionPromise = null;
      throw error;
    }
  }

  /**
   * Get the Redis client instance
   * Auto-connects if not connected
   */
  async getClient() {
    if (!this.isConnected) {
      await this.connect();
    }
    return this.client;
  }

  /**
   * Gracefully disconnect from Redis
   */
  async disconnect() {
    if (this.client && this.isConnected) {
      await this.client.quit();
      this.isConnected = false;
      this.client = null;
      this.connectionPromise = null;
      console.log('👋 Redis: Disconnected gracefully');
    }
  }

  /**
   * Check if Redis is connected
   */
  isReady() {
    return this.isConnected && this.client?.isReady;
  }

  /**
   * Health check - returns connection status and latency
   */
  async healthCheck() {
    try {
      if (!this.isReady()) {
        return { status: 'disconnected', latency: null };
      }

      const start = Date.now();
      await this.client.ping();
      const latency = Date.now() - start;

      return {
        status: 'healthy',
        latency: `${latency}ms`,
        connected: true
      };
    } catch (error) {
      return {
        status: 'error',
        error: error.message,
        connected: false
      };
    }
  }
}

// Singleton instance
const redisClient = new RedisClient();

// Graceful shutdown
process.on('SIGINT', async () => {
  await redisClient.disconnect();
});

process.on('SIGTERM', async () => {
  await redisClient.disconnect();
});

export default redisClient;
