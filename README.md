# @tuvmdainam/mfe-cli

CLI scaffold module cho kiến trúc Micro Frontend hiện tại.

## Usage

Dùng Node.js 22 LTS (từ 22.14) trở lên để cài và build module được tạo.

### Thay đổi trong 1.0.13

- Template TypeScript dùng `@dnu/mfe-shell-runtime` 0.1.11 cho header, sidebar và thông báo, đồng bộ với các module hiện tại.
- `npm start` chạy standalone; `npm run start:federated` chạy remote trong Shell; `npm run build` tạo bản federation cho worker.
- Standalone dùng React local và đăng nhập qua Shell; menu, tenant và quyền lấy từ backend MFE.
- Khai báo `REACT_APP_TENANT_DOMAIN` bằng domain đã gán module khi dùng backend live với UI local.
- Runtime được cài qua SSH từ repo nội bộ `dnu/mfe-shell-app`. Máy dev và CI cần quyền SSH đọc repo.

```bash
npx @tuvmdainam/mfe-cli@latest create --name mod-payments --scope payments --port 3004
npx @tuvmdainam/mfe-cli@latest create --name mod-dynaform-builder --scope dynaform --port 9268 --host 192.168.101.15
```

## Options

- `--name`: tên module, bắt buộc, format `mod-xxx`
- `--scope`: scope Module Federation, bắt buộc
- `--port`: port dev server, bắt buộc (1024-65535)
- `--dir`: thư mục đích tạo module (mặc định là thư mục hiện tại)
- `--host`: host/IP dùng chung cho shell/backend/module (ưu tiên cao hơn default localhost)
- `--shell-url`: override URL shell khi cần tách host riêng (ví dụ `http://192.168.101.15:6978`)
- `--backend-url`: override URL backend khi cần tách host riêng (ví dụ `http://192.168.101.15:6976`)
- `--public-url`: override PUBLIC_URL của module khi cần tách host riêng (ví dụ `http://localhost:9268/`)
- `--install`: tự chạy `npm install` sau khi tạo xong

Ghi chú: nếu không truyền override, CLI sẽ tạo `.env` theo dạng host-agnostic (`APP_PROTOCOL`, `APP_HOST`, `SHELL_PORT`, `BACKEND_PORT`, `MFE_PORT`). CLI cũng tự dò `shell-app/.env` để lấy giá trị mặc định, nếu không tìm thấy mới fallback về localhost.

Template mới cài `@sth87/shadcn-design-system` trực tiếp trong module để dev local thuận tiện. Entry federated dùng file side-effect-free để tránh kéo runtime/bootstrap CSS ngoài ý muốn khi mount qua shell.

Ví dụ module local gọi shell trên server IP:

```bash
npx @tuvmdainam/mfe-cli@latest create --name mod-dynaform-builder --scope dynaform --port 9268 --shell-url http://192.168.101.15:6978 --public-url http://localhost:9268/
```

## Template updates (Language Sync)

Template `mfe-module-base` đã được cập nhật theo mô hình i18n tập trung ở shell:

1. Thêm hook `useShellI18n` cho remote module:
   - Ưu tiên `shell/i18n`
   - Fallback `window.__SHELL_I18N_BRIDGE__`
   - Fallback dictionary local ở standalone mode
2. Bổ sung typing `declare module 'shell/i18n'` trong `src/types/shell.d.ts`.
3. App template dùng i18n cho preview warning và 403 access denied.
4. Home page mẫu dùng i18n key theo namespace module scope (`__MFE_SCOPE__.*`).
5. Tránh polling render không cần thiết trong remote i18n hook (retry có giới hạn, subscribe theo event).

Checklist cho module generate mới:

1. Khai báo key trên language service theo scope module.
2. Dùng `t(...)` từ `useShellI18n` trong UI.
3. Không gọi trực tiếp i18n backend từ remote.

## Local test

```bash
npm run check
node bin/mfe.js create --name mod-sample --scope sample --port 3011 --dir /tmp
node bin/mfe.js create --name mod-sample --scope sample --port 3011 --host 192.168.101.15 --dir /tmp
```

## Publish lên npm

