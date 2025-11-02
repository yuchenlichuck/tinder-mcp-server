## Tinder API MCP Server - Architecture Documentation

## System Overview

The Tinder API MCP Server is a sophisticated middleware layer that provides a secure, scalable, and feature-rich interface to the Tinder API. It implements the Model Context Protocol (MCP) while offering traditional REST API endpoints.

## Core Principles

1. **Security First**: All operations are secured with encryption, authentication, and authorization
2. **Type Safety**: Full TypeScript implementation with runtime validation via Zod
3. **Separation of Concerns**: Clear separation between layers (routes, services, utilities)
4. **Fail-Safe Design**: Graceful degradation when optional services are unavailable
5. **Audit Trail**: Comprehensive logging of all security-relevant events

## Architecture Layers

### 1. Presentation Layer

**HTTP/MCP Interface**
- Express.js for HTTP endpoints
- MCP SDK for stdio transport
- Input validation via Zod schemas
- Request/Response transformation

**Components**:
- `src/index.ts`: Application entry point, mode selection
- `src/routes/`: HTTP route handlers
- `src/mcp/server.ts`: MCP protocol handler
- `src/middleware/`: Request processing middleware

### 2. Service Layer

**Business Logic**
- Authentication workflows
- External service integration
- Data transformation
- Business rule enforcement

**Components**:
- `src/services/enhanced-auth.ts`: Orchestrates authentication flows
- `src/services/authentication.ts`: Tinder API authentication
- `src/services/twilio-sms.ts`: SMS verification via Twilio
- `src/services/facebook-oauth.ts`: Facebook OAuth integration
- `src/services/metorial.ts`: Analytics integration
- `src/services/api-gateway.ts`: MCP tool/resource management
- `src/services/request-handler.ts`: API request processing
- `src/services/rate-limiter.ts`: Rate limit enforcement
- `src/services/cache-manager.ts`: Response caching

### 3. Utility Layer

**Cross-Cutting Concerns**
- Encryption/Decryption
- Logging
- Error handling
- Token management

**Components**:
- `src/utils/encryption.ts`: Cryptographic operations
- `src/utils/logger.ts`: Winston logging
- `src/utils/audit-logger.ts`: Security audit trail
- `src/utils/error-handler.ts`: Standardized error handling
- `src/utils/token-store.ts`: Token storage and retrieval
- `src/utils/sanitizer.ts`: Input sanitization

### 4. Data Layer

**Configuration and Types**
- Environment configuration
- Type definitions
- Validation schemas

**Components**:
- `src/config/`: Configuration management
- `src/types/`: TypeScript type definitions
- `src/schemas/`: Zod validation schemas

## Component Interactions

```
┌─────────────────────────────────────────────────────────┐
│                    Client Application                    │
└─────────────────┬───────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────┐
│              HTTP/MCP Interface Layer                    │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │  Express.js  │  │  MCP Server  │  │  Middleware  │  │
│  │   Routes     │  │   Protocol   │  │   Security   │  │
│  └──────────────┘  └──────────────┘  └──────────────┘  │
└─────────────────┬───────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────┐
│                   Service Layer                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │ Enhanced     │  │   Twilio     │  │  Facebook    │  │
│  │   Auth       │  │     SMS      │  │    OAuth     │  │
│  └──────────────┘  └──────────────┘  └──────────────┘  │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │   Tinder     │  │  Metorial    │  │     Rate     │  │
│  │    Auth      │  │  Analytics   │  │   Limiter    │  │
│  └──────────────┘  └──────────────┘  └──────────────┘  │
└─────────────────┬───────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────┐
│                    Utility Layer                         │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │  Encryption  │  │    Logger    │  │    Audit     │  │
│  │              │  │              │  │    Logger    │  │
│  └──────────────┘  └──────────────┘  └──────────────┘  │
└─────────────────┬───────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────┐
│               External Services                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │  Tinder API  │  │   Twilio     │  │  Facebook    │  │
│  └──────────────┘  └──────────────┘  └──────────────┘  │
│  ┌──────────────┐                                       │
│  │  Metorial    │                                       │
│  └──────────────┘                                       │
└─────────────────────────────────────────────────────────┘
```

## Authentication Flow

### SMS Authentication

