// /api/* 原封不動轉給書庫 Worker（服務綁定，在 Cloudflare 內部呼叫；請求的標頭，含連線 IP，照樣帶過去）
export const onRequest = ({ request, env }) => env.API.fetch(request);
