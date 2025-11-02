/**
 * Audit Logger
 * Comprehensive audit logging for security and compliance
 */

import logger from './logger';
import metorialService from '../services/metorial';

/**
 * Audit event types
 */
export enum AuditEventType {
  // Authentication events
  LOGIN_SUCCESS = 'login_success',
  LOGIN_FAILED = 'login_failed',
  LOGOUT = 'logout',
  TOKEN_REFRESH = 'token_refresh',
  PASSWORD_RESET = 'password_reset',
  
  // Authorization events
  ACCESS_GRANTED = 'access_granted',
  ACCESS_DENIED = 'access_denied',
  PERMISSION_CHANGED = 'permission_changed',
  
  // Data access events
  DATA_READ = 'data_read',
  DATA_CREATED = 'data_created',
  DATA_UPDATED = 'data_updated',
  DATA_DELETED = 'data_deleted',
  
  // Security events
  SUSPICIOUS_ACTIVITY = 'suspicious_activity',
  RATE_LIMIT_EXCEEDED = 'rate_limit_exceeded',
  INVALID_TOKEN = 'invalid_token',
  BRUTE_FORCE_ATTEMPT = 'brute_force_attempt',
  
  // System events
  SYSTEM_ERROR = 'system_error',
  CONFIGURATION_CHANGED = 'configuration_changed',
  SERVICE_STARTED = 'service_started',
  SERVICE_STOPPED = 'service_stopped',
}

/**
 * Audit event severity levels
 */
export enum AuditSeverity {
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  CRITICAL = 'critical',
}

/**
 * Audit event interface
 */
export interface AuditEvent {
  eventType: AuditEventType;
  severity: AuditSeverity;
  userId?: string;
  sessionId?: string;
  ipAddress?: string;
  userAgent?: string;
  resource?: string;
  action?: string;
  result?: 'success' | 'failure';
  details?: Record<string, any>;
  timestamp?: number;
}

/**
 * Audit logger class
 */
class AuditLogger {
  private eventQueue: AuditEvent[] = [];
  private readonly BATCH_SIZE = 50;
  private readonly FLUSH_INTERVAL = 60000; // 1 minute
  private flushTimer?: NodeJS.Timeout;

  constructor() {
    this.startFlushTimer();
  }

  /**
   * Log audit event
   * @param event - Audit event to log
   */
  public log(event: AuditEvent): void {
    const fullEvent: AuditEvent = {
      ...event,
      timestamp: event.timestamp || Date.now(),
    };

    // Log to Winston logger
    this.logToWinston(fullEvent);

    // Add to queue for batch processing
    this.eventQueue.push(fullEvent);

    // Flush if batch size reached
    if (this.eventQueue.length >= this.BATCH_SIZE) {
      this.flush();
    }

    // Immediately handle critical events
    if (event.severity === AuditSeverity.CRITICAL) {
      this.handleCriticalEvent(fullEvent);
    }
  }

  /**
   * Log to Winston logger
   * @param event - Audit event
   */
  private logToWinston(event: AuditEvent): void {
    const logMessage = `[AUDIT] ${event.eventType} - ${event.severity}`;
    const logData = {
      eventType: event.eventType,
      severity: event.severity,
      userId: event.userId,
      sessionId: event.sessionId,
      resource: event.resource,
      action: event.action,
      result: event.result,
      details: event.details,
      timestamp: event.timestamp,
    };

    switch (event.severity) {
      case AuditSeverity.CRITICAL:
      case AuditSeverity.ERROR:
        logger.error(logMessage, logData);
        break;
      case AuditSeverity.WARNING:
        logger.warn(logMessage, logData);
        break;
      default:
        logger.info(logMessage, logData);
    }
  }

  /**
   * Flush queued events to Metorial
   */
  private async flush(): Promise<void> {
    if (this.eventQueue.length === 0) {
      return;
    }

    const eventsToSend = [...this.eventQueue];
    this.eventQueue = [];

    try {
      // Send to Metorial for analytics
      if (metorialService.isServiceConfigured()) {
        await metorialService.batchTrackEvents(
          eventsToSend.map(event => ({
            eventType: event.eventType,
            userId: event.userId,
            sessionId: event.sessionId,
            timestamp: event.timestamp,
            properties: {
              severity: event.severity,
              resource: event.resource,
              action: event.action,
              result: event.result,
              ipAddress: event.ipAddress,
              userAgent: event.userAgent,
              ...event.details,
            },
          }))
        );
      }
    } catch (error) {
      logger.error(`Failed to flush audit events: ${(error as Error).message}`);
      // Don't throw - audit logging should not break the application
    }
  }

  /**
   * Start automatic flush timer
   */
  private startFlushTimer(): void {
    this.flushTimer = setInterval(() => {
      this.flush();
    }, this.FLUSH_INTERVAL);
  }

  /**
   * Stop flush timer
   */
  public stopFlushTimer(): void {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
    }
  }

  /**
   * Handle critical events immediately
   * @param event - Critical audit event
   */
  private handleCriticalEvent(event: AuditEvent): void {
    // Log to console for immediate visibility
    console.error('[CRITICAL AUDIT EVENT]', JSON.stringify(event, null, 2));

    // Could add additional alerting mechanisms here
    // e.g., send to monitoring service, trigger alerts, etc.
  }

  /**
   * Log authentication event
   */
  public logAuth(
    eventType: AuditEventType,
    userId: string | undefined,
    result: 'success' | 'failure',
    details?: Record<string, any>
  ): void {
    this.log({
      eventType,
      severity: result === 'success' ? AuditSeverity.INFO : AuditSeverity.WARNING,
      userId,
      result,
      action: 'authenticate',
      details,
    });
  }

  /**
   * Log security event
   */
  public logSecurity(
    eventType: AuditEventType,
    severity: AuditSeverity,
    details: Record<string, any>
  ): void {
    this.log({
      eventType,
      severity,
      action: 'security_check',
      details,
    });
  }

  /**
   * Log data access event
   */
  public logDataAccess(
    eventType: AuditEventType,
    userId: string,
    resource: string,
    action: string,
    result: 'success' | 'failure'
  ): void {
    this.log({
      eventType,
      severity: result === 'success' ? AuditSeverity.INFO : AuditSeverity.WARNING,
      userId,
      resource,
      action,
      result,
    });
  }

  /**
   * Log system event
   */
  public logSystem(
    eventType: AuditEventType,
    severity: AuditSeverity,
    details?: Record<string, any>
  ): void {
    this.log({
      eventType,
      severity,
      action: 'system_event',
      details,
    });
  }

  /**
   * Flush and cleanup on shutdown
   */
  public async shutdown(): Promise<void> {
    this.stopFlushTimer();
    await this.flush();
  }
}

// Export singleton instance
const auditLogger = new AuditLogger();

// Handle process termination
process.on('SIGINT', async () => {
  await auditLogger.shutdown();
});

process.on('SIGTERM', async () => {
  await auditLogger.shutdown();
});

export default auditLogger;
export { AuditLogger };

