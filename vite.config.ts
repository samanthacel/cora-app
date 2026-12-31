import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

// Production only: a Content-Security-Policy that lets the page talk to your
// Supabase project and nothing else. Even if a bad script got in, the browser
// would refuse to send your data anywhere.
function csp(supabaseUrl: string | undefined, key: string | undefined): Plugin {
  return {
    name: 'cora-csp',
    apply: 'build',
    transformIndexHtml() {
      if (!supabaseUrl?.startsWith('https://') && !process.env.CORA_ALLOW_LOCAL_BUILD) {
        throw new Error('VITE_SUPABASE_URL must be set to your https://….supabase.co address before building.')
      }
      if (!key) throw new Error('VITE_SUPABASE_KEY must be set to your sb_publishable_… key before building.')
      if (/^sb_secret_/.test(key)) throw new Error('VITE_SUPABASE_KEY is a SECRET key. Use the sb_publishable_… key.')
      const api = supabaseUrl?.startsWith('http') ? new URL(supabaseUrl).origin : ''
      const policy = [
        "default-src 'none'",
        "script-src 'self'",
        "style-src 'self'",
        "font-src 'self'",
        "img-src 'self' data:",
        "manifest-src 'self'",
        `connect-src 'self' ${api}`.trim(),
        "base-uri 'none'",
        "form-action 'none'",
      ].join('; ')
      return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }]
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env }
  const proxy = {
    '/supabase': {
      target: 'http://127.0.0.1:54321',
      changeOrigin: true,
      rewrite: (path: string) => path.replace(/^\/supabase/, ''),
    },
  }
  return {
    plugins: [react(), csp(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_KEY)],
    server: { port: 5173, strictPort: true, proxy },
    preview: { port: 4173, proxy },
    // 0: never embed files as data: links, which the security policy blocks.
    build: { sourcemap: false, assetsInlineLimit: 0 },
  }
})
