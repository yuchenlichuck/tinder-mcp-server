# Tinder API MCP Server - Setup Guide

## Overview

A robust and secure Model Context Protocol (MCP) server for the Tinder API, implemented in TypeScript with comprehensive authentication, rate limiting, caching, and security features.

## Features

- ✅ **Multiple Authentication Methods**: SMS (via Twilio), Facebook OAuth, and Tinder API
- ✅ **Security First**: Encryption, JWT tokens, HMAC signatures, brute-force protection
- ✅ **Rate Limiting**: Prevents API abuse and respects service limits
- ✅ **Caching**: Efficient response caching for improved performance
- ✅ **Comprehensive Logging**: Winston logger with audit trail
- ✅ **MCP Protocol Support**: Full Model Context Protocol implementation
- ✅ **Analytics Integration**: Metorial API integration for insights
- ✅ **Type Safety**: Fully typed with TypeScript and Zod validation

## Prerequisites

- Node.js 18+ 
- npm or yarn
- Twilio account (for SMS authentication)
- Facebook Developer account (for OAuth)
- Metorial API key (optional, for analytics)

## Installation

### 1. Clone and Install Dependencies

```bash
cd tinder-mcp-server
npm install
```

### 2. Environment Configuration

Copy the example environment file and configure it:

```bash
cp env.example .env
```

Edit `.env` with your credentials:

```bash
# Server Configuration
NODE_ENV=development
PORT=3000

# Security Configuration (REQUIRED)
TOKEN_SECRET=generate-a-secure-random-string-here
ENCRYPTION_KEY=generate-a-32-character-key-here
JWT_SECRET=generate-another-secure-secret-here

# Twilio Configuration
TWILIO_ACCOUNT_SID=your_twilio_account_sid
TWILIO_AUTH_TOKEN=your_twilio_auth_token
TWILIO_PHONE_NUMBER=+1234567890

# Facebook Configuration
FACEBOOK_APP_ID=your_facebook_app_id
FACEBOOK_APP_SECRET=your_facebook_app_secret
FACEBOOK_REDIRECT_URI=http://localhost:3000/mcp/auth/facebook/callback

# Metorial Configuration (Optional)
METORIAL_API_KEY=your_metorial_api_key

# MCP Configuration
MCP_TRANSPORT=stdio  # or 'http' for HTTP server mode
```

### 3. Generate Secure Secrets

Generate secure random secrets for production:

```bash
# Generate TOKEN_SECRET
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"

# Generate ENCRYPTION_KEY (32 characters)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Generate JWT_SECRET
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

## Development

### Build the Project

```bash
npm run build
```

### Run in Development Mode

```bash
# HTTP Server mode
npm run dev

# MCP Server mode (stdio transport)
MODE=stdio npm run dev
```

### Run in Production

```bash
# HTTP Server mode
npm start

# MCP Server mode
MODE=stdio npm start
```

### Run Tests

```bash
npm test
```

### Code Quality

```bash
# Lint code
npm run lint

# Format code
npm run format
```

## Running Modes

### HTTP Server Mode (Default)

Runs as a traditional REST API server on the configured port:

```bash
npm start
```

Server will be available at `http://localhost:3000`

### MCP Server Mode (stdio)

Runs as an MCP server using stdio transport for integration with MCP clients:

```bash
MODE=stdio npm start
```

## API Endpoints

### Authentication

#### SMS Authentication

**Step 1: Send Verification Code**
```http
POST /mcp/auth/sms/send
Content-Type: application/json

{
  "phoneNumber": "+12345678900"
}
```

**Step 2: Validate Code**
```http
POST /mcp/auth/sms/validate
Content-Type: application/json

{
  "phoneNumber": "+12345678900",
  "otpCode": "123456"
}
```

#### Facebook OAuth

**Get OAuth URL**
```http
GET /mcp/auth/facebook/url?state=random-state-string
```

**Authenticate with Token**
```http
POST /mcp/auth/facebook
Content-Type: application/json

{
  "accessToken": "facebook_access_token",
  "isAuthCode": false
}
```

#### Token Management

**Refresh Token**
```http
POST /mcp/auth/refresh
Content-Type: application/json
x-user-id: user_id_here

{
  "refreshToken": "refresh_token_here"
}
```

**Logout**
```http
POST /mcp/auth/logout
Content-Type: application/json
x-user-id: user_id_here

{
  "provider": "facebook"
}
```

### MCP Tools

Execute MCP tools via HTTP:

```http
POST /mcp/tools
Content-Type: application/json

{
  "tool": "authenticate_sms",
  "params": {
    "phoneNumber": "+12345678900"
  }
}
```

Available tools:
- `authenticate_sms`: Authenticate with SMS
- `authenticate_facebook`: Authenticate with Facebook
- `verify_captcha`: Verify CAPTCHA
- `like_user`: Like a user profile
- `super_like_user`: Super like a user
- `pass_user`: Pass on a user
- `boost_profile`: Boost profile visibility
- `get_user_profile`: Get user profile
- `get_recommendations`: Get match recommendations
- `clear_cache`: Clear server cache
- `get_rate_limits`: Get rate limit status

### MCP Resources

Get MCP resources:

```http
GET /mcp/resources/api-docs
GET /mcp/resources/server-status
```

## Security Features

### 1. Encryption

