/**
 * Security Middleware
 * Provides security-related middleware functions
 */

import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import config from '../config';
import logger from '../utils/logger';
import { ApiError } from '../utils/error-handler';
import { ErrorCodes } from '../types';
import encryptionService from '../utils/encryption';

/**
 * Extended Request interface with user data
 */
export interface AuthenticatedRequest extends Request {
  user?: {
    userId: string;
    sessionId?: string;
    [key: string]: any;
  };
}

/**
 * JWT token payload interface
 */
interface JwtPayload {
  userId: string;
  sessionId?: string;
  iat?: number;
  exp?: number;
}

/**
 * Login attempt tracking
 */
const loginAttempts = new Map<string, { count: number; lockedUntil?: number }>();

/**
 * Verify JWT token middleware
 */
export const verifyToken = (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new ApiError(
        ErrorCodes.AUTHENTICATION_FAILED,
        'No authentication token provided',
        null,
        401
      );
    }

    const token = authHeader.substring(7);

    try {
      const decoded = jwt.verify(token, config.SECURITY.JWT_SECRET) as JwtPayload;
      req.user = {
        userId: decoded.userId,
        sessionId: decoded.sessionId,
      };
      next();
    } catch (error) {
      throw new ApiError(
        ErrorCodes.AUTHENTICATION_FAILED,
        'Invalid or expired token',
        error,
        401
      );
    }
  } catch (error) {
    if (error instanceof ApiError) {
      res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
          timestamp: Date.now(),
        },
      });
    } else {
      next(error);
    }
  }
};

/**
 * Generate JWT token
 * @param userId - User ID
 * @param sessionId - Optional session ID
 * @returns JWT token
 */
export const generateJwtToken = (userId: string, sessionId?: string): string => {
  const payload: JwtPayload = {
    userId,
    sessionId: sessionId || encryptionService.generateUuid(),
  };

  return jwt.sign(payload, config.SECURITY.JWT_SECRET, {
    expiresIn: config.SECURITY.TOKEN_EXPIRY,
  });
};

/**
 * Rate limit login attempts to prevent brute force attacks
 */
export const rateLimitLoginAttempts = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  try {
    const identifier = req.body.phoneNumber || req.body.email || req.ip;

    if (!identifier) {
      return next();
    }

    const attempts = loginAttempts.get(identifier);
    const now = Date.now();

    // Check if account is locked
    if (attempts?.lockedUntil && now < attempts.lockedUntil) {
      const remainingTime = Math.ceil((attempts.lockedUntil - now) / 1000 / 60);
      throw new ApiError(
        ErrorCodes.RATE_LIMIT_EXCEEDED,
        `Account temporarily locked. Try again in ${remainingTime} minutes`,
        { lockedUntil: attempts.lockedUntil },
        429
      );
    }

    // Reset if lock period has expired
    if (attempts?.lockedUntil && now >= attempts.lockedUntil) {
      loginAttempts.delete(identifier);
    }

    next();
  } catch (error) {
    if (error instanceof ApiError) {
      res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
          timestamp: Date.now(),
          details: error.data,
        },
      });
    } else {
      next(error);
    }
  }
};

/**
 * Record failed login attempt
 * @param identifier - User identifier (phone, email, or IP)
 */
export const recordFailedLoginAttempt = (identifier: string): void => {
  const attempts = loginAttempts.get(identifier) || { count: 0 };
  attempts.count += 1;

  if (attempts.count >= config.SECURITY.MAX_LOGIN_ATTEMPTS) {
    attempts.lockedUntil = Date.now() + config.SECURITY.LOCKOUT_DURATION;
    logger.warn(`Account locked for ${identifier} due to too many failed attempts`);
  }

  loginAttempts.set(identifier, attempts);
};

/**
 * Clear login attempts after successful login
 * @param identifier - User identifier
 */
export const clearLoginAttempts = (identifier: string): void => {
  loginAttempts.delete(identifier);
};

