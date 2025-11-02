# Quick Reference Guide

## Common Commands

### Setup

```bash
# Full setup (install, generate secrets, build)
npm run setup

# Install dependencies only
npm install

# Generate secure secrets
npm run generate-secrets

# Build TypeScript
npm run build
```

### Running the Server

```bash
# Development - HTTP Server
npm run dev

# Development - MCP Server (stdio)
npm run dev:mcp

# Production - HTTP Server
npm start

# Production - MCP Server (stdio)
npm run start:mcp
```

### Code Quality

```bash
# Run tests
npm test

# Lint code
npm run lint

# Format code
npm run format
```

## Environment Variables Quick Reference

### Essential (Required)

```bash
TOKEN_SECRET=<generate-with-npm-run-generate-secrets>
ENCRYPTION_KEY=<generate-with-npm-run-generate-secrets>
JWT_SECRET=<generate-with-npm-run-generate-secrets>
```

### Service Credentials (Provided)

```bash
# Twilio
TWILIO_ACCOUNT_SID=YOUR_TWILIO_ACCOUNT_SID
TWILIO_AUTH_TOKEN=YOUR_TWILIO_AUTH_TOKEN
TWILIO_PHONE_NUMBER=YOUR_TWILIO_PHONE_NUMBER

# Facebook
FACEBOOK_APP_ID=3704944893146982
FACEBOOK_APP_SECRET=30e564dd3c9afa848b24f26d9a69d92b

# Metorial
METORIAL_API_KEY=metorial_sk_yCTL2ZnlzC5mtVQrN1ENFGB7MngChr9qbgWJHs0GqValV3xqda4VqqWS7pJc4bnX7G6OgTddJPq0hGQhkrWQVzwyi66DZo7ZT3v1
```

### Optional Configuration

```bash
NODE_ENV=development          # or 'production'
PORT=3000                     # Server port
MCP_TRANSPORT=stdio           # or 'http'
LOG_LEVEL=info                # error|warn|info|debug
```

## API Examples

### SMS Authentication Flow

```bash
# Step 1: Send verification code
curl -X POST http://localhost:3000/mcp/auth/sms/send \
  -H "Content-Type: application/json" \
  -d '{
    "phoneNumber": "+12345678900"
  }'

# Step 2: Validate code
curl -X POST http://localhost:3000/mcp/auth/sms/validate \
  -H "Content-Type: application/json" \
  -d '{
    "phoneNumber": "+12345678900",
    "otpCode": "123456"
  }'
```

### Facebook Authentication

```bash
# Get OAuth URL
curl http://localhost:3000/mcp/auth/facebook/url

# Authenticate with access token
curl -X POST http://localhost:3000/mcp/auth/facebook \
  -H "Content-Type: application/json" \
  -d '{
    "accessToken": "facebook_access_token",
    "isAuthCode": false
  }'
```

### Token Management

```bash
# Refresh token
curl -X POST http://localhost:3000/mcp/auth/refresh \
  -H "Content-Type: application/json" \
  -H "x-user-id: user_123" \
  -d '{
    "refreshToken": "refresh_token_here"
  }'

# Logout
curl -X POST http://localhost:3000/mcp/auth/logout \
  -H "Content-Type: application/json" \
  -H "x-user-id: user_123" \
  -d '{
    "provider": "facebook"
  }'
```

### MCP Tools

```bash
# Execute MCP tool
curl -X POST http://localhost:3000/mcp/tools \
  -H "Content-Type: application/json" \
  -d '{
    "tool": "get_user_profile",
    "params": {
      "userId": "user_123",
      "targetUserId": "target_456"
    }
  }'
```

### Server Information

```bash
# Get server info
curl http://localhost:3000/mcp/info

# Get API docs
curl http://localhost:3000/mcp/resources/api-docs

# Get server status
curl http://localhost:3000/mcp/resources/server-status
```

## Response Formats

### Success Response

```json
{
  "success": true,
  "data": {
    "userId": "user_123",
    "accessToken": "jwt_token_here",
    "sessionId": "session_uuid",
    "provider": "sms"
  }
}
```

### Error Response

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

## Error Codes

| Code | Description |
|------|-------------|
| 1001 | Authentication failed |
| 1002 | Rate limit exceeded |
| 1003 | Validation error |
| 1010 | Service unavailable |
| 1011 | External service error |
| 1012 | Encryption error |
| 1013 | Decryption error |
| 9999 | Unknown error |

## MCP Tools Reference

