# Resumate TRD — 기술 아키텍처

- 기준: `main` 2026-11-20 시점의 코드(`src/server/`, `supabase/migrations/`, `vercel.json`), 백엔드 하네스 참조 문서, 기획 문서(PRD v4.18 · AI 기능 명세 v4.16 · 데이터 모델 v4.16)
- 범위: 시스템 구성, 데이터 접근 권한, AI 파이프라인, 비동기 실행, API 키 보안, 배포·운영, 테스트

---

## 1. 기술 스택

| 영역 | 선택 |
|------|------|
| 앱 | Next.js 16 (App Router) · React 19 · TypeScript (strict) |
| UI | Tailwind CSS 4 · shadcn/ui · Tiptap(마크다운 편집기) · dnd-kit(칸반) |
| 서버 | Server Actions(일반 쓰기) · Route Handlers(SSE 스트리밍, 비동기 작업 시작) · `after()` 백그라운드 실행 |
| DB · 인증 | Supabase — Postgres, Auth(Google 로그인만), RLS |
| 검증 | zod — 요청 본문, AI 출력, 환경 변수 |
| AI | OpenAI · Google Gen AI · Anthropic SDK — 사용자 본인 키(BYOK)로 1개 공급자 활성 |
| 테스트 | Vitest(단위·통합) · pgTAP(`supabase test db`) |
| 배포 | Vercel (`icn1`), Cron 2개 |
| 패키지 | pnpm |

---

## 2. 시스템 구성

```mermaid
flowchart LR
  U[브라우저] -->|Server Action| SA[Server Actions]
  U -->|SSE| RH[Route Handlers]
  subgraph Vercel["Vercel · icn1"]
    SA --> SV[services]
    RH --> SV
    RH -->|after| JR[Job Runner]
    CR[Cron] --> JR
  end
  SV -->|사용자 세션 · RLS| DB[(Supabase Postgres)]
  JR -->|app_ai_writer| DB
  JR -->|app_key_reader| DB
  JR --> KMS[KEK 언랩]
  JR --> P{활성 공급자 1개}
  P --> O[OpenAI]
  P --> G[Gemini]
  P --> A[Claude]
```

- **Server Actions**는 얇게 둔다: 인증 → 입력 검증 → 서비스 호출. 도메인 로직은 Next.js에 의존하지 않는 `services/`에 있어 Vitest로 바로 테스트한다.
- **Route Handlers**는 스트리밍(SSE)과 비동기 작업 시작에만 쓴다.
- 커리어·지원 데이터는 AI 없이 동작한다. AI 경로는 키를 연결한 사용자에게만 열린다.

### 2.1 코드 구조

```
src/
  app/api/**/route.ts    SSE 스트리밍, 비동기 작업 시작·상태·재시도·취소, Cron
  server/
    actions/             Server Actions ('use server')
    services/<domain>/   도메인 로직 (career, application, insight, writing-chat, usage …)
    auth/                세션, 동의 게이트, proxy 세션
    db/                  역할별 Supabase 클라이언트 (server · ai-writer · key-reader)
    ai/
      providers/         공급자 어댑터 (tier → model, 구조화 출력, 스트림·사용량·오류 정규화)
      prompts/           기능별 system 블록 + prompt_version
      schemas/           zod 출력 스키마
      context-pack/      경력 컨텍스트 팩, JD 문장 ID, 별칭(EXP-n, PRJ-n, Sn …)
      validation/        근거·수치 검증 (V-1 ~ V-10)
      streaming/         증분 JSON → SSE 블록 이벤트
      pipelines/         AI-02 · AI-04 · AI-12 · AI-13
    jobs/                ai_jobs 생명주기, 단계 실행, heartbeat, 재시도, 사용량 기록, Cron
    keys/                봉투 암호화, KMS 어댑터, 키 검증
  lib/contracts/         프론트엔드와 공유하는 zod 요청·응답, SSE 이벤트 타입
supabase/
  migrations/            스키마·RLS·RPC (168개)
  tests/                 pgTAP (65개)
```

---

## 3. 데이터 접근과 권한

DB 역할을 세 개로 나눠, 어떤 경로든 자기 일에 필요한 테이블만 만질 수 있게 했다.

| 역할 | 쓰는 곳 | 권한 |
|------|---------|------|
| 사용자 세션 | 화면의 모든 읽기·쓰기 | RLS로 본인 행만. **커리어 테이블은 이 경로로만 쓴다** |
| `app_ai_writer` | AI 작업 | 커리어 테이블 읽기 + AI 결과 테이블·근거 링크·`ai_jobs`·사용량 기록 쓰기. `ai_provider_keys`에는 접근 불가 |
| `app_key_reader` | 공급자 호출 직전 | `get_provider_key_secret(ai_job_id)` 하나만 실행 — 같은 사용자·공급자의 **실행 중인 작업**에 대해서만 키 암호문을 돌려준다 |

