# Supabase Demo Admin

一个基于 React + Vite + Supabase 的简易网页版管理系统，包含：

- 仪表盘概览
- 商品管理
- 客户管理
- 订单管理

## 本地运行

1. 安装依赖
2. 复制 `.env.example` 为 `.env`
3. 启动开发服务器

```bash
npm install
npm run dev
```

## 数据库

数据库初始化 SQL 位于 `supabase/setup.sql`。

当前版本默认要求邮箱登录，且每个用户只能看到自己的数据。首次登录后，系统会自动生成一套演示数据。
