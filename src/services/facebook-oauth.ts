/**
 * Facebook OAuth Service
 * Handles Facebook authentication and API integration
 */

import axios, { AxiosInstance } from 'axios';
import config from '../config';
import logger from '../utils/logger';
import { ApiError } from '../utils/error-handler';
import { ErrorCodes } from '../types';

/**
 * Facebook user profile interface
 */
export interface FacebookUserProfile {
  id: string;
  name: string;
  email?: string;
  picture?: {
    data: {
      url: string;
    };
  };
  birthday?: string;
  gender?: string;
  locale?: string;
}

/**
 * Facebook auth result interface
 */
export interface FacebookAuthResult {
  accessToken: string;
  expiresIn: number;
  tokenType: string;
  userId?: string;
}

/**
 * Facebook OAuth service class
 * Manages Facebook authentication and API operations
 */
class FacebookOAuthService {
  private graphApiClient: AxiosInstance;
  private isConfigured: boolean = false;
  private readonly GRAPH_API_URL = 'https://graph.facebook.com';

  constructor() {
    this.graphApiClient = axios.create({
      baseURL: this.GRAPH_API_URL,
      timeout: 10000,
    });

    this.initialize();
  }

  /**
   * Initialize Facebook OAuth service
   */
  private initialize(): void {
    const { APP_ID, APP_SECRET } = config.FACEBOOK;

    if (!APP_ID || !APP_SECRET) {
      logger.warn('Facebook credentials not configured. Facebook OAuth will be disabled.');
      this.isConfigured = false;
      return;
    }

    this.isConfigured = true;
    logger.info('Facebook OAuth service initialized successfully');
  }

  /**
   * Generate Facebook OAuth URL
   * @param state - Optional state parameter for security
   * @returns OAuth authorization URL
   */
  public getAuthorizationUrl(state?: string): string {
    if (!this.isConfigured) {
      throw new ApiError(
        ErrorCodes.SERVICE_UNAVAILABLE,
        'Facebook OAuth service is not configured',
        null,
        503
      );
    }

    const params = new URLSearchParams({
      client_id: config.FACEBOOK.APP_ID,
      redirect_uri: config.FACEBOOK.REDIRECT_URI,
      scope: 'public_profile,email,user_birthday,user_gender',
      response_type: 'code',
      state: state || this.generateState(),
    });

    return `https://www.facebook.com/v18.0/dialog/oauth?${params.toString()}`;
  }

  /**
   * Generate state parameter for OAuth security
   * @returns Random state string
   */
  private generateState(): string {
    return Math.random().toString(36).substring(2, 15) + 
           Math.random().toString(36).substring(2, 15);
  }

  /**
   * Exchange authorization code for access token
   * @param code - Authorization code from Facebook
   * @returns Authentication result with access token
   */
  public async getAccessToken(code: string): Promise<FacebookAuthResult> {
    if (!this.isConfigured) {
      throw new ApiError(
        ErrorCodes.SERVICE_UNAVAILABLE,
        'Facebook OAuth service is not configured',
        null,
        503
      );
    }

    try {
      const params = new URLSearchParams({
        client_id: config.FACEBOOK.APP_ID,
        client_secret: config.FACEBOOK.APP_SECRET,
        redirect_uri: config.FACEBOOK.REDIRECT_URI,
        code: code,
      });

      const response = await axios.get(
        `${this.GRAPH_API_URL}/${config.FACEBOOK.GRAPH_API_VERSION}/oauth/access_token`,
        { params }
      );

      const { access_token, expires_in, token_type } = response.data;

      logger.info('Facebook access token obtained successfully');

      return {
        accessToken: access_token,
        expiresIn: expires_in,
        tokenType: token_type,
      };
    } catch (error) {
      logger.error(`Failed to get Facebook access token: ${(error as Error).message}`);

      throw new ApiError(
        ErrorCodes.AUTHENTICATION_FAILED,
        `Failed to obtain Facebook access token: ${(error as Error).message}`,
        (error as any).response?.data,
        401
      );
    }
  }