- AES-256-GCM encryption for sensitive data
- bcrypt password hashing (12 rounds)
- HMAC signatures for request validation

### 2. Authentication

- JWT tokens with configurable expiry
- Refresh token rotation
- Multi-factor authentication support

### 3. Protection Mechanisms

- Rate limiting (configurable per endpoint)
- Brute-force protection with account lockout
- XSS protection and input sanitization
- SQL injection prevention
- CSRF protection

### 4. Secure Headers

- HSTS (HTTP Strict Transport Security)
- Content Security Policy
- X-Frame-Options
- X-Content-Type-Options
- HTTPS enforcement in production

### 5. Audit Logging

Comprehensive audit trail for:
- Authentication events
- Authorization decisions
- Data access
- Security events
- System events

## Service Integrations

### Twilio SMS

Handles SMS verification with:
- Code generation and storage
- Expiration management
- Rate limiting
- Automatic cleanup

### Facebook OAuth

Complete OAuth 2.0 flow:
- Authorization URL generation
- Token exchange
- Token validation
- Profile retrieval
- Long-lived token support

### Metorial Analytics

Optional analytics integration:
- Event tracking
- User analytics
- Metrics aggregation
- Batch event processing

## Monitoring and Logging

### Winston Logger

Structured logging with levels:
- `error`: Error conditions
- `warn`: Warning conditions
- `info`: Informational messages
- `debug`: Debug-level messages

### Audit Logger

Security-focused audit trail:
- Authentication events
- Access control decisions
- Data modifications
- Suspicious activity
- System events

Audit events are:
- Logged to Winston
- Batched and sent to Metorial
- Immediately handled for critical events

## Error Handling

Standardized error responses:

```json
{
  "success": false,
  "error": {
    "code": 1001,
    "message": "Authentication failed",
    "timestamp": 1234567890,
    "details": {}
  }
}
```

Error codes:
- `1001`: Authentication failed
- `1002`: Rate limit exceeded
- `1003`: Validation error
- `1010`: Service unavailable
- `1011`: External service error
- `1012`: Encryption error
- `9999`: Unknown error

## Production Deployment

### Environment Variables

Ensure all required environment variables are set:

```bash
# Required
TOKEN_SECRET=<secure-secret>
ENCRYPTION_KEY=<32-char-key>
JWT_SECRET=<secure-secret>

# Recommended
NODE_ENV=production
PORT=3000
LOG_LEVEL=info
```

### Security Checklist

- [ ] Generate unique secrets for production
- [ ] Enable HTTPS
- [ ] Configure proper CORS origins
- [ ] Set up monitoring and alerting
- [ ] Configure log aggregation
- [ ] Implement backup strategy
- [ ] Set up rate limiting
- [ ] Enable audit logging
- [ ] Configure session timeouts
- [ ] Set up firewall rules

### Scaling Considerations

- Use a process manager (PM2, Forever)
- Implement Redis for distributed caching
- Use a load balancer
- Configure session storage (Redis/MongoDB)
- Set up database replication
- Monitor memory usage
- Implement graceful shutdown

## Troubleshooting

### Common Issues

**Issue**: "TOKEN_SECRET environment variable is required"
**Solution**: Set TOKEN_SECRET in your .env file

**Issue**: SMS not sending
**Solution**: Verify Twilio credentials and phone number format (E.164)

**Issue**: Facebook OAuth failing
**Solution**: Check redirect URI matches Facebook app configuration

**Issue**: Rate limit errors
**Solution**: Adjust RATE_LIMIT_WINDOW_MS and RATE_LIMIT_MAX_REQUESTS

### Debug Mode

Enable debug logging:

```bash
LOG_LEVEL=debug npm run dev
```

### Check Service Status

```http
GET /mcp/info
```

Returns server information and available tools/resources.

## Contributing

1. Follow TypeScript best practices
2. Add type annotations for all functions
3. Write tests for new features
4. Update documentation
5. Follow existing code style

## License

MIT

## Support

For issues and questions, please check:
- Documentation in `/docs`
- Example requests in `/examples`
- Test files in `/src/__tests__`

## Architecture

```
src/
├── config/          # Configuration management
├── middleware/      # Express middleware
│   ├── security.ts  # Security middleware
│   └── validation-middleware.ts
├── mcp/            # MCP protocol implementation
│   ├── server.ts   # MCP server
│   └── index.ts
├── routes/         # HTTP route handlers
│   ├── auth.ts     # Authentication routes
│   ├── user.ts     # User routes
│   └── interaction.ts
├── schemas/        # Zod validation schemas
├── services/       # Business logic
│   ├── authentication.ts
│   ├── enhanced-auth.ts
│   ├── facebook-oauth.ts
│   ├── twilio-sms.ts
│   ├── metorial.ts
│   ├── api-gateway.ts
│   ├── cache-manager.ts
│   ├── rate-limiter.ts
│   └── request-handler.ts
├── types/          # TypeScript type definitions
├── utils/          # Utility functions
│   ├── encryption.ts
│   ├── error-handler.ts
│   ├── audit-logger.ts
│   ├── logger.ts
│   └── token-store.ts
└── index.ts        # Application entry point
```

## Next Steps

1. Configure your environment variables
2. Set up Twilio and Facebook integrations
3. Run the development server
4. Test authentication flows
5. Integrate with your application
6. Deploy to production

For detailed API documentation, see the `/mcp/resources/api-docs` endpoint.

