/**
 * Metorial API Service
 * Handles integration with Metorial API for enhanced analytics and insights
 */

import axios, { AxiosInstance } from 'axios';
import config from '../config';
import logger from '../utils/logger';
import { ApiError } from '../utils/error-handler';
import { ErrorCodes } from '../types';

/**
 * Metorial API request interface
 */
export interface MetorialRequest {
  endpoint: string;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  data?: any;
  params?: Record<string, any>;
}

/**
 * Metorial API response interface
 */
export interface MetorialResponse<T = any> {
  success: boolean;
  data: T;
  metadata?: {
    timestamp: number;
    requestId?: string;
  };
}

/**
 * Analytics event interface
 */
export interface AnalyticsEvent {
  eventType: string;
  userId?: string;
  sessionId?: string;
  properties?: Record<string, any>;
  timestamp?: number;
}

/**
 * Metorial API service class
 * Manages interactions with Metorial API
 */
class MetorialService {
  private client: AxiosInstance;
  private isConfigured: boolean = false;

  constructor() {
    this.client = axios.create({
      baseURL: config.METORIAL.BASE_URL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.initialize();
  }

  /**
   * Initialize Metorial service
   */
  private initialize(): void {
    const { API_KEY } = config.METORIAL;

    if (!API_KEY) {
      logger.warn('Metorial API key not configured. Metorial functionality will be disabled.');
      this.isConfigured = false;
      return;
    }

    // Set authorization header
    this.client.defaults.headers.common['Authorization'] = `Bearer ${API_KEY}`;

    // Add request interceptor for logging
    this.client.interceptors.request.use(
      (config) => {
        logger.debug(`Metorial API Request: ${config.method?.toUpperCase()} ${config.url}`);
        return config;
      },
      (error) => {
        logger.error(`Metorial API Request Error: ${error.message}`);
        return Promise.reject(error);
      }
    );

    // Add response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => {
        logger.debug(`Metorial API Response: ${response.status} ${response.config.url}`);
        return response;
      },
      (error) => {
        logger.error(`Metorial API Response Error: ${error.message}`);
        return Promise.reject(error);
      }
    );

    this.isConfigured = true;
    logger.info('Metorial service initialized successfully');
  }

  /**
   * Make API request to Metorial
   * @param request - Request configuration
   * @returns API response
   */
  public async makeRequest<T = any>(request: MetorialRequest): Promise<MetorialResponse<T>> {
    if (!this.isConfigured) {
      throw new ApiError(
        ErrorCodes.SERVICE_UNAVAILABLE,
        'Metorial service is not configured',
        null,
        503
      );
    }

    try {
      const { endpoint, method = 'GET', data, params } = request;

      const response = await this.client.request({
        url: endpoint,
        method,
        data,
        params,
      });

      return {
        success: true,
        data: response.data,
        metadata: {
          timestamp: Date.now(),
          requestId: response.headers['x-request-id'],
        },
      };
    } catch (error) {
      logger.error(`Metorial API request failed: ${(error as Error).message}`);

      throw new ApiError(
        ErrorCodes.EXTERNAL_SERVICE_ERROR,
        `Metorial API request failed: ${(error as Error).message}`,
        (error as any).response?.data,
        (error as any).response?.status || 500
      );
    }
  }

  /**
   * Track analytics event
   * @param event - Analytics event data
   * @returns Tracking result
   */
  public async trackEvent(event: AnalyticsEvent): Promise<MetorialResponse> {
    if (!this.isConfigured) {
      logger.warn('Metorial service not configured, skipping event tracking');
      return {
        success: false,
        data: { message: 'Service not configured' },
      };
    }

    try {
      const eventData = {
        ...event,
        timestamp: event.timestamp || Date.now(),
      };

      const response = await this.makeRequest({
        endpoint: '/v1/events',
        method: 'POST',
        data: eventData,
      });

      logger.info(`Analytics event tracked: ${event.eventType}`);

      return response;
    } catch (error) {
      logger.error(`Failed to track analytics event: ${(error as Error).message}`);
      
      // Don't throw error for analytics tracking failures
      return {
        success: false,
        data: { message: (error as Error).message },
      };
    }
  }

  /**
   * Get user analytics
   * @param userId - User ID
   * @returns User analytics data
   */
  public async getUserAnalytics(userId: string): Promise<MetorialResponse> {
    return await this.makeRequest({
      endpoint: `/v1/analytics/users/${userId}`,
      method: 'GET',
    });
  }

  /**
   * Get aggregated metrics
   * @param metricType - Type of metrics to retrieve
   * @param timeRange - Time range for metrics
   * @returns Aggregated metrics
   */
  public async getMetrics(
    metricType: string,
    timeRange?: { start: number; end: number }
  ): Promise<MetorialResponse> {
    return await this.makeRequest({
      endpoint: '/v1/metrics',
      method: 'GET',
      params: {
        type: metricType,
        ...timeRange,
      },
    });
  }

  /**
   * Create insight
   * @param data - Insight data
   * @returns Created insight
   */
  public async createInsight(data: Record<string, any>): Promise<MetorialResponse> {
    return await this.makeRequest({
      endpoint: '/v1/insights',
      method: 'POST',
      data,
    });
  }

  /**
   * Get insights
   * @param filters - Optional filters
   * @returns List of insights
   */
  public async getInsights(filters?: Record<string, any>): Promise<MetorialResponse> {
    return await this.makeRequest({
      endpoint: '/v1/insights',
      method: 'GET',
      params: filters,
    });
  }

  /**
   * Batch track events
   * @param events - Array of events to track
   * @returns Batch tracking result
   */
  public async batchTrackEvents(events: AnalyticsEvent[]): Promise<MetorialResponse> {
    if (!this.isConfigured) {
      logger.warn('Metorial service not configured, skipping batch event tracking');
      return {
        success: false,
        data: { message: 'Service not configured' },
      };
    }

    try {
      const eventsData = events.map(event => ({
        ...event,
        timestamp: event.timestamp || Date.now(),
      }));

      const response = await this.makeRequest({
        endpoint: '/v1/events/batch',
        method: 'POST',
        data: { events: eventsData },
      });

      logger.info(`Batch tracked ${events.length} analytics events`);

      return response;
    } catch (error) {
      logger.error(`Failed to batch track events: ${(error as Error).message}`);
      
      return {
        success: false,
        data: { message: (error as Error).message },
      };
    }
  }

  /**
   * Get service health status
   * @returns Health check result
   */
  public async healthCheck(): Promise<MetorialResponse> {
    if (!this.isConfigured) {
      return {
        success: false,
        data: { status: 'unconfigured' },
      };
    }

    try {
      const response = await this.makeRequest({
        endpoint: '/v1/health',
        method: 'GET',
      });

      return response;
    } catch (error) {
      return {
        success: false,
        data: { status: 'unavailable', error: (error as Error).message },
      };
    }
  }

  /**
   * Check if service is configured
   * @returns Configuration status
   */
  public isServiceConfigured(): boolean {
    return this.isConfigured;
  }
}

// Export singleton instance
export default new MetorialService();

