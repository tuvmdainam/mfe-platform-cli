# @tuvmdainam/mfe-cli

CLI scaffold module cho kiến trúc Micro Frontend hiện tại.

## Usage

```bash
npx @tuvmdainam/mfe-cli@latest create --name mod-payments --scope payments --port 3004
```

## Options

- `--name`: tên module, bắt buộc, format `mod-xxx`
- `--scope`: scope Module Federation, bắt buộc
- `--port`: port dev server, bắt buộc (1024-65535)
- `--dir`: thư mục đích tạo module (mặc định là thư mục hiện tại)
- `--install`: tự chạy `npm install` sau khi tạo xong

## Local test

```bash
npm run check
node bin/mfe.js create --name mod-sample --scope sample --port 3011 --dir /tmp
```

## Publish (private)

1. Đăng nhập private registry.
2. Tăng version.
3. Publish package.
4. Dev module dùng `npx @tuvmdainam/mfe-cli@latest create ...`.

Ví dụ publish:

```bash
cd /Users/tuvm/Desktop/Demo/micro-fe/mfe-platform-cli
npm run check
npm publish --registry=https://npm.pkg.github.com
```
