/**
 * PM2 常驻进程配置。用法：
 *   npm run build && npm run pm2:start
 *   npm run pm2:logs
 *   npm run pm2:stop
 */
const path = require("path");

module.exports = {
  apps: [
    {
      // cwd 必须是项目根目录，且 .env 放在此处，程序运行时 dotenv 才能加载 Telegram 等变量
      name: "linkedin-job-bot",
      cwd: __dirname,
      script: "dist/index.js",
      interpreter: "node",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      max_restarts: 80,
      min_uptime: "10s",
      env: {
        NODE_ENV: "production",
      },
      error_file: path.join(__dirname, "logs", "pm2-error.log"),
      out_file: path.join(__dirname, "logs", "pm2-out.log"),
      merge_logs: true,
      time: true,
    },
  ],
};
