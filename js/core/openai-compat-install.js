// 要排在 app.js 其他 import 前面，之後每一個聊天請求都會經過
import { adaptingFetch } from './openai-compat.js';

window.fetch = adaptingFetch(window.fetch.bind(window));
