**Data Model**

---

## 관련 문서
- [[PRD]] — 제품 요구사항과 기능 범위
- [[TRD]] — 기술 스택·API Route·배포·보안
- [[AI 기능 명세]] — AI 기능별 입력·처리·출력

---

## 0. 설계 원칙

| # | 원칙 | 이유 |
|---|------|------|
| DM-1 | 모든 사용자 데이터는 `user_id → auth.users`로 소유를 표시하고, 전 테이블에 RLS를 건다 | 본인 데이터만 읽고 쓴다 |
| DM-2 | 열거값은 `text + CHECK` | 값이 늘어도 마이그레이션이 가볍다 |
| DM-3 | 이력서 본문은 섹션별 테이블이 아니라 jsonb 한 덩어리로 저장한다 | 항상 전체를 한 번에 읽고 한 번에 저장한다. 부분 조회 요구가 없다 |
| DM-4 | 마스터 이력서와 제출용 이력서를 나눈다 | 마스터는 계속 고치는 자산이고, 제출용은 그 회사에 낸 시점의 스냅샷이다. 마스터를 고쳐도 제출본은 그대로 남는다 |
| DM-5 | 답변의 성격은 텍스트 마커가 아니라 `kind` 컬럼으로 표시한다 | 파싱이 깨지거나 LLM이 마커를 오독하거나 화면에 노출될 일이 없다 |
| DM-6 | AI 분석·평가 결과는 jsonb로 저장한다 | 출력 구조가 [[AI 기능 명세]]의 타입을 그대로 따른다 |
| DM-7 | 사용자 API 키는 AES-256-GCM으로 암호화해 저장한다 | DB 사본만으로 키를 복원할 수 없게 |
| DM-8 | 대화는 답변이 끝날 때마다 한 번 저장한다 | 쓰기 횟수를 줄이고, 끊겨도 이어서 진행할 수 있다 |

**공통 컬럼**: `id` uuid PK, `user_id`(소유자), `created_at`. 갱신되는 테이블은 `updated_at`을 둔다.

---

## 1. ERD

```mermaid
erDiagram
  auth_users ||--o| user_profiles : "1:1"
  auth_users ||--o| user_api_settings : "BYOK 1:1"
  auth_users ||--o{ user_persona_settings : "페르소나별 지침"
  auth_users ||--o{ user_documents : "업로드 문서"
  auth_users ||--o| master_resumes : "1:1"
  auth_users ||--o{ submitted_resumes : "제출용 이력서"
  auth_users ||--o{ interview_sessions : "면접"

  submitted_resumes |o--o{ interview_sessions : "선택한 이력서"
  interview_sessions ||--o{ interview_messages : "대화"
  interview_sessions ||--o| interview_reports : "리포트 1개"
```

업로드 문서는 세션의 `resume_ids` 배열로 연결한다.

---

## 2. 사용자 설정

### 2.1 user_profiles

면접 난이도·깊이 조정에 쓰는 지원자 정보. 사용자당 1행.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `user_id` | uuid UNIQUE | 소유자 |
| `name`, `email` | text | |
| `job_category` | text | 직군 |
| `years_of_experience` | integer | 경력 연차 |
| `tech_stack`, `skills` | text[] | 기술스택, 보유 스킬 |

### 2.2 user_persona_settings

페르소나별 커스텀 지침. 면접관 시스템 프롬프트에 "사용자 추가 지침"으로 들어간다.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `persona` | text | `explorer` / `pressure` / `technical` |
| `custom_instructions` | text | 기본값 빈 문자열 |

`UNIQUE(user_id, persona)` — 페르소나마다 하나.

### 2.3 user_api_settings

BYOK 설정. 사용자당 1행.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `model` | text | 기본값 `gemini-2.5-flash` |
| `api_key_enc` | text | AES-256-GCM 암호문. 없으면 서버 기본 키를 쓴다 |

복호화는 서버에서만 하고, 평문 키는 클라이언트로 보내지 않는다.

---

## 3. 문서와 이력서

### 3.1 user_documents

업로드한 이력서·포트폴리오 PDF.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `type` | text | `resume` / `portfolio` |
| `file_url` | text | Storage 경로 `{user_id}/{document_id}` |
| `file_name` | text | 원본 파일명 |
| `parsed_text` | text | PDF에서 뽑은 원문 (최대 200,000자) |
| `normalized_text` | text | AI가 정리한 마크다운 |
| `normalize_status` | text | `pending` / `done` / `failed`, 기본 `pending` |

- 인덱스 `(user_id, normalize_status)` — 면접 시작 전 정제 상태 확인용.
- 텍스트를 뽑지 못한 PDF는 행을 만들지 않고 업로드 단계에서 거부한다.
- 삭제하면 DB 행과 Storage 파일을 함께 지운다.

