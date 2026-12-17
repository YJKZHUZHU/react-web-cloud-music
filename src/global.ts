import dayjs from 'dayjs'
import { inject } from '@vercel/analytics';

inject();

dayjs.locale(window.navigator.language)

// 原来这里覆写了 Number.prototype.toFixed（一段手写兼容实现）。已移除，原因：
// 1) 全局原型补丁会同时改变 antd 数字格式化、dayjs、react-player 进度等所有依赖的行为，
//    且无法被 tree-shake；
// 2) 它与原生并不等价——例如 (1.005).toFixed(2) 原生为 "1.00"、该实现进位为 "1.01"，
//    负数与指数计数（>=1e21）路径也不同，属于随机炸弹；
// 3) 现代浏览器原生 toFixed 已无需兼容。
// 如确实需要统一的舍入语义，请在 src/help 里加 Utils.toFixed(num, len) 显式调用。
