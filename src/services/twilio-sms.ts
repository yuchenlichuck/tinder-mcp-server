/**
 * Twilio SMS Service
 * Handles SMS messaging via Twilio API
 */

import twilio, { Twilio } from 'twilio';
import config from '../config';
import logger from '../utils/logger';
import { ApiError } from '../utils/error-handler';
import { ErrorCodes } from '../types';

/**
 * SMS verification result interface
 */
export interface SmsVerificationResult {
  status: 'sent' | 'verified' | 'failed';
  sid?: string;
  expiresIn?: number;
  message?: string;
}

/**
 * Twilio SMS service class
 * Manages SMS operations via Twilio
 */
class TwilioSmsService {
  private client: Twilio | null = null;
  private isConfigured: boolean = false;
  private verificationCodes: Map<string, { code: string; expiresAt: number }> = new Map();
  private readonly CODE_EXPIRY_MS = 300000; // 5 minutes
  private readonly CODE_LENGTH = 6;

  constructor() {
    this.initialize();
  }

  /**
   * Initialize Twilio client
   */
  private initialize(): void {
    try {
      const { ACCOUNT_SID, AUTH_TOKEN } = config.TWILIO;

      if (!ACCOUNT_SID || !AUTH_TOKEN) {
        logger.warn('Twilio credentials not configured. SMS functionality will be disabled.');
        this.isConfigured = false;
        return;
      }

      this.client = twilio(ACCOUNT_SID, AUTH_TOKEN);
      this.isConfigured = true;
      logger.info('Twilio SMS service initialized successfully');
    } catch (error) {
      logger.error(`Failed to initialize Twilio client: ${(error as Error).message}`);
      this.isConfigured = false;
    }
  }

  /**
   * Generate verification code
   * @returns 6-digit verification code
   */
  private generateVerificationCode(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  /**
   * Send SMS verification code
   * @param phoneNumber - Recipient phone number in E.164 format
   * @returns Verification result
   */
  public async sendVerificationCode(phoneNumber: string): Promise<SmsVerificationResult> {
    if (!this.isConfigured || !this.client) {
      throw new ApiError(
        ErrorCodes.SERVICE_UNAVAILABLE,
        'Twilio SMS service is not configured',
        null,
        503
      );
    }

    try {
      // Validate phone number format (basic E.164 validation)
      if (!phoneNumber.match(/^\+[1-9]\d{1,14}$/)) {
        throw new ApiError(
          ErrorCodes.VALIDATION_ERROR,
          'Invalid phone number format. Must be in E.164 format (e.g., +12345678900)',
          null,
          400
        );
      }

      // Generate verification code
      const code = this.generateVerificationCode();
      const expiresAt = Date.now() + this.CODE_EXPIRY_MS;

      // Store code for verification
      this.verificationCodes.set(phoneNumber, { code, expiresAt });

      // Send SMS
      const message = await this.client.messages.create({
        body: `Your verification code is: ${code}. This code will expire in 5 minutes.`,
        from: config.TWILIO.PHONE_NUMBER,
        to: phoneNumber,
      });

      logger.info(`SMS sent successfully to ${phoneNumber}, SID: ${message.sid}`);

      // Clean up expired codes periodically
      this.cleanupExpiredCodes();

      return {
        status: 'sent',
        sid: message.sid,
        expiresIn: this.CODE_EXPIRY_MS / 1000, // Convert to seconds
        message: 'Verification code sent successfully',
      };
    } catch (error) {
      logger.error(`Failed to send SMS to ${phoneNumber}: ${(error as Error).message}`);

      if (error instanceof ApiError) {
        throw error;
      }

      throw new ApiError(
        ErrorCodes.EXTERNAL_SERVICE_ERROR,
        `Failed to send SMS: ${(error as Error).message}`,
        error,
        500
      );
    }
  }

  /**
   * Verify SMS code
   * @param phoneNumber - Phone number to verify
   * @param code - Verification code
   * @returns Verification result
   */
  public async verifyCode(phoneNumber: string, code: string): Promise<SmsVerificationResult> {
    if (!this.isConfigured) {
      throw new ApiError(
        ErrorCodes.SERVICE_UNAVAILABLE,
        'Twilio SMS service is not configured',
        null,
        503
      );
    }

    try {
      const storedData = this.verificationCodes.get(phoneNumber);

      if (!storedData) {
        throw new ApiError(
          ErrorCodes.VALIDATION_ERROR,
          'No verification code found for this phone number',
          null,
          400
        );
      }

      // Check if code is expired
      if (Date.now() > storedData.expiresAt) {
        this.verificationCodes.delete(phoneNumber);
        throw new ApiError(
          ErrorCodes.VALIDATION_ERROR,
          'Verification code has expired',
          null,
          400
        );
      }

      // Verify code
      if (storedData.code !== code) {
        throw new ApiError(
          ErrorCodes.AUTHENTICATION_FAILED,
          'Invalid verification code',
          null,
          401
        );
      }

      // Remove used code
      this.verificationCodes.delete(phoneNumber);

      logger.info(`Verification code verified successfully for ${phoneNumber}`);

      return {
        status: 'verified',
        message: 'Phone number verified successfully',
      };
    } catch (error) {
      logger.error(`Failed to verify code for ${phoneNumber}: ${(error as Error).message}`);

      if (error instanceof ApiError) {
        throw error;
      }

      throw new ApiError(
        ErrorCodes.AUTHENTICATION_FAILED,
        `Code verification failed: ${(error as Error).message}`,
        error,
        401
      );
    }
  }

  /**
   * Send custom SMS message
   * @param phoneNumber - Recipient phone number
   * @param message - Message content
   * @returns Send result
   */
  public async sendMessage(phoneNumber: string, message: string): Promise<SmsVerificationResult> {
    if (!this.isConfigured || !this.client) {
      throw new ApiError(
        ErrorCodes.SERVICE_UNAVAILABLE,
        'Twilio SMS service is not configured',
        null,
        503
      );
    }

    try {
      const result = await this.client.messages.create({
        body: message,
        from: config.TWILIO.PHONE_NUMBER,
        to: phoneNumber,
      });

      logger.info(`Custom SMS sent successfully to ${phoneNumber}, SID: ${result.sid}`);

      return {
        status: 'sent',
        sid: result.sid,
        message: 'Message sent successfully',
      };
    } catch (error) {
      logger.error(`Failed to send custom SMS to ${phoneNumber}: ${(error as Error).message}`);

      throw new ApiError(
        ErrorCodes.EXTERNAL_SERVICE_ERROR,
        `Failed to send message: ${(error as Error).message}`,
        error,
        500
      );
    }
  }

  /**
   * Clean up expired verification codes
   */
  private cleanupExpiredCodes(): void {
    const now = Date.now();
    let cleanedCount = 0;

    for (const [phoneNumber, data] of this.verificationCodes.entries()) {
      if (now > data.expiresAt) {
        this.verificationCodes.delete(phoneNumber);
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      logger.debug(`Cleaned up ${cleanedCount} expired verification codes`);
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
export default new TwilioSmsService();