/**
 * Sanitize input to prevent XSS attacks
 */
export const sanitizeInput = (req: Request, res: Response, next: NextFunction): void => {
  const sanitizeValue = (value: any): any => {
    if (typeof value === 'string') {
      // Remove potentially dangerous characters and scripts
      return value
        .replace(/<script[^>]*>.*?<\/script>/gi, '')
        .replace(/<[^>]+>/g, '')
        .replace(/javascript:/gi, '')
        .replace(/on\w+\s*=/gi, '');
    }
    if (typeof value === 'object' && value !== null) {
      const sanitized: any = Array.isArray(value) ? [] : {};
      for (const key in value) {
        sanitized[key] = sanitizeValue(value[key]);
      }
      return sanitized;
    }
    return value;
  };

  if (req.body) {
    req.body = sanitizeValue(req.body);
  }

  if (req.query) {
    req.query = sanitizeValue(req.query);
  }

  next();
};

/**
 * Check for suspicious patterns in requests
 */
export const detectSuspiciousActivity = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const suspiciousPatterns = [
    /(\b(union|select|insert|update|delete|drop|create|alter|exec|execute)\b)/gi,
    /(--|;|\/\*|\*\/|xp_)/gi,
    /(<script|javascript:|onerror=|onload=)/gi,
  ];

  const checkValue = (value: any): boolean => {
    if (typeof value === 'string') {
      return suspiciousPatterns.some(pattern => pattern.test(value));
    }
    if (typeof value === 'object' && value !== null) {
      return Object.values(value).some(checkValue);
    }
    return false;
  };

  const isSuspicious = 
    checkValue(req.body) || 
    checkValue(req.query) || 
    checkValue(req.params);

  if (isSuspicious) {
    logger.warn(`Suspicious request detected from ${req.ip}: ${req.method} ${req.path}`);
    
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'Invalid request detected',
        timestamp: Date.now(),
      },
    });
    return;
  }

  next();
};

/**
 * Require HTTPS in production
 */
export const requireHttps = (req: Request, res: Response, next: NextFunction): void => {
  if (config.NODE_ENV === 'production' && !req.secure && req.get('x-forwarded-proto') !== 'https') {
    logger.warn(`HTTP request rejected in production from ${req.ip}`);
    
    res.status(403).json({
      success: false,
      error: {
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'HTTPS required',
        timestamp: Date.now(),
      },
    });
    return;
  }

  next();
};

/**
 * Add security headers to response
 */
export const addSecurityHeaders = (req: Request, res: Response, next: NextFunction): void => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.removeHeader('X-Powered-By');

  next();
};

/**
 * Validate request signature for API calls
 */
export const validateRequestSignature = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  try {
    const signature = req.headers['x-signature'] as string;
    const timestamp = req.headers['x-timestamp'] as string;

    if (!signature || !timestamp) {
      throw new ApiError(
        ErrorCodes.AUTHENTICATION_FAILED,
        'Missing request signature or timestamp',
        null,
        401
      );
    }

    // Check timestamp is within 5 minutes
    const requestTime = parseInt(timestamp, 10);
    const now = Date.now();
    const timeDiff = Math.abs(now - requestTime);

    if (timeDiff > 300000) { // 5 minutes
      throw new ApiError(
        ErrorCodes.AUTHENTICATION_FAILED,
        'Request timestamp expired',
        null,
        401
      );
    }

    // Verify signature
    const payload = `${req.method}${req.path}${timestamp}${JSON.stringify(req.body || {})}`;
    const isValid = encryptionService.verifyHmac(payload, signature);

    if (!isValid) {
      throw new ApiError(
        ErrorCodes.AUTHENTICATION_FAILED,
        'Invalid request signature',
        null,
        401
      );
    }

    next();
  } catch (error) {
    if (error instanceof ApiError) {
      res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
          timestamp: Date.now(),
        },
      });
    } else {
      next(error);
    }
  }
};

