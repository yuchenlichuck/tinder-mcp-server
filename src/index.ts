/**
 * Tinder API MCP Server
 * Main entry point
 */

import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import config from './config';
import logger from './utils/logger';
import { handleHttpError } from './utils/error-handler';
import apiGateway from './services/api-gateway';
import mcpServer from './mcp';
import authRoutes from './routes/auth';
import userRoutes from './routes/user';
import interactionRoutes from './routes/interaction';
import { 
  addSecurityHeaders, 
  sanitizeInput, 
  detectSuspiciousActivity,
  requireHttps 
} from './middleware/security';
import auditLogger, { AuditEventType, AuditSeverity } from './utils/audit-logger';

// Determine mode (HTTP server or MCP server)
const MODE = process.env.MODE || config.MCP.TRANSPORT;

// Initialize Express app
const app: Express = express();

// Apply security middleware first
app.use(addSecurityHeaders);
app.use(requireHttps);
app.use(sanitizeInput);
app.use(detectSuspiciousActivity);

// Apply other middleware
// SECURITY FIX: Enhanced Helmet configuration with explicit XSS protection and HSTS
app.use(helmet({
  // Enforce HTTPS with HSTS headers
  hsts: {
    maxAge: 31536000, // 1 year in seconds
    includeSubDomains: true,
    preload: true
  },
  // Enhanced XSS protection
  xssFilter: true,
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"], // Restrict script sources
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
      // Report violations to endpoint (optional)
      reportUri: '/report-violation'
    }
  },
  // Prevent MIME type sniffing
  noSniff: true
}));

// Redirect HTTP to HTTPS in production
if (config.NODE_ENV === 'production') {
  app.use((req, res, next) => {
    if (req.header('x-forwarded-proto') !== 'https') {
      res.redirect(`https://${req.header('host')}${req.url}`);
    } else {
      next();
    }
  });
}

app.use(cors()); // CORS support
app.use(express.json({
  // Additional protection against JSON-based attacks
  limit: '100kb' // Limit request body size
})); // Parse JSON request body

// Add route for CSP violation reports
app.post('/report-violation', (req, res) => {
  if (req.body) {
    logger.warn('CSP Violation:', req.body);
  }
  res.status(204).end();
});

// Request logging middleware
app.use((req: Request, _res: Response, next: NextFunction) => {
  logger.info(`${req.method} ${req.url}`);
  next();
});

// MCP server routes
app.use('/mcp/auth', authRoutes);
app.use('/mcp/user', userRoutes);
app.use('/mcp/interaction', interactionRoutes);

// MCP server tools endpoint
app.post('/mcp/tools', async (req: Request, res: Response) => {
  try {
    const { tool, params } = req.body;
    const result = await apiGateway.executeTool(tool, params);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    handleHttpError(res, error as Error);
  }
});

// MCP server resources endpoint
app.get('/mcp/resources/:resourceId', async (req: Request, res: Response) => {
  try {
    const { resourceId } = req.params;
    const result = await apiGateway.getResource(resourceId);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    handleHttpError(res, error as Error);
  }
});

// MCP server info endpoint
app.get('/mcp/info', async (_req: Request, res: Response) => {
  try {
    const tools = apiGateway.getAvailableTools();
    const resources = apiGateway.getAvailableResources();
    
    res.json({
      success: true,
      data: {
        name: 'Tinder API MCP Server',
        version: '1.0.0',
        tools,
        resources
      }
    });
  } catch (error) {
    handleHttpError(res, error as Error);
  }
});

// Error handling middleware
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  handleHttpError(res, err);
});

/**
 * Start server based on mode
 */
async function startServer(): Promise<void> {
  try {
    if (MODE === 'stdio') {
      // MCP Server mode with stdio transport
      logger.info('Starting in MCP server mode (stdio transport)...');
      auditLogger.logSystem(
        AuditEventType.SERVICE_STARTED,
        AuditSeverity.INFO,
        { mode: 'mcp-stdio' }
      );
      await mcpServer.start();
    } else {
      // HTTP Server mode
      const PORT = config.PORT || 3000;
      app.listen(PORT, () => {
        logger.info(`Tinder API MCP Server running on port ${PORT}`);
        logger.info(`Environment: ${config.NODE_ENV}`);
        logger.info(`Mode: HTTP Server`);
        
        auditLogger.logSystem(
          AuditEventType.SERVICE_STARTED,
          AuditSeverity.INFO,
          { mode: 'http', port: PORT, environment: config.NODE_ENV }
        );
      });
    }
  } catch (error) {
    logger.error(`Failed to start server: ${(error as Error).message}`);
    auditLogger.logSystem(
      AuditEventType.SYSTEM_ERROR,
      AuditSeverity.CRITICAL,
      { error: (error as Error).message, mode: MODE }
    );
    process.exit(1);
  }
}

// Handle graceful shutdown
process.on('SIGINT', async () => {
  logger.info('Received SIGINT, shutting down gracefully...');
  auditLogger.logSystem(
    AuditEventType.SERVICE_STOPPED,
    AuditSeverity.INFO,
    { reason: 'SIGINT' }
  );
  
  if (MODE === 'stdio') {
    await mcpServer.stop();
  }
  
  await auditLogger.shutdown();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  logger.info('Received SIGTERM, shutting down gracefully...');
  auditLogger.logSystem(
    AuditEventType.SERVICE_STOPPED,
    AuditSeverity.INFO,
    { reason: 'SIGTERM' }
  );
  
  if (MODE === 'stdio') {
    await mcpServer.stop();
  }
  
  await auditLogger.shutdown();
  process.exit(0);
});

// Start the server
startServer();

// Export app for testing
export default app;