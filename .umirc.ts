/** @format */

import { defineConfig } from "@umijs/max";
// import px2rem from 'postcss-plugin-px2rem'
import routes from "./routes";

// 说明：原先这里 import 了 CompressionWebpackPlugin / lessToJs / fs / path 并定义了 prodGzipList，
// 但注册插件的 chainWebpack 整段被注释掉了 —— 即 gzip 从未真正开启，dist 里也没有 .gz。
// 只部署 Vercel 时边缘会自动 br，无需预压缩；若将来换自建 Nginx/CDN，再把这些 import 加回来
// 并在 chainWebpack 里注册插件。

//判断只有在生产模式才开启
const IS_PROD = ["production", "prod"].includes(process.env.NODE_ENV!);

export default defineConfig({
  model: {},
  initialState: {},
  request: {},
  extraBabelPlugins: [IS_PROD ? "transform-remove-console" : ""],
  locale: {
    // default zh-CN
    default: "zh-CN",
    antd: true,
    // default true, when it is true, will use `navigator.language` overwrite default
    baseNavigator: true,
  },
  exportStatic: false,
  antd: {
    import: false,
    configProvider: {},
    styleProvider: {
      hashPriority: "high", // https://ant.design/docs/react/compatible-style-cn#where-%E9%80%89%E6%8B%A9%E5%99%A8
    },
  },
  // mako: {},
  // dynamicImport: {
  //   loading: '@/components/Loading/index'
  // },
  routes: routes,
  // ripple.js 改为在 src/layouts/PlayerLayout.tsx 内动态注入（仅播放面板用到，76.8KB）
  title: "豆芽音乐",
  autoprefixer: {},
  // targets: {
  //   chrome: 79,
  //   firefox: false,
  //   safari: false,
  //   edge: false,
  //   ios: false,
  //   ie: 11
  // },
  hash: true,
  esbuildMinifyIIFE: true,
  // theme: lessToJs(fs.readFileSync(path.join('./src/theme/default.less'), 'utf8')),
  // sass: {
  //   // implementation: require('node-sass'),
  //   sassOptions: {
  //     includePaths: ['./src/theme/']
  //   }
  // },
  // cssModulesTypescriptLoader: {},
  fastRefresh: true,
  // dva: {
  //   immer: {},
  // },

  codeSplitting: {
    jsStrategy: "granularChunks",
  },
  // chainWebpack(config, { webpack }) {
  //   config.merge({
  //     optimization: {
  //       splitChunks: {
  //         cacheGroups: {
  //           react: {
  //             name: "react",
  //             chunks: "all",
  //             test: /[\\/]node_modules[\\/](react-dom|react|react-router|react-router-dom|react-player|video-react|react-draggable)[\\/]/,
  //             priority: 10,
  //             enforce: true,
  //           },
  //           antd: {
  //             name: "antd",
  //             chunks: "async",
  //             test: /[\\/]node_modules[\\/](@ant-design|antd|antd-mobile)[\\/]/,
  //             priority: -10,
  //             enforce: true,
  //           },
  //           utils: {
  //             name: "utils",
  //             chunks: "async",
  //             test: /[\\/]node_modules[\\/](rc-tabs|@better-scroll|ahooks|better-scroll|nprogress)[\\/]/,
  //             priority: -11,
  //             enforce: true,
  //           },
  //           umiPlugin: {
  //             name: "umiPlugin",
  //             chunks: "async",
  //             test: /[\\/]node_modules[\\/](@umijs)[\\/]/,
  //             priority: -9,
  //             enforce: true,
  //           },
  //           vendors: {
  //             name: "vendors",
  //             chunks: "all",
  //             test: /[\\/]node_modules[\\/]/,
  //             priority: -12,
  //           },

  //         },
  //       },
  //     },
  //   });
  // },
  npmClient: "pnpm",
  tailwindcss: {},
  // mako: {},
});
