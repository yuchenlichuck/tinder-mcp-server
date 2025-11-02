/**
 * Authentication Routes
 * Handles authentication-related endpoints
 */

import express, { Request, Response, Router } from 'express';
import { z } from 'zod';
import logger from '../utils/logger';
import { handleHttpError } from '../utils/error-handler';
import enhancedAuth from '../services/enhanced-auth';
import { validateBody } from '../middleware/validation-middleware';
import baseSchema from '../schemas/common/base.schema';
import { rateLimitLoginAttempts } from '../middleware/security';
import auditLogger, { AuditEventType, AuditSeverity } from '../utils/audit-logger';

// Create router
const router: Router = express.Router();

/**
 * Send SMS verification code
 * POST /mcp/auth/sms/send
 */
router.post(
  '/sms/send',
  rateLimitLoginAttempts,
  validateBody('auth.sms.request'),
  async (req: Request, res: Response) => {
    try {
      const { phoneNumber } = req.body;
      
      const result = await enhancedAuth.authenticateWithSms(phoneNumber);
      
      auditLogger.logAuth(
        AuditEventType.LOGIN_SUCCESS,
        undefined,
        'success',
        { phoneNumber: phoneNumber.slice(-4), step: 'verification_sent' }
      );
      
      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      auditLogger.logAuth(
        AuditEventType.LOGIN_FAILED,
        undefined,
        'failure',
        { phoneNumber: req.body.phoneNumber?.slice(-4), error: (error as Error).message }
      );
      handleHttpError(res, error as Error);
    }
  }
);

/**
 * Validate SMS verification code
 * POST /mcp/auth/sms/validate
 */
router.post(
  '/sms/validate',
  rateLimitLoginAttempts,
  validateBody('auth.otpVerification.request'),
  async (req: Request, res: Response) => {
    try {
      const { phoneNumber, otpCode } = req.body;
      
      const result = await enhancedAuth.authenticateWithSms(phoneNumber, otpCode);
      
      auditLogger.logAuth(
        AuditEventType.LOGIN_SUCCESS,
        result.userId,
        'success',
        { 
          phoneNumber: phoneNumber.slice(-4), 
          provider: result.provider,
          isNewUser: result.isNewUser 
        }
      );
      
      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      auditLogger.logAuth(
        AuditEventType.LOGIN_FAILED,
        undefined,
        'failure',
        { phoneNumber: req.body.phoneNumber?.slice(-4), error: (error as Error).message }
      );
      handleHttpError(res, error as Error);
    }
  }
);

/**
 * Authenticate with Facebook
 * POST /mcp/auth/facebook
 */
router.post(
  '/facebook',
  rateLimitLoginAttempts,
  validateBody('auth.facebook.request'),
  async (req: Request, res: Response) => {
    try {
      const { accessToken, isAuthCode } = req.body;
      
      const result = await enhancedAuth.authenticateWithFacebook(
        accessToken,
        isAuthCode || false
      );
      
      auditLogger.logAuth(
        AuditEventType.LOGIN_SUCCESS,
        result.userId,
        'success',
        { 
          provider: result.provider,
          isNewUser: result.isNewUser 
        }
      );
      
      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      auditLogger.logAuth(
        AuditEventType.LOGIN_FAILED,
        undefined,
        'failure',
        { provider: 'facebook', error: (error as Error).message }
      );
      handleHttpError(res, error as Error);
    }
  }
);

/**
 * Get Facebook OAuth URL
 * GET /mcp/auth/facebook/url
 */
router.get('/facebook/url', async (req: Request, res: Response) => {
  try {
    const state = req.query.state as string | undefined;
    const url = enhancedAuth.getFacebookAuthUrl(state);
    
    res.json({
      success: true,
      data: { url }
    });
  } catch (error) {
    handleHttpError(res, error as Error);
  }
});

/**
 * Facebook OAuth callback
 * GET /mcp/auth/facebook/callback
 */
router.get('/facebook/callback', async (req: Request, res: Response) => {
  try {
    const { code, state } = req.query;
    
    if (!code) {
      return res.status(400).json({
        success: false,
        error: { message: 'Authorization code is required' }
      });
    }
    
    const result = await enhancedAuth.authenticateWithFacebook(code as string, true);
    
    auditLogger.logAuth(
      AuditEventType.LOGIN_SUCCESS,
      result.userId,
      'success',
      { provider: 'facebook', state }
    );
    
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    auditLogger.logAuth(
      AuditEventType.LOGIN_FAILED,
      undefined,
      'failure',
      { provider: 'facebook', error: (error as Error).message }
    );
    handleHttpError(res, error as Error);
  }
});

