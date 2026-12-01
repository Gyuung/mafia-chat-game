# Mafia Chat Game

Next.js 기반의 채팅형 마피아 게임입니다. 브라우저에서 혼자 접속해도 가상 참가자들과 역할 배정, 밤 행동, 낮 심문, 투표, 승패 판정까지 진행할 수 있습니다.

## 목표

- 별도 설치 없이 브라우저에서 바로 진행하는 솔로형 마피아 게임 제공
- 내 역할만 공개하고 다른 참가자의 역할은 게임 종료 후 공개
- 심문, NPC 응답, 투표, 결과 카드, XP/레벨/칭호 보상 구현
- 이후 채팅형 인터페이스에서도 같은 게임 규칙과 결과 표현을 재사용할 수 있는 구조 유지

## Stack

- Next.js 16 App Router
- React 19
- TypeScript
- Tailwind CSS 4
- ESLint
- Docusaurus 3 문서 사이트

## Scripts

```bash
npm run dev
npm run docs:dev
npm run lint
npm run typecheck
npm run build
npm run verify
npm run test:unit
npm run test:postgres
npm run docs:build
npm run verify:all
npm run commit
```

`npm run commit`은 자동 커밋 명령입니다. 변경 파일을 AI가 기능 단위로 나누고 한국어 커밋 메시지로 커밋합니다.

## Getting Started

### macOS / MacBook 개발 준비

Node.js 버전 관리 도구인 nvm이 설치되어 있다면 저장소 루트에서 실행합니다.

```bash
nvm install
nvm use
node --version
npm ci
npm --prefix docs-site ci
```

Node 버전은 `.nvmrc`에 지정된 버전(22.x)과 맞춥니다. 다른 버전 관리 도구를 사용해도 같은 버전을 선택하세요. Windows에서도 동일한 저장소와 npm 명령을 사용하며, 각 장비에서 의존성을 새로 설치합니다.

Codex의 React 규칙 스킬은 현재 세션 목록과 로컬 스킬/플러그인 디렉터리에서 찾습니다. Windows의 사용자별 절대 경로를 Mac에 그대로 사용하지 않습니다. 탐색 규칙은 `AGENTS.md`의 Required Skill 항목을 따릅니다.

### 개발 서버

게임 개발 서버:

```bash
npm run dev
```

브라우저에서 [http://localhost:3000](http://localhost:3000)을 엽니다.

문서 개발 서버:

```bash
npm run docs:dev
```

브라우저에서 [http://localhost:3001](http://localhost:3001)을 엽니다.

`npm run test:postgres`는 새 로컬 `mafia_sessions_test` DB와 별도 `SESSION_TEST_DATABASE_URL` 설정이 필요합니다. 운영 DB 설정을 자동 사용하지 않습니다. [실DB 검증 절차](docs-site/docs/dialogue-adapter.md)를 참고하세요. GitHub Actions에서는 일회용 PostgreSQL 서비스로 실행합니다.

## Project Docs

선택형 AI 대사의 서버용 OpenAI 어댑터를 제공합니다. `OPENAI_API_KEY`와 `OPENAI_DIALOGUE_MODEL`은 서버 전용이며 키가 없으면 비활성화합니다. 현재 공개 API·게임 화면은 미연결이므로 설정만으로 AI가 켜지지 않습니다. 운영 전 인증·영속 예산 저장소 연결과 실제 모델 평가가 필요하며 상세 계약은 [대사 어댑터 문서](docs-site/docs/dialogue-adapter.md)를 참고하세요.

- `AGENTS.md`: Codex/AI 작업 규칙과 세션 이어하기 프로토콜
- `docs/SESSION_NOTES.md`: 세션 재개용 현재 상태 노트
- `docs/GIT_UPLOAD.md`: GitHub 업로드 절차 문서
- `docs-site/`: Docusaurus 문서 사이트
- `shared/commit-script.ts`: 자동 커밋 스크립트

세션 로그아웃 API `POST /api/session/logout`을 제공합니다. 서버에 `SESSION_ORIGIN`과 `SESSION_DATABASE_URL`을 설정하고 DB 마이그레이션을 적용해야 합니다. 미설정이면 503을 반환합니다. 세션 발급·입장 API와 게임 UI 연결은 아직 남아 있습니다.

## Deploy

Vercel의 Next.js 자동 감지를 기본으로 사용합니다. Node 버전은 `package.json`의 `engines.node`에 맞춰 `22.x`로 관리합니다.

앱 프로젝트에는 `NEXT_PUBLIC_DOCS_URL`을 문서 프로젝트 URL로 설정합니다.
문서 프로젝트에는 `APP_URL`과 `DOCS_SITE_URL`을 설정합니다.
