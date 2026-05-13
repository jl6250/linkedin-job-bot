# 在其它机器（可访问 LinkedIn）上部署

本机网络打不开 LinkedIn 时，把同一项目部署到 **境外/企业外可访问领英的服务器**（云主机、家里 NAS、办公室机器等），由远端跑 Playwright 抓取，再向 Telegram 推送。

## 前提

- 远端已装 **Docker** 与 **Docker Compose**（Compose V2：`docker compose`）。
- 远端能访问 `https://www.linkedin.com` 与 `https://api.telegram.org`。
- 你已准备好 Telegram `BotFather` 的 token、以及 `chat_id`。

## 1. 把代码拷到服务器

例如：

```bash
rsync -avz --exclude node_modules ./linkedin-job-bot/ user@your-server:~/linkedin-job-bot/
```

## 2. 配置环境变量

在服务器项目目录：

```bash
cd ~/linkedin-job-bot
cp .env.example .env
nano .env   # 填写 TELEGRAM_*、LINKEDIN_JOBS_SEARCH_URL、CRON、TZ 等
```

说明：

- **不要**在容器里设置 `PLAYWRIGHT_CHANNEL=chrome`（无系统 Chrome）；`docker-compose.yml` 已强制清空该项，使用镜像内置 Chromium。
- 若遇证书问题，可在 `.env` 中设 `PLAYWRIGHT_IGNORE_HTTPS_ERRORS=true`（仅建议在可信环境）。
- 定时仍为 `CRON_SCHEDULE` + `TZ=Asia/Shanghai`（东八区 10:00 即 `0 10 * * *`）。

## 3. 构建并后台运行

```bash
docker compose up -d --build
```

查看日志：

```bash
docker compose logs -f --tail=200
```

## 4. LinkedIn 登录态（重要）

容器使用卷 **`bot-storage`** 保存 `storage/linkedin-browser` 与去重文件。

**方式 A（推荐）**：在**能打开 LinkedIn 的电脑**上先跑一次本机登录，再把整个 `storage` 目录拷到服务器对应卷，或打包上传后解压到 Docker 卷挂载路径。

**方式 B**：在服务器上临时跑交互（需你自行解决图形界面 / 验证码，一般不推荐在无桌面服务器上操作）。

首次无登录态时，任务仍会执行，但列表可能为空，Telegram 会收到「暂无新职位」类提示。

若 `docker compose build` 提示找不到基础镜像 `v1.59.1-noble`，可打开 `Dockerfile` 将 `PLAYWRIGHT_IMAGE` 改为 [Playwright 官方文档](https://playwright.dev/docs/docker) 上列出的当前标签（需与 `package-lock.json` 里 `playwright` 版本尽量一致）。

## 5. 更新代码后

```bash
git pull   # 若用 git
docker compose up -d --build
```

## 6. 停止

```bash
docker compose down
```

数据保留在命名卷 `linkedin-job-bot_bot-storage` 等中；彻底删除卷需谨慎使用 `docker volume rm`。