/**
 * Verify CAPTCHA
 * POST /mcp/auth/captcha
 */
router.post(
  '/captcha',
  validateBody(
    // Inline schema for CAPTCHA verification
    z.object({
      captchaInput: baseSchema.nonEmptyString,
      vendor: baseSchema.nonEmptyString.refine(
        (val: string) => ['arkose', 'recaptcha'].includes(val),
        { message: 'Vendor must be either "arkose" or "recaptcha"' }
      )
    })
  ),
  async (req: Request, res: Response) => {
    try {
      const { captchaInput, vendor } = req.body;
      
      const isValid = await enhancedAuth.verifyCaptcha(captchaInput, vendor);
      
      res.json({
        success: true,
        data: { verified: isValid }
      });
    } catch (error) {
      handleHttpError(res, error as Error);
    }
  }
);

/**
 * Refresh authentication token
 * POST /mcp/auth/refresh
 */
router.post(
  '/refresh',
  validateBody('auth.refreshToken.request'),
  async (req: Request, res: Response) => {
    try {
      const userId = req.headers['x-user-id'] as string;
      
      if (!userId) {
        return res.status(400).json({
          success: false,
          error: {
            message: 'User ID is required in x-user-id header'
          }
        });
      }
      
      const result = await enhancedAuth.refreshAuthentication(userId);
      
      auditLogger.logAuth(
        AuditEventType.TOKEN_REFRESH,
        userId,
        'success',
        { sessionId: result.sessionId }
      );
      
      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      auditLogger.logAuth(
        AuditEventType.TOKEN_REFRESH,
        req.headers['x-user-id'] as string,
        'failure',
        { error: (error as Error).message }
      );
      return handleHttpError(res, error as Error);
    }
  }
);

/**
 * Logout
 * POST /mcp/auth/logout
 */
router.post(
  '/logout',
  validateBody('auth.logout.request'),
  async (req: Request, res: Response) => {
    try {
      const userId = req.headers['x-user-id'] as string;
      const provider = req.body.provider as 'facebook' | undefined;
      
      if (!userId) {
        return res.status(400).json({
          success: false,
          error: {
            message: 'User ID is required in x-user-id header'
          }
        });
      }
      
      await enhancedAuth.logout(userId, provider);
      
      auditLogger.logAuth(
        AuditEventType.LOGOUT,
        userId,
        'success',
        { provider }
      );
      
      res.json({
        success: true,
        data: {
          status: 'success',
          message: 'Successfully logged out'
        }
      });
    } catch (error) {
      auditLogger.logAuth(
        AuditEventType.LOGOUT,
        req.headers['x-user-id'] as string,
        'failure',
        { error: (error as Error).message }
      );
      return handleHttpError(res, error as Error);
    }
  }
);

/**
 * Password reset request
 * POST /mcp/auth/password-reset
 */
router.post(
  '/password-reset',
  validateBody('auth.passwordReset.request'),
  async (req: Request, res: Response) => {
    try {
      const { email } = req.body;
      
      // In a real implementation, this would send a password reset email
      // For now, just log the request
      logger.info(`Password reset requested for email: ${email}`);
      
      res.json({
        success: true,
        data: {
          status: 'success',
          message: 'Password reset instructions sent to your email'
        }
      });
    } catch (error) {
      handleHttpError(res, error as Error);
    }
  }
);

/**
 * Password reset confirmation
 * POST /mcp/auth/password-reset/confirm
 */
router.post(
  '/password-reset/confirm',
  validateBody('auth.passwordReset.confirm'),
  async (req: Request, res: Response) => {
    try {
      const { token } = req.body;
      
      // In a real implementation, this would verify the token and update the password
      // For now, just log the request
      logger.info(`Password reset confirmation with token: ${token.substring(0, 8)}...`);
      
      res.json({
        success: true,
        data: {
          status: 'success',
          message: 'Password has been reset successfully'
        }
      });
    } catch (error) {
      handleHttpError(res, error as Error);
    }
  }
);

export default router;