```
1. Client → POST /mcp/auth/sms/send { phoneNumber }
2. Server → Twilio: Send verification code
3. Twilio → User: SMS with code
4. User → Client: Enter code
5. Client → POST /mcp/auth/sms/validate { phoneNumber, otpCode }
6. Server → Twilio: Verify code
7. Server → Tinder API: Authenticate
8. Server → Client: { accessToken, userId, sessionId }
```

### Facebook OAuth

```
1. Client → GET /mcp/auth/facebook/url
2. Server → Client: OAuth URL
3. Client → Facebook: Redirect to OAuth
4. User → Facebook: Authorize
5. Facebook → Client: Redirect with code
6. Client → POST /mcp/auth/facebook { code, isAuthCode: true }
7. Server → Facebook: Exchange code for token
8. Server → Facebook: Validate token
9. Server → Facebook: Get user profile
10. Server → Tinder API: Authenticate
11. Server → Client: { accessToken, userId, sessionId }
```

## Security Architecture

### Encryption Strategy

**Data at Rest**:
- API tokens encrypted with AES-256-GCM
- Encryption keys derived from environment secrets
- IV and auth tags stored with encrypted data

**Data in Transit**:
- HTTPS enforced in production
- HSTS headers with preload
- Certificate pinning (configurable)

**Password Security**:
- bcrypt with 12 rounds
- Salt generated per password
- Timing-safe comparisons

### Authentication Strategy

**Token Types**:
1. **Tinder API Token**: Short-lived, stored encrypted
2. **JWT Access Token**: For client authentication
3. **Refresh Token**: For token renewal
4. **Session ID**: For audit trail

**Token Lifecycle**:
```
Generate → Store (encrypted) → Use → Refresh → Revoke
```

### Authorization Model

**Request Signature Validation**:
```
HMAC-SHA256(
  method + path + timestamp + body,
  secret
)
```

**Rate Limiting**:
- Per-user rate limits
- Per-IP rate limits
- Per-endpoint rate limits
- Sliding window algorithm

### Attack Protection

**Brute Force Protection**:
- Track login attempts per identifier
- Exponential backoff
- Account lockout after N failures
- Lockout duration configurable

**XSS Protection**:
- Input sanitization
- Output encoding
- CSP headers
- Script source restrictions

**SQL Injection Protection**:
- Parameterized queries (when applicable)
- Input validation via Zod
- Pattern detection and blocking

**CSRF Protection**:
- SameSite cookie attribute
- Origin validation
- Token-based validation for state-changing operations

## Caching Strategy

### Cache Layers

1. **In-Memory Cache** (NodeCache):
   - User profiles
   - Recommendations
   - Match lists
   - TTL: 5 minutes (configurable)

2. **Token Cache**:
   - API tokens with expiry
   - Automatic refresh
   - Encrypted storage

### Cache Invalidation

- Time-based expiration (TTL)
- Manual invalidation via API
- Event-based invalidation
- LRU eviction

## Rate Limiting Strategy

### Limits

**Global Limits**:
- 100 requests per minute (default)
- Configurable via environment

**Per-User Limits**:
- Likes: 100/12 hours
- Super Likes: 5/24 hours
- Boosts: Usage tracked
- Messages: 50/hour

**Implementation**:
- Sliding window counters
- In-memory storage (can be Redis)
- Graceful degradation

## Error Handling

### Error Hierarchy

```
Error
  └── ApiError
       ├── AuthenticationError (1001)
       ├── RateLimitError (1002)
       ├── ValidationError (1003)
       ├── ServiceUnavailableError (1010)
       ├── ExternalServiceError (1011)
       └── EncryptionError (1012)
```

### Error Response Format

```json
{
  "success": false,
  "error": {
    "code": 1001,
    "message": "Human-readable message",
    "timestamp": 1234567890,
    "details": {}  // Optional additional context
  }
}
```

### Error Handling Flow

```
1. Error occurs
2. Caught by try-catch or middleware
3. Logged with context
4. Sanitized for client response
5. Sent with appropriate HTTP status
6. Audit log entry created (if security-relevant)
```

## Logging and Monitoring

### Log Levels

- **error**: Errors requiring immediate attention
- **warn**: Potential issues
- **info**: Important events
- **debug**: Detailed diagnostic information

### Audit Events

**Authentication**:
- Login success/failure
- Token refresh
- Logout

**Authorization**:
- Access granted/denied
- Permission changes

**Data Access**:
- Read/write operations
- Deletion events

**Security**:
- Suspicious activity
- Rate limit violations
- Invalid tokens
- Brute force attempts

### Audit Log Storage

