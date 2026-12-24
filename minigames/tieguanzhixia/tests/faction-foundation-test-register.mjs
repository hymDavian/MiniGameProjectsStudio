// 被 self-test-faction-foundation.mjs 的 --multi 子进程用 `node --import` 预加载：
// 注册内存注入 loader（不写产品文件）。单独拆出是因为注册必须在应用模块加载前发生。
import { register } from 'node:module';

register('./faction-foundation-test-loader.mjs', import.meta.url);
