/**
 * MCP Server Implementation
 * Handles Model Context Protocol server setup and communication
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import config from '../config';
import logger from '../utils/logger';
import apiGateway from '../services/api-gateway';

/**
 * MCP Server class
 * Manages MCP protocol communication
 */
class McpServer {
  private server: Server;
  private isRunning: boolean = false;

  constructor() {
    this.server = new Server(
      {
        name: config.MCP.SERVER_NAME,
        version: config.MCP.SERVER_VERSION,
      },
      {
        capabilities: {
          tools: {},
          resources: {},
        },
      }
    );

    this.setupHandlers();
  }

  /**
   * Setup MCP protocol handlers
   */
  private setupHandlers(): void {
    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      const tools = apiGateway.getAvailableTools();
      
      return {
        tools: tools.map(tool => ({
          name: tool.name,
          description: tool.description,
          inputSchema: {
            type: 'object' as const,
            properties: {},
          },
        })),
      };
    });

    // Execute tool
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: params } = request.params;

      try {
        const result = await apiGateway.executeTool(name, params || {});

        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      } catch (error) {
        logger.error(`Tool execution failed: ${(error as Error).message}`);

        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({
                error: (error as Error).message,
                success: false,
              }, null, 2),
            },
          ],
          isError: true,
        };
      }
    });

    // List available resources
    this.server.setRequestHandler(ListResourcesRequestSchema, async () => {
      const resources = apiGateway.getAvailableResources();

      return {
        resources: resources.map(resource => ({
          uri: `tinder://${resource.id}`,
          name: resource.id,
          mimeType: 'application/json',
          description: `Tinder API resource: ${resource.id}`,
        })),
      };
    });

    // Read resource
    this.server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
      const { uri } = request.params;
      
      // Extract resource ID from URI
      const resourceId = uri.replace('tinder://', '');

      try {
        const resource = await apiGateway.getResource(resourceId);

        return {
          contents: [
            {
              uri,
              mimeType: 'application/json',
              text: JSON.stringify(resource, null, 2),
            },
          ],
        };
      } catch (error) {
        logger.error(`Resource read failed: ${(error as Error).message}`);

        throw error;
      }
    });

    logger.info('MCP protocol handlers configured');
  }

  /**
   * Start MCP server with stdio transport
   */
  public async start(): Promise<void> {
    if (this.isRunning) {
      logger.warn('MCP server is already running');
      return;
    }

    try {
      const transport = new StdioServerTransport();
      await this.server.connect(transport);

      this.isRunning = true;
      logger.info('MCP server started successfully with stdio transport');

      // Handle process termination
      process.on('SIGINT', async () => {
        await this.stop();
        process.exit(0);
      });

      process.on('SIGTERM', async () => {
        await this.stop();
        process.exit(0);
      });
    } catch (error) {
      logger.error(`Failed to start MCP server: ${(error as Error).message}`);
      throw error;
    }
  }

  /**
   * Stop MCP server
   */
  public async stop(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    try {
      await this.server.close();
      this.isRunning = false;
      logger.info('MCP server stopped');
    } catch (error) {
      logger.error(`Error stopping MCP server: ${(error as Error).message}`);
    }
  }

  /**
   * Check if server is running
   */
  public getRunningStatus(): boolean {
    return this.isRunning;
  }

  /**
   * Get server info
   */
  public getServerInfo(): { name: string; version: string; isRunning: boolean } {
    return {
      name: config.MCP.SERVER_NAME,
      version: config.MCP.SERVER_VERSION,
      isRunning: this.isRunning,
    };
  }
}

// Export singleton instance
export default new McpServer();