- AI 역할은 `role` 클레임과 `sub`(사용자 ID)를 담은 짧은 수명의 JWT로 접속한다. 그래서 AI 경로에서도 RLS의 `auth.uid()`가 그대로 작동한다.
- service role 키는 요청 경로에서 쓰지 않는다. Cron이 전체 사용자의 작업을 훑는 두 RPC(`sweep_stalled_ai_jobs`, `claim_due_ai_jobs`)와 보유 기간 파기 RPC에만 쓰고, 작업 실행 자체는 다시 그 사용자의 `app_ai_writer`로 넘긴다.
- 모든 사용자 데이터 테이블은 `user_id … on delete cascade`, 부모–자식은 `(parent_id, user_id)` 복합 FK로 소유자 혼합을 막는다. 열거값은 `text + CHECK`로 두고 같은 목록을 `src/lib/contracts/enums.ts`에 `as const`로 미러링한다.

---

## 4. AI 파이프라인

### 4.1 기능

| ID | 기능 | 응답 모드 | 입력 |
|----|------|-----------|------|
| AI-02 | JD 인사이트 — 요건 식별·충족 판정, 강점·보완점·지원 방향 | 비동기 작업 | 경력 팩 + 공고 원문 문장(`Sn`) |
| AI-04 | 자소서 문항 답변 작성 대화 | 대화 턴 스트리밍 | 경력 팩 + 인사이트 요약 |
| AI-12 | 프로젝트 STAR 작성 대화 | 대화 턴 스트리밍 | 프로젝트 현재 값 + 대화 |
| AI-13 | 산출물 본문 작성 대화 | 대화 턴 스트리밍 | 산출물 본문 + 대화 |

공고 원문은 AI-02만 읽는다. 자소서 대화는 원문 대신 인사이트를 참고 신호로 받는다.

### 4.2 공급자 추상화

기능 코드는 공급자를 모른다. 어댑터가 등급(tier)을 모델로 바꾸고, 구조화 출력·스트림·사용량·오류를 같은 모양으로 정규화한다.

| 공급자 | light | default | heavy |
|--------|-------|---------|-------|
| OpenAI | `gpt-6-luna` | `gpt-6.1-terra` | `gpt-6.1-sol` |
| Gemini | `gemini-3.5-flash-lite` | `gemini-3.8-flash` | `gemini-4-argon` |
| Claude | `claude-haiku-5-5` | `claude-sonnet-5-5` | `claude-opus-5-5` |

- **자동 대체 없음**: 장애나 거절이 나도 다른 모델·공급자로 넘기지 않는다. 사용자가 동의하지 않은 공급자로 데이터가 가거나 품질이 바뀌지 않게 하기 위해서다.
- Gemini의 light·default는 무료 등급 모델로 맞췄다. 무료 등급은 호출을 순차 실행한다.
- 공급자 오류는 7가지 원인(분당 한도, 일일 한도, 결제 필요, 키 무효, 모델 불가, 장애, 안전 차단)으로 분류해 화면 안내와 재시도 여부를 정한다. 자동 재시도는 일시적인 원인에만 한다.

### 4.3 컨텍스트와 근거 검증

- 경력 데이터는 **경력 컨텍스트 팩**으로 조립하고 항목마다 별칭(`EXP-n`, `EDU-n`, `PRJ-n`, `DLV-n`, `SKL-n`)을 붙인다. 공고 원문은 문장 단위로 `Sn` ID를 붙인다.
- 모델은 판단 항목마다 `{source_type, ref, field, quote}` 근거를 함께 출력하고, 서버가 저장 전에 검증한다.

| # | 검증 | 실패 시 |
|---|------|---------|
| V-1 | `ref`가 이번 호출의 입력에 있는가 | 근거 제거 |
| V-2 | `field`가 출처 종류의 허용값인가 | 근거 제거 |
| V-3 | `quote`가 원문 필드의 부분 문자열인가 (정규화 후) | 근거 제거 |
| V-4 | 근거가 0개가 된 판단 항목 | 항목 강등·제거 |
| V-5 | 생성 텍스트의 숫자가 입력 원문에 같은 값으로 있는가 | 위반 표시, 재생성 |
| V-6 | 스키마 일치 | 1회 재시도 후 실패 |
| V-7 | 사용자가 고른 근거 범위 안인가 | 근거 제거 |
| V-8 | "배운 점"이 판단의 유일한 근거가 아닌가 | 근거 제거 |
| V-9 · V-10 | 작성 대화의 정리 결과가 사용자 발화·본문으로 추적되는가 | 제안 제거 |

검증 통계는 결과와 함께 `validation_report`로 저장해 "근거 없는 주장 비율" 지표의 원천으로 쓴다. 검증은 공급자와 무관하게 서버에서 같은 규칙으로 돈다.

### 4.4 프롬프트 캐시

프리픽스를 [공통 system] → [기능 system] → [경력 팩] → [공고 원문 또는 인사이트] → [가변 입력] 순으로 고정했다. 대화형 기능은 턴마다 경력 팩을 다시 넣기 때문에 캐시 적중이 비용의 핵심이다. 명시적 캐시 지점이 있는 Claude에서만 병렬 호출 전 예열을 한다.

