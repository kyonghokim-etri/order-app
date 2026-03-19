# 프로젝트 폴더 구조

`order-app`은 **프런트엔드(`ui`)**, **백엔드(`server`)**, **기획 문서(`docs`)**로 구성됩니다.

## 최상위 구조

```text
order-app/
  docs/
  server/
  ui/
```

- **`docs/`**: PRD 등 문서
- **`server/`**: Express + PostgreSQL 백엔드 API
- **`ui/`**: Vite + React 프런트엔드

## `docs/`

```text
docs/
  PRD.md
  project_structure.md
```

- **`PRD.md`**: 프런트/백엔드 요구사항(PRD). 화면(주문하기/관리자), 데이터 모델, API 설계 포함.
- **`project_structure.md`**: 현재 파일(프로젝트 구조 요약).

## `server/` (백엔드)

```text
server/
  .env                 # 로컬 환경변수(포트/DB 접속정보). Git 제외
  .gitignore
  db.js                # pg Pool 생성(환경변수 기반 DB 연결)
  index.js             # Express 서버 엔트리(라우팅/API)
  package.json
  package-lock.json
  scripts/
    create-db.js        # DB 생성 스크립트(DB_NAME 생성)
    migrate.js          # 스키마 생성/마이그레이션(테이블/타입)
    seed.js             # 초기 데이터 시드(메뉴/옵션)
    update-menu-images.js # 메뉴 image_url 업데이트 유틸
```

- **`.env`**: `PORT`, `DATABASE_URL` 또는 `DB_*`(host/user/password/name) 등 비밀값 저장.
- **`db.js`**: `pg`의 `Pool`을 생성해 DB 쿼리를 수행할 수 있게 함.
- **`index.js`**: 서버 실행 및 API 라우팅(예: `/api/menus`, `/api/orders`, `/api/admin/*`).
- **`scripts/`**: 로컬/배포 DB 세팅용 스크립트 모음
  - **`migrate.js`**: `menus/options/orders/...` 테이블과 `order_status` 타입 생성
  - **`seed.js`**: 기본 메뉴/옵션 데이터를 DB에 주입

## `ui/` (프런트엔드)

```text
ui/
  index.html
  package.json
  package-lock.json
  vite.config.js        # Vite 설정(로컬 프록시 등)
  eslint.config.js
  README.md
  public/
    icons.svg
    static/             # 정적 이미지(예: /static/americano-ice.jpg)
  src/
    main.jsx            # React 엔트리
    App.jsx             # 주문하기/관리자 화면(탭) + API 연동
    App.css             # 화면 스타일
    index.css           # 전역 스타일/테마 변수
    assets/             # 번들에 포함되는 정적 리소스(import로 사용)
```

- **`public/`**: 빌드 시 경로가 그대로 유지되는 정적 파일(예: `/static/...`).
- **`src/`**: 실제 React 소스
  - **`App.jsx`**: 화면 UI + API 호출(메뉴 로드, 주문 생성, 관리자 재고/주문 상태 변경)
  - **`vite.config.js`**: 로컬 개발 시 `/api`를 백엔드로 프록시하는 설정 포함

