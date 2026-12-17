import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function attachNewsMiddleware(middlewares) {
  middlewares.use('/api/news', async (req, res, next) => {
    try {
      const { default: handler } = await import('./api/news.js');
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
      };
      await handler(req, wrappedRes);
    } catch (error) {
      next(error);
    }
  });
}

function localApiNewsPlugin() {
  return {
    name: 'local-api-news',
    configureServer(server) {
      attachNewsMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachNewsMiddleware(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [react(), localApiNewsPlugin()],
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
});