1. Chạy kiểm tra CLI và scaffold từ gói đã đóng.
2. Tăng version và đăng nhập `https://registry.npmjs.org/`.
3. Chạy `npm publish --access public`.
4. Dev tạo module bằng `npx @tuvmdainam/mfe-cli@latest create ...`.

## Tích hợp React project hiện có (1.0.14)

```bash
npx @tuvmdainam/mfe-cli@latest integrate --dir ./existing-app --scope existing --entry src/mfe-mount.tsx --port 9300 --dry-run
npx @tuvmdainam/mfe-cli@latest integrate --dir ./existing-app --scope existing --entry src/mfe-mount.tsx --port 9300
```

Giữ bundler, React/router và lệnh dev/build gốc. Bổ sung `mfe:dev`, `mfe:build`, adapter Webpack Federation và helpers phiên Shell. Dùng `--mode api` để đọc env profile của Vite. Bản dựng worker có output `dist-mfe`.

Project cung cấp entry export `mount(element, context)` cùng hàm cleanup, giữ provider/router nghiệp vụ riêng. Adapter dùng React riêng và Shadow DOM nên không yêu cầu project dùng Router 6 hay hạ phiên bản React. Cần điều chỉnh CSS/portal, điều hướng và lấy token của project tại entry; CLI không tự sửa các luồng nghiệp vụ tùy ý. Hướng dẫn chi tiết tạo tại `.mfe/README.md`. Next.js bị từ chối trước khi ghi file.

`--dry-run` xem trước; chạy lại cùng cấu hình không ghi đè; `--rollback` khôi phục khi các file chưa bị người dùng sửa. Cài dependency bằng package manager đang dùng hoặc thêm `--install`. `.mfe/integration-state.json` chứa backup local và được Git ignore.

## Một project, một dev port (1.0.15)

`integrate` giờ sinh server chung phục vụ giao diện standalone ở `/`, deep link và remote ở `/remoteEntry.js`. Giữ port hiện có (dò từ script/config; có thể truyền `--port`). Lệnh `dev`/`start` chuyển sang server chung; lệnh cũ giữ ở `dev:original`/`start:original` để đối chiếu, không chạy song song. `mfe:dev` trỏ tới cùng server. Production `build` cũ được giữ; `mfe:build` xuất cả HTML standalone và remote assets.

Với project tích hợp bằng 1.0.14, chạy lại đủ tham số với `--upgrade --port <port-cũ>`. Nâng cấp từ chối file sinh đã bị sửa và giữ backup gốc cho rollback. Mount adapter cần đọc `context.hostedByShell`: standalone nhận `false` và `context.basename = '/'`, bản nhúng nhận `true`; chỉ ẩn header/sidebar nội bộ khi đang hosted.

## Tự sinh adapter (1.0.16)

Trong project React hiện có, chỉ cần:

```bash
npx @tuvmdainam/mfe-cli@latest integrate
npm install
npm run dev
```

Không cần tự tạo `src/mfe-mount.tsx`. CLI nhận diện entry gốc, sinh `.mfe/auto-mount.tsx`, giữ bootstrap/providers và dùng cổng hiện có cho cả standalone/remote. Scope lấy từ `mfeName` hoặc tên package; prefix mặc định theo scope; có thể ghi đè `--scope`, `--prefix`, `--port`, `--mode`. `--dry-run` không ghi file; `--entry` chỉ dùng khi muốn adapter tùy chỉnh.

Hỗ trợ createRoot React 18/19, ReactDOM.render kiểu namespace của project cũ, entry bootstrap bất đồng bộ và chuyển tiếp import bootstrap đơn giản. Điều chỉnh basename router và portal Radix tại lúc build; CSS/CSS Modules được nạp vào vùng nhúng. Cấu trúc nhiều root hoặc bootstrap không nhận diện được sẽ báo rõ trước khi ghi, không sinh một file giả rồi báo thành công. Các giao thức backend, nghiệp vụ auth và layout riêng không được đoán tự động.

Project đã tích hợp giữ adapter hiện có; dùng `integrate --upgrade --auto-entry` để chủ động chuyển từ adapter thủ công sang adapter tự sinh. Khi entry gốc thay đổi, chạy `integrate --upgrade` để sinh lại.
