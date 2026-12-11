# InkPages V1.1 — 统一邀请码注册升级

基于上传的 GitHub ZIP (commit 2ab4ba007e71b623e4d865e08e9cf9ed13234913)。保留原数据库、用户、作品、路由、SESSION_SECRET 和 Cloudflare 配置。不需要 SQL 迁移。本版本不是独立邀请码后台，也不提供邀请码次数/有效期管理。

## 发布
1. 检查 D1 中已有且仅有预期的发起人：`SELECT pen_name, role FROM members WHERE role = '发起人';`。保留现有数据库；如没有发起人，先排查，不要用普通邀请码初始化。
2. 在 Cloudflare Pages 的 Production 环境中保留 `SESSION_SECRET` 和 `DB` 绑定，确保 `REGISTRATION_INVITE_CODE` 为至少 16 字符的高熵随机密钥（推荐 16 随机字节的十六进制字符串）。已有管理员确认后删除 `ADMIN_SETUP_TOKEN`。两种密钥不可相同，普通邀请码不要使用管理员密钥或会话密钥。
3. 从 GitHub 当前 main 获取最新代码，建立分支，例如 `fix/invite-registration`。通过 `git apply --check <patch>` 验证补丁兼容，再 `git apply <patch>`。或者将完整项目包中的下列文件复制到当前仓库对应位置（不要覆盖其他文件）。如有其他改动先合并，勿强行覆盖。
4. 本地如依赖可用，按项目锁文件执行 `bun install --frozen-lockfile`、`npm run lint`、`npm run build`。Node 22.13+ 执行 `node --experimental-strip-types tests/invite-registration.test.mjs`。Preview 测试必须绑定独立 D1 和独立 secrets；不要用生产数据库做测试。
5. GitHub Desktop / git 一次性提交所有改动，经审核合并 main。Cloudflare 自动部署。确认生产最新 commit 成功后刷新浏览器 Ctrl+F5。
6. 注册界面应显示小组邀请码，不再弹出浏览器窗口。验证错误邀请码被拒绝，正确邀请码成功注册（角色小组成员），原账号正常登录，匿名 bootstrap 不返回小组内容。请使用测试账号或真实受邀作者完成生产验证。

## 修改清单
- `functions/api/[[path]].ts`：转交两个注册密钥至共享业务层；去除旧的只允许首次注册的边界拦截。
- `shared/workshopHandler.ts`：统一校验邀请码；普通注册固定小组成员；已有管理员后不接受初始化密钥；取消按邮箱自动提权；条件 INSERT 防止并发初始化产生多个管理员。
- `src/utils/api.ts`：通过 X-Registration-Invite-Code 发送邀请码，不持久化、不在请求 JSON 中传送邀请码。
- `src/components/AuthModal.tsx`：注册专用邀请码输入框；保留原有界面设计与登录。
- `src/App.tsx`：传递邀请码。
- `server.ts`：本地开发后端采用同一注册规则。
- `.env.example`：增加本地配置示例（空值），真实密钥只能在未跟踪的 .env 或 Cloudflare Secret 中配置。
- `tests/invite-registration.test.mjs`：本地模拟 D1 注册回归测试。
- `INVITE_UPGRADE.md`：本说明。

## 管理
普通邀请码可重复使用，所有受邀人共享。要停止注册，删除 REGISTRATION_INVITE_CODE 并部署生效；要换码，更新该 secret 并重新部署确认。两者均不影响已注册用户。不要把 ADMIN_SETUP_TOKEN 或 SESSION_SECRET 发给成员。对于全新空数据库，如确需初始化管理员，配置独立的至少 32 字符 ADMIN_SETUP_TOKEN，并由发起人在同一注册表单输入该初始化密钥；普通邀请码不能创建首个管理员。初始化后删除管理员密钥。

## 验证与限制
本次实际运行 Node 22.16.0 的 SQLite 内存数据库，通过真实共享业务处理器和模拟 D1 适配器测试注册与登录，并测试 API 客户端请求头。通过 TypeScript 5.8.3 对共享后端、适配器、API 客户端及依赖类型的严格检查，及所有修改的 TS/TSX 文件语法转译。当前环境没有项目完整依赖，未运行完整 Vite 构建、React 全项目类型检查、浏览器或真实 Cloudflare 测试；需在部署时验证。未修改任何线上资源。当前仍为共享邀请码；后续建议增加服务端限流、一次性邀请、邮箱验证、成员禁用、权限审计及 AI 鉴权。

## 回滚
本次不修改数据库结构。若新版本异常，可回滚 Cloudflare Pages 到上一成功部署，并将 GitHub 提交 revert；旧版将再次拒绝新成员注册，已注册成员可正常登录。注意勿重新启用管理员初始化密钥，且不要删除 D1 用户数据。

## V1.1.1 repack
Repack changes: reject identical admin/member secrets also before initialization. Use the separate Apply-InkPages.ps1 and patch package for a checked application on the fix/invite-registration branch. This helper does not commit, push, deploy, or touch databases. The Windows helper has not been executed in this Linux environment.
