/** @format */

import {defineConfig} from "@umijs/max"
// import px2rem from 'postcss-plugin-px2rem'
import routes from "./routes"

// 说明：原先这里 import 了 CompressionWebpackPlugin / lessToJs / fs / path 并定义了 prodGzipList，
// 但注册插件的 chainWebpack 整段被注释掉了 —— 即 gzip 从未真正开启，dist 里也没有 .gz。
// 只部署 Vercel 时边缘会自动 br，无需预压缩；若将来换自建 Nginx/CDN，再把这些 import 加回来
// 并在 chainWebpack 里注册插件。

//判断只有在生产模式才开启
const IS_PROD = ["production", "prod"].includes(process.env.NODE_ENV!)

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
    baseNavigator: true
  },
  // antd 6 已原生使用 dayjs、src 无 moment 引用，但 umi 的 locale 插件在 locale.antd=true 时
  // 会按 moment 解析 locale（见 @umijs/plugins/dist/locale.js 的 resolveKey），导致主包打入 moment.js。
  // 开启 moment2dayjs 后 moment 会被 alias 到 dayjs、locale 的 resolveKey 也切到 dayjs，从而不再打包 moment。
  // preset:"antd" 会额外注入 antd4 依赖的 dayjs 插件（isSameOrBefore 等），antd 6 已自带无需注入，
  // 这里选 "none" 只保留 alias moment→dayjs 的收益。
  moment2dayjs: {
    preset: "none"
  },
  exportStatic: false,
  antd: {
    import: false,
    configProvider: {},
    styleProvider: {
      hashPriority: "high" // https://ant.design/docs/react/compatible-style-cn#where-%E9%80%89%E6%8B%A9%E5%99%A8
    }
  },
  // mako: {},
  // dynamicImport: {
  //   loading: '@/components/Loading/index'
  // },
  routes: routes,
  // 黑胶动效已改为 React 组件 src/layouts/VinylRipple.tsx（canvas + rAF），不再动态注入 public/ripple.js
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
    jsStrategy: "granularChunks"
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
  tailwindcss: {}
  // mako: {},
})