---

## 5. 실행 모델

| 모드 | 기능 | 구조 |
|------|------|------|
| 스트리밍 | AI-04 · AI-12 · AI-13 | Route Handler가 모델 스트림을 받아 구조화 출력 JSON을 증분 파싱하고 SSE 블록 이벤트로 보낸다 |
| 비동기 작업 | AI-02 | `ai_jobs` 행 생성 → 즉시 `job_id` 반환 → `after()`로 단계 실행(`prepare` → `match` → `synthesize` → `complete`) |

- Vercel 함수 한 번은 60초 안에 끝낸다. 단계마다 결과를 `ai_jobs.step_outputs`에 남기고, 실패하면 실패한 단계부터 다시 실행한다.
- 실행 중인 작업은 `heartbeat_at`을 갱신한다. heartbeat가 끊긴 작업은 Cron이 `stalled`로 정리하고, 예약된 재시도는 Cron이 집어 그 사용자 권한으로 이어 실행한다.
- 같은 입력이면 결과를 재사용한다: `input_hash = hash(기능, prompt_version, provider, model, 경력 스냅숏 해시, 공고 원문 해시, 파라미터)`.
- 모든 공급자 호출(재시도 포함)은 사용량 기록(`ai_usage_records`)에 남고, 가격표(`ai_price_tables`)로 예상 비용을 계산해 사용량 미터에 보여 준다.

| Cron | 시각 (UTC) | 하는 일 |
|------|-----------|---------|
| `/api/cron/ai-jobs` | 매일 17:00 | 멈춘 작업 정리, 예약된 재시도 실행 |
| `/api/cron/retention` | 매일 18:00 | 보유 기간이 지난 데이터 배치 파기(건수만 기록) |

---

## 6. API 키 보안 (BYOK)

사용자 키는 앱 수준 **봉투 암호화**로 보관한다.

1. 키마다 32바이트 DEK를 새로 만들고, AES-256-GCM(12바이트 nonce)으로 키를 암호화한다.
2. AAD는 `userId|provider|keyId`다. 암호문을 다른 사용자·공급자·행에 복사하면 복호화가 실패한다.
3. DEK는 DB 밖의 KEK로 래핑한다. 출시는 환경 변수 KEK로 하고, 같은 인터페이스의 클라우드 KMS 어댑터로 바꾸는 것은 출시 후 작업이다.
4. 복호화는 공급자 호출 직전에만, 작업마다, 캐시 없이 한다: `app_key_reader` → `get_provider_key_secret(ai_job_id)` → KEK 언랩 → AES-GCM 복호화. 평문과 DEK 버퍼는 사용 직후 0으로 덮는다.

- 키 행이 중간에 지워지면 `key_missing`, 작업이 더 이상 실행 중이 아니면 공급자를 부르지 않고 `stalled`로 끝낸다.
- 로그에는 작업 ID·기능·공급자·모델·토큰·지연·검증 통계만 남긴다. 프롬프트·응답 본문, 커리어 텍스트, 키(끝 4자리 제외)는 남기지 않는다.

---

## 7. 배포와 운영

| 항목 | 구성 | 결과 |
|------|------|------|
| Supabase | 운영 겸용 원격 프로젝트 1개(서울), 개발 브랜치 없음 | 마이그레이션 시험은 로컬 스택에서만 |
| 마이그레이션 | 사용자가 `supabase db push`로 반영 | 에이전트는 마이그레이션과 반영 체크리스트까지만 만든다 |
| Vercel | GitHub 연동, main 병합 = 운영 배포, 함수 `icn1` 고정 | 새 마이그레이션이 필요한 코드는 `db push` 전에 main에 가지 않는다 |
| 프리뷰 배포 | 운영 DB·KEK를 같이 씀 | 프리뷰에서 파괴적 수동 테스트 금지 |

**반영 순서**: 원격 마이그레이션 → advisors·마이그레이션 목록 확인 → Vercel 환경 변수 → main 병합 → 배포 확인.

데이터를 지우는 마이그레이션은 첫 줄에 `-- DESTRUCTIVE: <잃는 것>`을 달고, 그 손실에 대한 사용자 확인을 받은 뒤에만 원격에 반영한다. 마이그레이션 파일 이름은 기존 파일과 원격에 반영된 마지막 마이그레이션보다 뒤에 정렬되게 만든다.

---

## 8. 테스트

| 종류 | 규모 | 내용 |
|------|------|------|
| Vitest | 테스트 파일 159개 | 서비스·검증 규칙·공급자 어댑터·작업 실행기·SSE·환경 변수 |
| pgTAP | 테스트 파일 65개 | 테이블·RLS·RPC·역할 권한 |

- 테스트는 실제 공급자 API를 부르지 않는다. 녹화한 fixture와 가짜 LLM(`fake-llm.ts`)을 쓴다.
- 역할 권한(예: `app_ai_writer`가 키 테이블을 못 읽는지)은 pgTAP와 통합 테스트로 확인한다.
