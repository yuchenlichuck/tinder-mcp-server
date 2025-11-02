/**
 * Enhanced Authentication Service
 * Integrates Twilio SMS, Facebook OAuth, and Tinder API authentication
 */

import twilioSms from './twilio-sms';
import facebookOAuth from './facebook-oauth';
import authService from './authentication';
import metorialService from './metorial';
import logger from '../utils/logger';
import { ApiError } from '../utils/error-handler';
import { ErrorCodes, SmsAuthResult, FacebookAuthResult } from '../types';
import encryptionService from '../utils/encryption';
import { 
  generateJwtToken, 
  recordFailedLoginAttempt, 
  clearLoginAttempts 
} from '../middleware/security';

/**
 * Enhanced authentication result interface
 */
export interface EnhancedAuthResult {
  success: boolean;
  userId?: string;
  accessToken?: string;
  refreshToken?: string;
  sessionId?: string;
  provider: 'sms' | 'facebook' | 'tinder';
  isNewUser?: boolean;
  expiresIn?: number;
}

/**
 * Enhanced authentication service class
 */
class EnhancedAuthService {
  /**
   * Authenticate with SMS using Twilio
   * @param phoneNumber - Phone number in E.164 format
   * @param verificationCode - Optional verification code
   * @returns Enhanced authentication result
   */
  public async authenticateWithSms(
    phoneNumber: string,
    verificationCode?: string
  ): Promise<EnhancedAuthResult> {
    try {
      if (!twilioSms.isServiceConfigured()) {
        logger.warn('Twilio service not configured, falling back to Tinder API SMS');
        return await this.fallbackToTinderSms(phoneNumber, verificationCode);
      }

      if (!verificationCode) {
        // Step 1: Send verification code
        const result = await twilioSms.sendVerificationCode(phoneNumber);

        // Track event
        await metorialService.trackEvent({
          eventType: 'sms_verification_sent',
          properties: {
            phoneNumber: this.maskPhoneNumber(phoneNumber),
            provider: 'twilio',
          },
        });

        return {
          success: true,
          provider: 'sms',
          expiresIn: result.expiresIn,
        };
      } else {
        // Step 2: Verify code and authenticate
        const verifyResult = await twilioSms.verifyCode(phoneNumber, verificationCode);

        if (verifyResult.status !== 'verified') {
          recordFailedLoginAttempt(phoneNumber);
          throw new ApiError(
            ErrorCodes.AUTHENTICATION_FAILED,
            'SMS verification failed',
            null,
            401
          );
        }

        // Now authenticate with Tinder API
        const tinderAuth = await authService.authenticateWithSMS(phoneNumber, null);

        // Clear failed login attempts
        clearLoginAttempts(phoneNumber);

        // Generate session
        const sessionId = encryptionService.generateUuid();
        const accessToken = generateJwtToken(
          tinderAuth.userId || phoneNumber,
          sessionId
        );

        // Track event
        await metorialService.trackEvent({
          eventType: 'user_authenticated',
          userId: tinderAuth.userId,
          sessionId,
          properties: {
            provider: 'sms',
            phoneNumber: this.maskPhoneNumber(phoneNumber),
          },
        });

        return {
          success: true,
          userId: tinderAuth.userId,
          accessToken,
          sessionId,
          provider: 'sms',
          isNewUser: tinderAuth.isNewUser,
        };
      }
    } catch (error) {
      logger.error(`SMS authentication failed: ${(error as Error).message}`);

      if (verificationCode) {
        recordFailedLoginAttempt(phoneNumber);
      }

      if (error instanceof ApiError) {
        throw error;
      }

      throw new ApiError(
        ErrorCodes.AUTHENTICATION_FAILED,
        `SMS authentication failed: ${(error as Error).message}`,
        error,
        401
      );
    }
  }

  /**
   * Fallback to Tinder API SMS authentication
   */
  private async fallbackToTinderSms(
    phoneNumber: string,
    verificationCode: string | null
  ): Promise<EnhancedAuthResult> {
    const result = await authService.authenticateWithSMS(phoneNumber, verificationCode);

    if (result.status === 'otp_sent') {
      return {
        success: true,
        provider: 'sms',
        expiresIn: 300,
      };
    }

    const sessionId = encryptionService.generateUuid();
    const accessToken = generateJwtToken(result.userId!, sessionId);

    return {
      success: true,
      userId: result.userId,
      accessToken,
      sessionId,
      provider: 'sms',
      isNewUser: result.isNewUser,
    };
  }