### Authentication Tools

- **authenticate_sms**: Authenticate with SMS verification
  ```json
  { "phoneNumber": "+12345678900", "otpCode": "123456" }
  ```

- **authenticate_facebook**: Authenticate with Facebook
  ```json
  { "facebookToken": "fb_token_here" }
  ```

- **verify_captcha**: Verify CAPTCHA response
  ```json
  { "captchaInput": "captcha_response", "vendor": "recaptcha" }
  ```

### User Interaction Tools

- **like_user**: Like a user profile
  ```json
  { "userId": "user_123", "targetUserId": "target_456" }
  ```

- **super_like_user**: Super like a user
  ```json
  { "userId": "user_123", "targetUserId": "target_456" }
  ```

- **pass_user**: Pass on a user
  ```json
  { "userId": "user_123", "targetUserId": "target_456" }
  ```

- **boost_profile**: Boost profile visibility
  ```json
  { "userId": "user_123" }
  ```

### Data Tools

- **get_user_profile**: Get user profile information
  ```json
  { "userId": "user_123", "targetUserId": "target_456" }
  ```

- **get_recommendations**: Get potential matches
  ```json
  { "userId": "user_123" }
  ```

### System Tools

- **clear_cache**: Clear server cache
  ```json
  {}
  ```

- **get_rate_limits**: Get rate limit information
  ```json
  { "userId": "user_123" }
  ```

## Common Tasks

### Generate New Secrets

```bash
npm run generate-secrets
```

### Check Server Logs

Logs are written to console with structured format:

```
[2024-01-01 12:00:00] info: Server started
[2024-01-01 12:00:01] warn: Rate limit approaching
[2024-01-01 12:00:02] error: Authentication failed
```

### Monitor Audit Events

Audit events are logged separately with security context:

```
[AUDIT] login_success - info
[AUDIT] suspicious_activity - warning
[AUDIT] brute_force_attempt - critical
```

### Clear Cache

```bash
curl -X POST http://localhost:3000/mcp/tools \
  -H "Content-Type: application/json" \
  -d '{"tool": "clear_cache", "params": {}}'
```

### Check Rate Limits

```bash
curl -X POST http://localhost:3000/mcp/tools \
  -H "Content-Type: application/json" \
  -d '{
    "tool": "get_rate_limits",
    "params": {"userId": "user_123"}
  }'
```

## Security Best Practices

### Development

1. Use generated secrets (never hardcode)
2. Keep .env file out of version control
3. Use HTTPS even in development (optional but recommended)
4. Monitor audit logs for suspicious activity
5. Test rate limiting with various scenarios

### Production

1. Use environment-specific secrets
2. Enable HTTPS enforcement
3. Configure proper CORS origins
4. Set up log aggregation
5. Monitor error rates and performance
6. Implement backup strategy
7. Regular security audits
8. Rotate secrets quarterly

## Troubleshooting

### Server Won't Start

1. Check environment variables are set
2. Verify port is not in use
3. Check logs for errors
4. Ensure dependencies are installed

### Authentication Failing

1. Verify service credentials (Twilio, Facebook)
2. Check phone number format (E.164 for SMS)
3. Verify Facebook redirect URI
4. Check audit logs for details

### Rate Limit Issues

1. Check current limits: `get_rate_limits` tool
2. Adjust limits in .env file
3. Clear rate limit counters (restart server)
4. Implement distributed cache (Redis) for production

### MCP Connection Issues

1. Verify MODE environment variable
2. Check stdio transport configuration
3. Ensure MCP client is compatible
4. Check logs for connection errors

## File Locations

| What | Where |
|------|-------|
| Environment Config | `.env` (create from `env.example`) |
| TypeScript Source | `src/` |
| Compiled Output | `dist/` |
| Tests | `src/__tests__/` |
| Logs | Console output (configure for file logging) |
| Documentation | `*.md` files in root |

## Additional Resources

- **SETUP.md**: Comprehensive setup guide
- **ARCHITECTURE.md**: System architecture details
- **IMPLEMENTATION_SUMMARY.md**: Implementation overview
- **README.md**: Project overview

## Support

For issues:
1. Check logs for error details
2. Review documentation
3. Check environment configuration
4. Verify service credentials
5. Test with simple requests first

## Version Information

- **Node.js**: 18+
- **TypeScript**: 5.3.3
- **Express**: 4.18.2
- **MCP SDK**: 0.5.0

---

**Last Updated**: November 2025
**Version**: 1.0.0