### 3.2 master_resumes

사용자당 하나인 원본 이력서. 섹션마다 jsonb 컬럼 하나.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `user_id` | uuid UNIQUE | 소유자 |
| `basics` | jsonb | 기본 정보, 기본값 `{}` |
| `experiences` | jsonb | 경력 배열 |
| `projects` | jsonb | 프로젝트 배열 (설명·의사결정·성과·기여도·사용 기술) |
| `skills`, `educations`, `activities` | jsonb | 배열, 기본값 `[]` |
| `self_intro_memo` | text | 자기소개 메모. 이력서 출력물에는 넣지 않는다 |

배열의 각 항목은 고유 `id`를 갖는다. 이력서 생성 2단계가 이 ID로 항목을 고른다.

### 3.3 submitted_resumes

특정 회사에 낸 이력서의 스냅샷. 이력서 생성 파이프라인의 결과다.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `company_name`, `position`, `jd_text` | text | 지원 정보 |
| `content_json` | jsonb | 이력서 본문. 마스터 이력서와 같은 구조 + `summary` |
| `analysis_json` | jsonb | `keyword_mapping` / `highlights` / `missing_items` |

`summary`는 최상위에 두는 것이 원칙이고, 화면과 면접 컨텍스트는 최상위 → `basics` 순으로 읽는다.

---

## 4. 면접

### 4.1 interview_sessions

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `title` | text | 면접 제목 |
| `jd_text` | text | JD (선택) |
| `persona` | text | `explorer` / `pressure` / `technical` |
| `duration_minutes` | integer | 면접 시간 |
| `remaining_seconds` | integer | 이어하기용 남은 시간 |
| `resume_ids` | uuid[] | 선택한 업로드 문서 |
| `submitted_resume_id` | uuid | 선택한 제출용 이력서. 이력서를 지우면 NULL |
| `analysis_json` | jsonb | 분석 결과 (`AnalysisOutput`) |
| `adk_session_id` | uuid | 면접관 대화 세션 |
| `status` | text | `in_progress` / `completed` / `abandoned` |
| `started_at`, `ended_at` | timestamptz | |

### 4.2 interview_messages

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `session_id` | uuid | 소속 면접 |
| `role` | text | `interviewer` / `user` |
| `content` | text | 발화 원문 |
| `kind` | text | 아래 표, 기본값 `answer` |
| `depth` | integer | 꼬리질문 깊이. 본 질문은 0 |
| `question_id` | text | 분석 결과의 질문 ID. 꼬리질문은 부모 질문 ID를 잇는다 |

| kind | 저장 시점 | content | 평가 반영 |
|---|---|---|---|
| `answer` | 사용자 답변 | 답변 원문 | 정상 평가 |
| `hint_shown` | 힌트를 보고 제출 | 힌트 원문 | 각 축 최대 30점 |
| `skipped` | 건너뛰기 | 빈 문자열 | 0점, 총점 제외 |
| `interviewer` | 면접관 발화 | 발화 원문 | 평가 제외 |

평가 단계의 힌트 사용·건너뜀 판정은 이 컬럼만 본다. 화면은 `skipped` 행을 안내 문구로 바꿔 보여 준다.

### 4.3 interview_reports

면접 하나에 리포트 하나 (`session_id` UNIQUE). 다시 평가하면 덮어쓴다.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `session_id` | uuid UNIQUE | 소속 면접 |
| `total_score` | integer | 건너뜀·실패를 뺀 평균 |
| `summary` | text | 종합 평가 |
| `report_json` | jsonb | 질문별 결과 배열 + 종합 요약 |

`report_json`의 질문별 항목은 평가 결과에 답변 상태(`answered` / `hint_shown` / `skipped` / `failed`)를 더한 구조다.

---

## 5. 권한 (RLS)

| 대상 | 정책 |
|---|---|
| 사용자 설정 3종, 문서, 이력서 2종, 세션 | `auth.uid() = user_id` |
| 메시지, 리포트 | 소속 세션의 소유자일 때만 |
| Storage | 경로가 `{user_id}/`로 시작할 때만. 업로드 처리 시 서버에서도 같은 검사를 한다 |

API Route는 RLS와 별개로 요청마다 리소스 소유자를 다시 확인한다. 다른 사람의 제출용 이력서를 지우려 하면 403을 돌려준다.

---

## 6. 테이블 목록

| 영역 | 테이블 |
|---|---|
| 사용자 설정 | `user_profiles`, `user_persona_settings`, `user_api_settings` |
| 문서·이력서 | `user_documents`, `master_resumes`, `submitted_resumes` |
| 면접 | `interview_sessions`, `interview_messages`, `interview_reports` |

모두 9개, 전부 RLS 적용.
