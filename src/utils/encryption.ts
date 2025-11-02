/**
 * Encryption Utilities
 * Provides encryption and decryption functionality for sensitive data
 */

import crypto from 'crypto';
import bcrypt from 'bcrypt';
import config from '../config';
import logger from './logger';
import { ApiError } from './error-handler';
import { ErrorCodes } from '../types';

/**
 * Encryption algorithm
 */
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const SALT_LENGTH = 64;
const TAG_LENGTH = 16;
const KEY_LENGTH = 32;

/**
 * Encrypted data interface
 */
export interface EncryptedData {
  encrypted: string;
  iv: string;
  tag: string;
}

/**
 * Encryption service class
 */
class EncryptionService {
  private encryptionKey: Buffer;

  constructor() {
    this.encryptionKey = this.deriveKey(config.SECURITY.ENCRYPTION_KEY);
  }

  /**
   * Derive encryption key from password
   * @param password - Password to derive key from
   * @returns Derived key buffer
   */
  private deriveKey(password: string): Buffer {
    return crypto.scryptSync(password, 'salt', KEY_LENGTH);
  }

  /**
   * Encrypt data
   * @param text - Text to encrypt
   * @returns Encrypted data object
   */
  public encrypt(text: string): EncryptedData {
    try {
      const iv = crypto.randomBytes(IV_LENGTH);
      const cipher = crypto.createCipheriv(ALGORITHM, this.encryptionKey, iv);

      let encrypted = cipher.update(text, 'utf8', 'hex');
      encrypted += cipher.final('hex');

      const tag = cipher.getAuthTag();

      return {
        encrypted,
        iv: iv.toString('hex'),
        tag: tag.toString('hex'),
      };
    } catch (error) {
      logger.error(`Encryption failed: ${(error as Error).message}`);
      throw new ApiError(
        ErrorCodes.ENCRYPTION_ERROR,
        'Failed to encrypt data',
        error,
        500
      );
    }
  }

  /**
   * Decrypt data
   * @param encryptedData - Encrypted data object
   * @returns Decrypted text
   */
  public decrypt(encryptedData: EncryptedData): string {
    try {
      const iv = Buffer.from(encryptedData.iv, 'hex');
      const tag = Buffer.from(encryptedData.tag, 'hex');
      const decipher = crypto.createDecipheriv(ALGORITHM, this.encryptionKey, iv);

      decipher.setAuthTag(tag);

      let decrypted = decipher.update(encryptedData.encrypted, 'hex', 'utf8');
      decrypted += decipher.final('utf8');

      return decrypted;
    } catch (error) {
      logger.error(`Decryption failed: ${(error as Error).message}`);
      throw new ApiError(
        ErrorCodes.DECRYPTION_ERROR,
        'Failed to decrypt data',
        error,
        500
      );
    }
  }

  /**
   * Hash password using bcrypt
   * @param password - Password to hash
   * @returns Hashed password
   */
  public async hashPassword(password: string): Promise<string> {
    try {
      const saltRounds = config.SECURITY.BCRYPT_ROUNDS;
      const hash = await bcrypt.hash(password, saltRounds);
      return hash;
    } catch (error) {
      logger.error(`Password hashing failed: ${(error as Error).message}`);
      throw new ApiError(
        ErrorCodes.ENCRYPTION_ERROR,
        'Failed to hash password',
        error,
        500
      );
    }
  }

  /**
   * Compare password with hash
   * @param password - Plain text password
   * @param hash - Hashed password
   * @returns True if password matches hash
   */
  public async comparePassword(password: string, hash: string): Promise<boolean> {
    try {
      return await bcrypt.compare(password, hash);
    } catch (error) {
      logger.error(`Password comparison failed: ${(error as Error).message}`);
      throw new ApiError(
        ErrorCodes.ENCRYPTION_ERROR,
        'Failed to compare password',
        error,
        500
      );
    }
  }

  /**
   * Generate secure random string
   * @param length - Length of random string
   * @returns Random string
   */
  public generateRandomString(length: number = 32): string {
    return crypto.randomBytes(length).toString('hex');
  }

  /**
   * Generate random token
   * @param length - Token length (default: 64)
   * @returns Random token
   */
  public generateToken(length: number = 64): string {
    return crypto.randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length);
  }

  /**
   * Create HMAC signature
   * @param data - Data to sign
   * @param secret - Secret key
   * @returns HMAC signature
   */
  public createHmac(data: string, secret?: string): string {
    const key = secret || config.SECURITY.TOKEN_SECRET;
    return crypto.createHmac('sha256', key).update(data).digest('hex');
  }

  /**
   * Verify HMAC signature
   * @param data - Original data
   * @param signature - Signature to verify
   * @param secret - Secret key
   * @returns True if signature is valid
   */
  public verifyHmac(data: string, signature: string, secret?: string): boolean {
    const expectedSignature = this.createHmac(data, secret);
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature)
    );
  }

  /**
   * Hash data using SHA-256
   * @param data - Data to hash
   * @returns SHA-256 hash
   */
  public sha256(data: string): string {
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  /**
   * Generate UUID v4
   * @returns UUID string
   */
  public generateUuid(): string {
    return crypto.randomUUID();
  }

  /**
   * Encrypt JSON object
   * @param obj - Object to encrypt
   * @returns Encrypted data
   */
  public encryptObject(obj: any): EncryptedData {
    const jsonString = JSON.stringify(obj);
    return this.encrypt(jsonString);
  }

  /**
   * Decrypt to JSON object
   * @param encryptedData - Encrypted data
   * @returns Decrypted object
   */
  public decryptObject<T = any>(encryptedData: EncryptedData): T {
    const jsonString = this.decrypt(encryptedData);
    return JSON.parse(jsonString) as T;
  }
}

// Export singleton instance
export default new EncryptionService();