1. **Winston Logger**: Immediate logging
2. **Metorial Analytics**: Batch processing
3. **Persistent Storage**: (Can be database/file)

## Scalability Considerations

### Horizontal Scaling

**Stateless Design**:
- No server-side session storage
- JWT-based authentication
- Distributed cache support (Redis)

**Load Balancing**:
- Round-robin distribution
- Health check endpoints
- Graceful shutdown support

### Performance Optimizations

**Caching**:
- Response caching with TTL
- Conditional requests (ETag)
- Cache warming strategies

**Connection Pooling**:
- HTTP client connection pooling
- Database connection pooling (if applicable)
- Configurable pool sizes

**Async Operations**:
- Non-blocking I/O
- Promise-based async/await
- Event-driven architecture

## Deployment Architecture

### Development

```
Developer Machine
  ├── TypeScript compilation
  ├── ts-node-dev hot reload
  └── Local testing
```

### Production

```
Load Balancer
  ├── Instance 1 (PM2)
  ├── Instance 2 (PM2)
  └── Instance N (PM2)
      │
      ├── Node.js Process
      ├── Winston Logger → Log Aggregation
      ├── Metrics → Monitoring Service
      └── Cache → Redis (optional)
```

## MCP Protocol Implementation

### Tools

Tools are functions that can be called by MCP clients:

```typescript
{
  name: "tool_name",
  description: "What the tool does",
  inputSchema: { type: "object", properties: {} },
  execute: async (params) => { /* implementation */ }
}
```

### Resources

Resources are data accessible via URIs:

```typescript
{
  uri: "tinder://resource-id",
  name: "Resource Name",
  mimeType: "application/json",
  description: "Resource description"
}
```

### Transport

**stdio Transport**:
- Standard input/output communication
- JSON-RPC protocol
- Suitable for integration with MCP clients

**HTTP Transport** (custom):
- REST API endpoints
- JSON payloads
- Compatible with web clients

## Configuration Management

### Environment Variables

**Required**:
- `TOKEN_SECRET`: JWT signing secret
- `ENCRYPTION_KEY`: Data encryption key
- `JWT_SECRET`: JWT verification secret

**Optional**:
- `NODE_ENV`: Runtime environment
- `PORT`: Server port
- `LOG_LEVEL`: Logging verbosity
- Service credentials (Twilio, Facebook, Metorial)

### Configuration Hierarchy

```
1. Environment Variables (.env)
2. Default Values (config/index.ts)
3. Runtime Overrides (not recommended)
```

## Testing Strategy

### Unit Tests

- Individual function testing
- Mocked dependencies
- Zod schema validation
- Error handling paths

### Integration Tests

- API endpoint testing
- Service interaction testing
- Database operations
- External service mocking

### Security Tests

- Authentication flows
- Authorization checks
- Input validation
- Rate limiting
- XSS/SQL injection prevention

## Best Practices

### Code Quality

1. **Type Safety**: Use TypeScript strict mode
2. **Validation**: Validate all inputs with Zod
3. **Error Handling**: Always use try-catch
4. **Logging**: Log all important events
5. **Documentation**: JSDoc for public APIs

### Security

1. **Secrets**: Never commit secrets
2. **Encryption**: Encrypt sensitive data
3. **Validation**: Validate and sanitize inputs
4. **HTTPS**: Always use HTTPS in production
5. **Auditing**: Log security events

### Performance

1. **Caching**: Cache frequently accessed data
2. **Async**: Use async/await for I/O
3. **Connection Pooling**: Reuse connections
4. **Rate Limiting**: Prevent abuse
5. **Monitoring**: Track performance metrics

## Future Enhancements

### Planned Features

- [ ] Redis integration for distributed caching
- [ ] WebSocket support for real-time events
- [ ] GraphQL API endpoint
- [ ] Multi-factor authentication
- [ ] Role-based access control (RBAC)
- [ ] API versioning
- [ ] OpenAPI/Swagger documentation
- [ ] Circuit breaker pattern
- [ ] Request replay prevention
- [ ] Geolocation-based routing

### Scalability Improvements

- [ ] Microservices architecture
- [ ] Message queue integration
- [ ] Database sharding
- [ ] CDN integration
- [ ] Edge computing support

## Conclusion

The Tinder API MCP Server provides a robust, secure, and scalable foundation for integrating with the Tinder API. Its layered architecture, comprehensive security features, and extensible design make it suitable for both development and production environments.