  /**
   * Authenticate with Facebook
   * @param facebookAccessToken - Facebook access token or authorization code
   * @param isAuthCode - Whether the token is an authorization code
   * @returns Enhanced authentication result
   */
  public async authenticateWithFacebook(
    facebookAccessToken: string,
    isAuthCode: boolean = false
  ): Promise<EnhancedAuthResult> {
    try {
      if (!facebookOAuth.isServiceConfigured()) {
        logger.warn('Facebook OAuth not configured, using direct token authentication');
        return await this.authenticateWithFacebookDirect(facebookAccessToken);
      }

      let accessToken = facebookAccessToken;

      // Exchange auth code for access token if needed
      if (isAuthCode) {
        const tokenResult = await facebookOAuth.getAccessToken(facebookAccessToken);
        accessToken = tokenResult.accessToken;
      }

      // Validate the access token
      const validation = await facebookOAuth.validateAccessToken(accessToken);

      if (!validation.isValid) {
        throw new ApiError(
          ErrorCodes.AUTHENTICATION_FAILED,
          'Invalid Facebook access token',
          null,
          401
        );
      }

      // Get user profile
      const profile = await facebookOAuth.getUserProfile(accessToken);

      // Get long-lived token
      const longLivedToken = await facebookOAuth.getLongLivedToken(accessToken);

      // Authenticate with Tinder API using Facebook token
      const tinderAuth = await authService.authenticateWithFacebook(longLivedToken.accessToken);

      if (tinderAuth.status === 'onboarding_required') {
        return {
          success: true,
          provider: 'facebook',
          isNewUser: true,
        };
      }

      // Generate session
      const sessionId = encryptionService.generateUuid();
      const jwtToken = generateJwtToken(tinderAuth.userId!, sessionId);

      // Track event
      await metorialService.trackEvent({
        eventType: 'user_authenticated',
        userId: tinderAuth.userId,
        sessionId,
        properties: {
          provider: 'facebook',
          facebookId: profile.id,
        },
      });

      return {
        success: true,
        userId: tinderAuth.userId,
        accessToken: jwtToken,
        refreshToken: longLivedToken.accessToken,
        sessionId,
        provider: 'facebook',
        isNewUser: false,
        expiresIn: longLivedToken.expiresIn,
      };
    } catch (error) {
      logger.error(`Facebook authentication failed: ${(error as Error).message}`);

      if (error instanceof ApiError) {
        throw error;
      }

      throw new ApiError(
        ErrorCodes.AUTHENTICATION_FAILED,
        `Facebook authentication failed: ${(error as Error).message}`,
        error,
        401
      );
    }
  }

  /**
   * Direct Facebook authentication (fallback)
   */
  private async authenticateWithFacebookDirect(
    facebookToken: string
  ): Promise<EnhancedAuthResult> {
    const result = await authService.authenticateWithFacebook(facebookToken);

    if (result.status === 'onboarding_required') {
      return {
        success: true,
        provider: 'facebook',
        isNewUser: true,
      };
    }

    const sessionId = encryptionService.generateUuid();
    const accessToken = generateJwtToken(result.userId!, sessionId);

    return {
      success: true,
      userId: result.userId,
      accessToken,
      sessionId,
      provider: 'facebook',
      isNewUser: false,
    };
  }

  /**
   * Refresh authentication token
   * @param userId - User ID
   * @returns New authentication result
   */
  public async refreshAuthentication(userId: string): Promise<EnhancedAuthResult> {
    try {
      const newApiToken = await authService.refreshToken(userId);

      const sessionId = encryptionService.generateUuid();
      const accessToken = generateJwtToken(userId, sessionId);

      // Track event
      await metorialService.trackEvent({
        eventType: 'token_refreshed',
        userId,
        sessionId,
      });

      return {
        success: true,
        userId,
        accessToken,
        sessionId,
        provider: 'tinder',
      };
    } catch (error) {
      logger.error(`Token refresh failed: ${(error as Error).message}`);

      if (error instanceof ApiError) {
        throw error;
      }

      throw new ApiError(
        ErrorCodes.AUTHENTICATION_FAILED,
        `Token refresh failed: ${(error as Error).message}`,
        error,
        401
      );
    }
  }

  /**
   * Logout user
   * @param userId - User ID
   * @param provider - Authentication provider
   */
  public async logout(userId: string, provider?: 'facebook'): Promise<void> {
    try {
      // Remove Tinder API token
      authService.removeToken(userId);

      // Revoke Facebook token if applicable
      if (provider === 'facebook' && facebookOAuth.isServiceConfigured()) {
        // This would need the Facebook token, which we'd need to store
        logger.info(`Facebook token revocation requested for user: ${userId}`);
      }

      // Track event
      await metorialService.trackEvent({
        eventType: 'user_logged_out',
        userId,
        properties: {
          provider: provider || 'unknown',
        },
      });

      logger.info(`User logged out: ${userId}`);
    } catch (error) {
      logger.error(`Logout failed: ${(error as Error).message}`);
      throw error;
    }
  }

  /**
   * Get Facebook OAuth URL
   * @param state - Optional state parameter
   * @returns OAuth authorization URL
   */
  public getFacebookAuthUrl(state?: string): string {
    if (!facebookOAuth.isServiceConfigured()) {
      throw new ApiError(
        ErrorCodes.SERVICE_UNAVAILABLE,
        'Facebook OAuth is not configured',
        null,
        503
      );
    }

    return facebookOAuth.getAuthorizationUrl(state);
  }

  /**
   * Verify CAPTCHA
   * @param captchaResponse - CAPTCHA response
   * @param vendor - CAPTCHA vendor
   * @returns Verification result
   */
  public async verifyCaptcha(captchaResponse: string, vendor: string): Promise<boolean> {
    try {
      const result = await authService.verifyCaptcha(captchaResponse, vendor);
      return result.status === 'verified';
    } catch (error) {
      logger.error(`CAPTCHA verification failed: ${(error as Error).message}`);
      return false;
    }
  }

  /**
   * Mask phone number for privacy
   * @param phoneNumber - Phone number to mask
   * @returns Masked phone number
   */
  private maskPhoneNumber(phoneNumber: string): string {
    if (phoneNumber.length <= 6) {
      return '***';
    }
    const lastFour = phoneNumber.slice(-4);
    return `***${lastFour}`;
  }
}

// Export singleton instance
export default new EnhancedAuthService();

