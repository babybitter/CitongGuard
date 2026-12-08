import { defineConfig, loadEnv, type ConfigEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import path from 'path'
import { fileURLToPath } from 'url'
import vueDevTools from 'vite-plugin-vue-devtools'
import viteCompression from 'vite-plugin-compression'
import Components from 'unplugin-vue-components/vite'
import AutoImport from 'unplugin-auto-import/vite'
import ElementPlus from 'unplugin-element-plus/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'
import tailwindcss from '@tailwindcss/vite'

function validateApiTarget(rawTarget: string) {
  const address = new URL(rawTarget)
  if (!['http:', 'https:'].includes(address.protocol) || address.username || address.password) {
    throw new Error('CITONG_API_TARGET must be an HTTP(S) origin without embedded credentials')
  }
  return rawTarget
}

export default ({ command, mode }: ConfigEnv) => {
  const root = process.cwd()
  const viteEnv = loadEnv(mode, root)
  const citongEnv = loadEnv(mode, root, 'CITONG_')
  const { VITE_VERSION, VITE_PORT, VITE_BASE_URL, VITE_API_PROXY_URL } = viteEnv
  const apiTarget = validateApiTarget(
    citongEnv.CITONG_API_TARGET || VITE_API_PROXY_URL || 'http://127.0.0.1:8000'
  )

  const localLoginPresets =
    command === 'serve' && mode === 'development' &&
    ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(apiTarget).hostname)
      ? citongEnv.CITONG_LOCAL_LOGIN_PRESETS
      : undefined

  return defineConfig({
    define: {
      __APP_VERSION__: JSON.stringify(VITE_VERSION),
      __LOCAL_LOGIN_PRESETS__: JSON.stringify(JSON.parse(localLoginPresets || '{}'))
    },
    base: VITE_BASE_URL,
    server: {
      port: Number(VITE_PORT || 5173),
      strictPort: true,
      host: '127.0.0.1',
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true
        }
      }
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        '@views': resolvePath('src/views'),
        '@imgs': resolvePath('src/assets/images'),
        '@icons': resolvePath('src/assets/icons'),
        '@utils': resolvePath('src/utils'),
        '@stores': resolvePath('src/store'),
        '@styles': resolvePath('src/assets/styles')
      }
    },
    build: {
      target: 'es2020',
      outDir: 'dist',
      chunkSizeWarningLimit: 2000,
      minify: 'terser',
      terserOptions: {
        compress: {
          drop_console: mode === 'production',
          drop_debugger: mode === 'production'
        }
      },
      dynamicImportVarsOptions: {
        warnOnError: true,
        exclude: [],
        include: ['src/views/**/*.vue']
      }
    },
    plugins: [
      vue(),
      tailwindcss(),
      {
        name: 'citong-development-lab-boundary',
        configurePreviewServer(server) {
          for (const labPath of ['/component-lab.html', '/src/dev']) {
            server.middlewares.use(labPath, (_request, response) => {
              response.statusCode = 404
              response.end('Not found')
            })
          }
        }
      },
      AutoImport({
        imports: ['vue', 'vue-router', 'pinia', '@vueuse/core'],
        dts: 'src/types/import/auto-imports.d.ts',
        resolvers: [ElementPlusResolver()],
        eslintrc: {
          enabled: true,
          filepath: './.auto-import.json',
          globalsPropValue: true
        }
      }),
      Components({
        dts: 'src/types/import/components.d.ts',
        resolvers: [ElementPlusResolver()]
      }),
      ElementPlus({
        useSource: true
      }),
      viteCompression({
        verbose: false,
        disable: false,
        algorithm: 'gzip',
        ext: '.gz',
        threshold: 10240,
        deleteOriginFile: false
      }),
      vueDevTools()
    ],
    optimizeDeps: {
      include: [
        'echarts/core',
        'echarts/charts',
        'echarts/components',
        'echarts/renderers',
        'xlsx',
        'xgplayer',
        'crypto-js',
        'file-saver',
        'vue-img-cutter',
        'element-plus/es',
        'element-plus/es/components/*/style/css',
        'element-plus/es/components/*/style/index'
      ]
    },
    css: {
      preprocessorOptions: {
        scss: {
          additionalData: `
            @use "@styles/core/el-light.scss" as *;
            @use "@styles/core/mixin.scss" as *;
          `
        }
      },
      postcss: {
        plugins: [
          {
            postcssPlugin: 'internal:charset-removal',
            AtRule: {
              charset: (atRule) => {
                if (atRule.name === 'charset') {
                  atRule.remove()
                }
              }
            }
          }
        ]
      }
    }
  })
}

function resolvePath(paths: string) {
  return path.resolve(__dirname, paths)
}
