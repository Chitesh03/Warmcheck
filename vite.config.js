import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function wrapMiddleware(handlerPath) {
  return async (req, res, next) => {
    try {
      const { default: handler } = await import(handlerPath);
      const wrappedRes = {
        setHeader: (name, value) => res.setHeader(name, value),
        status: (code) => {
          res.statusCode = code;
          return wrappedRes;
        },
        json: (payload) => {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify(payload));
        },
        send: (payload) => {
          res.end(payload);
        },
        end: (payload) => res.end(payload),
      };
      await handler(req, wrappedRes);
    } catch (error) {
      next(error);
    }
  };
}

function attachApiMiddlewares(middlewares) {
  middlewares.use('/api/news', wrapMiddleware('./api/news.js'));
  middlewares.use('/api/sms', wrapMiddleware('./api/sms.js'));
  middlewares.use('/api/voice', wrapMiddleware('./api/voice.js'));
  middlewares.use('/api/shelters', wrapMiddleware('./api/shelters.js'));
}

function localApiPlugin() {
  return {
    name: 'local-api-plugins',
    configureServer(server) {
      attachApiMiddlewares(server.middlewares);
    },
    configurePreviewServer(server) {
      attachApiMiddlewares(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [react(), localApiPlugin()],
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
});