  /**
   * Validate Facebook access token
   * @param accessToken - Facebook access token
   * @returns Validation result with token info
   */
  public async validateAccessToken(accessToken: string): Promise<{
    isValid: boolean;
    data?: any;
  }> {
    if (!this.isConfigured) {
      throw new ApiError(
        ErrorCodes.SERVICE_UNAVAILABLE,
        'Facebook OAuth service is not configured',
        null,
        503
      );
    }

    try {
      const appToken = `${config.FACEBOOK.APP_ID}|${config.FACEBOOK.APP_SECRET}`;

      const response = await this.graphApiClient.get(
        `/${config.FACEBOOK.GRAPH_API_VERSION}/debug_token`,
        {
          params: {
            input_token: accessToken,
            access_token: appToken,
          },
        }
      );

      const { data } = response.data;

      if (data.is_valid) {
        logger.info(`Facebook access token validated for user: ${data.user_id}`);
        return { isValid: true, data };
      }

      logger.warn('Invalid Facebook access token');
      return { isValid: false };
    } catch (error) {
      logger.error(`Failed to validate Facebook access token: ${(error as Error).message}`);

      throw new ApiError(
        ErrorCodes.AUTHENTICATION_FAILED,
        `Failed to validate Facebook access token: ${(error as Error).message}`,
        (error as any).response?.data,
        401
      );
    }
  }

  /**
   * Get Facebook user profile
   * @param accessToken - Facebook access token
   * @returns User profile data
   */
  public async getUserProfile(accessToken: string): Promise<FacebookUserProfile> {
    if (!this.isConfigured) {
      throw new ApiError(
        ErrorCodes.SERVICE_UNAVAILABLE,
        'Facebook OAuth service is not configured',
        null,
        503
      );
    }

    try {
      const response = await this.graphApiClient.get(
        `/${config.FACEBOOK.GRAPH_API_VERSION}/me`,
        {
          params: {
            fields: 'id,name,email,picture,birthday,gender,locale',
            access_token: accessToken,
          },
        }
      );

      logger.info(`Retrieved Facebook profile for user: ${response.data.id}`);

      return response.data as FacebookUserProfile;
    } catch (error) {
      logger.error(`Failed to get Facebook user profile: ${(error as Error).message}`);

      throw new ApiError(
        ErrorCodes.EXTERNAL_SERVICE_ERROR,
        `Failed to retrieve Facebook user profile: ${(error as Error).message}`,
        (error as any).response?.data,
        500
      );
    }
  }

  /**
   * Exchange short-lived token for long-lived token
   * @param shortLivedToken - Short-lived access token
   * @returns Long-lived access token
   */
  public async getLongLivedToken(shortLivedToken: string): Promise<FacebookAuthResult> {
    if (!this.isConfigured) {
      throw new ApiError(
        ErrorCodes.SERVICE_UNAVAILABLE,
        'Facebook OAuth service is not configured',
        null,
        503
      );
    }

    try {
      const params = new URLSearchParams({
        grant_type: 'fb_exchange_token',
        client_id: config.FACEBOOK.APP_ID,
        client_secret: config.FACEBOOK.APP_SECRET,
        fb_exchange_token: shortLivedToken,
      });

      const response = await axios.get(
        `${this.GRAPH_API_URL}/${config.FACEBOOK.GRAPH_API_VERSION}/oauth/access_token`,
        { params }
      );

      const { access_token, expires_in, token_type } = response.data;

      logger.info('Long-lived Facebook token obtained successfully');

      return {
        accessToken: access_token,
        expiresIn: expires_in,
        tokenType: token_type,
      };
    } catch (error) {
      logger.error(`Failed to get long-lived Facebook token: ${(error as Error).message}`);

      throw new ApiError(
        ErrorCodes.AUTHENTICATION_FAILED,
        `Failed to obtain long-lived token: ${(error as Error).message}`,
        (error as any).response?.data,
        401
      );
    }
  }

  /**
   * Revoke Facebook access token
   * @param accessToken - Access token to revoke
   * @returns Revocation status
   */
  public async revokeAccessToken(accessToken: string): Promise<boolean> {
    if (!this.isConfigured) {
      throw new ApiError(
        ErrorCodes.SERVICE_UNAVAILABLE,
        'Facebook OAuth service is not configured',
        null,
        503
      );
    }

    try {
      await this.graphApiClient.delete(
        `/${config.FACEBOOK.GRAPH_API_VERSION}/me/permissions`,
        {
          params: { access_token: accessToken },
        }
      );

      logger.info('Facebook access token revoked successfully');
      return true;
    } catch (error) {
      logger.error(`Failed to revoke Facebook access token: ${(error as Error).message}`);

      throw new ApiError(
        ErrorCodes.EXTERNAL_SERVICE_ERROR,
        `Failed to revoke access token: ${(error as Error).message}`,
        (error as any).response?.data,
        500
      );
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
export default new FacebookOAuthService();

