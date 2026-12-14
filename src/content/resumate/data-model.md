**Data Model**

---

## 관련 문서
- [[PRD]] — 제품 요구사항과 기능 범위
- [[TRD]] — 시스템 구성·AI 파이프라인·배포
- [[AI 기능 명세]] — AI 기능별 입력·처리·출력과 검증

---

## 0. 설계 원칙

| # | 원칙 | 이유 |
|---|------|------|
| DM-1 | 모든 사용자 테이블은 `user_id → auth.users on delete cascade` | 탈퇴 시 전체 파기의 안전망 |
| DM-2 | 부모–자식은 복합 FK `(parent_id, user_id)` | 다른 사용자 행과 섞이는 것을 막는다 |
| DM-3 | 열거값은 `text + CHECK` | 값이 바뀌어도 마이그레이션이 가볍다. 예외: "내 정보" 선택 값은 참조 테이블 `profile_options` |
| DM-4 | 년-월은 `date`(1일 고정) | 정렬·기간·연도 묶음 계산 |
| DM-5 | AI 결과는 jsonb + `schema_version`, 다시 생성하면 새 행 | 이력 보존과 스키마 변경 대응 |
| DM-6 | 근거는 `evidence_links`에만, 원본은 soft reference | 원본을 지워도 결과는 남고 "원본 삭제됨"으로 표시 |
| DM-7 | 커리어와 지원 프로젝트는 테이블을 나누고 그 사이에 FK를 두지 않는다 | 커리어는 한 번 정리해 여러 지원에 재사용한다 |
| DM-8 | 지원 프로젝트 아래 데이터의 소유 키는 `application_project_id` 하나 | 지원 건을 지우면 그 아래가 한 번에 정리된다 |
| DM-9 | **커리어 데이터 쓰기는 사용자 세션에서만.** AI 작업용 DB 역할 `app_ai_writer`는 커리어를 읽기만 한다 | AI 제안은 사용자가 [반영] → "저장하기"를 눌러야 데이터가 된다 |
| DM-10 | 사용자 API 키는 앱 수준 봉투 암호화로 저장하고, 어떤 DB 역할도 원문을 볼 수 없다 | DB 사본만으로 키를 복원할 수 없게 |
| DM-11 | 활성 공급자는 1개(`profiles.active_ai_provider`) | 모든 AI 기능이 같은 공급자로 실행된다 |
| DM-12 | 저장은 페이지 단위 RPC 한 번, 기대 버전(`updated_at`)이 다르면 `stale_write`로 거부 | 다른 탭·기기에서 바뀐 값을 덮어쓰지 않게 |
| DM-13 | RAG·pgvector를 쓰지 않는다 | 사용자당 경력 데이터가 작아 매 호출에 전체를 넣는다 |

**공통 컬럼**: `id` uuid PK, `user_id`, `created_at`, `updated_at`(트리거).

**AI 결과 공통 메타**: `ai_job_id`, `schema_version`, `prompt_version`, `provider`, `model`, `model_tier`, `connection_tier`, `input_hash`, `career_snapshot_hash`, `validation_report`, `usage`. 결과 쓰기는 소유자와 실행 세대를 검사하는 RPC로만 한다.

---

## 1. ERD

```mermaid
erDiagram
  auth_users ||--|| profiles : "1:1"
  auth_users ||--o{ consents : agrees
  auth_users ||--o{ profile_job_interests : "관심 직군·직무"
  auth_users ||--o{ experiences : "커리어"
  auth_users ||--o{ educations : "커리어"
  auth_users ||--o{ projects : "커리어"
  auth_users ||--o{ skills : "커리어"
  auth_users ||--o{ application_projects : "지원 프로젝트"
  auth_users ||--o{ ai_provider_keys : "API 키 (공급자별 1)"
  auth_users ||--o{ ai_data_use_consents : "공급자 동의"
  auth_users ||--o{ ai_usage_records : "토큰 사용 기록"

  experiences |o--o{ projects : "소속 프로젝트 (STAR)"
  educations |o--o{ projects : "소속 프로젝트 (STAR)"
  projects ||--o{ project_deliverables : "산출물 (독립 프로젝트만)"
  projects ||--o{ project_skills : "사용 기술 (독립 프로젝트만)"
  skills ||--o{ project_skills : tags

  projects ||--o{ writing_chats : "STAR 대화 / 산출물 대화의 부모"
  project_deliverables |o--o{ writing_chats : "산출물 대화"
  application_projects ||--o{ writing_chats : "서류 작성 대화"
  writing_chats ||--o{ writing_chat_messages : has

  application_projects ||--|| job_descriptions : "1:1"
  application_projects ||--o{ application_stage_events : "전형 이력"
  application_projects ||--o{ insights : versions
  application_projects ||--o| application_documents : "자소서 1행"
  application_projects ||--o{ ai_jobs : scoped
  application_projects ||--o{ evidence_links : scoped

  evidence_links }o..|| experiences : "source (soft)"
  evidence_links }o..|| educations : "source (soft)"
  evidence_links }o..|| projects : "source (soft)"
  evidence_links }o..|| project_deliverables : "source (soft)"
  evidence_links }o..|| skills : "source (soft)"
```

실선은 FK, 점선은 soft reference다. 커리어에서 지원 프로젝트 방향의 FK는 없다.

---

## 2. 계정

### profiles

| 컬럼 | 설명 |
|------|------|
| `display_name` | 표시 이름 |
| `job_search_status`, `interested_company_type`, `interested_industry` | "내 정보" 선택 값. `profile_options`의 코드 키(트리거로 검증) |
| `highest_education_*` | 최종 학력(학교, 학위, 상태, 기간, 전공, 학점) |
| `active_ai_provider` | 활성 공급자. `ai_provider_keys`에 FK, 키를 지우면 null |
| `career_data_updated_at` | 커리어 데이터가 마지막으로 바뀐 시각 |
| `last_active_at` | 마지막 접속. 장기 미접속 파기 기준 |

- **"내 정보"는 AI 입력이 아니다.** 화면 표시와 서비스 안 추천에만 쓰고 프롬프트에는 넣지 않는다.
- `profile_job_interests`: 관심 직군·직무 쌍, 최대 3개. 저장할 때마다 전체를 덮어쓴다.
- `profile_options`: 선택 값 목록 참조 테이블(`category`, `code`, `parent_code`, `label`, `sort_order`, `is_active`). 저장은 코드 키, 화면은 `label`.
- `consents` / `policy_versions`: 약관·처리방침 동의 이력.

---

## 3. 커리어

### 3.1 공통 규칙

- 커리어 계층은 **경력 / 교육 → 소속 프로젝트(STAR 1개)**, 그리고 **독립 프로젝트 → 산출물**이다. 연도는 저장하지 않고 시작 연도로 묶어 보여 준다.
- `experiences`·`educations`·`projects`는 `status`(`draft` / `complete`)를 가진다. AI 팩과 데이터 최소 기준은 `complete` 행만 본다.

| 대상 | 완료 조건 |
|------|-----------|
| 경력 | 회사명 + 시작월 + (직급 또는 직책) |
| 교육 | 기관명 + 구분 + 시작월 |
| 소속 프로젝트 | 이름 + 상황 + 행동 |
| 독립 프로젝트 | 이름 + 프로젝트 내용 |

- 서술 필드는 문서형 편집기가 내보낸 **마크다운 문자열 그대로** 저장한다.

### 3.2 experiences

`company_name`, `start_month`, `end_month`(≥ 시작월), `is_current`(true면 종료월 null), `job_rank`, `job_position`, `department`, `employment_type`(`full_time` / `contract` / `freelance` / `intern` / `other`), `summary`(근무 내용, ≤ 2,000자).

### 3.3 educations

`institution_name`, `education_type`(`degree` / `course`), `program_name`, `start_month`, `end_month`, `enrollment_status`(`enrolled` / `graduated` / `completed` / `dropped_out` / `on_leave`), `description`(교육 내용).

### 3.4 projects

소속 프로젝트와 독립 프로젝트를 한 테이블에 둔다. 구분은 소속 컬럼이고, 둘 사이의 전환은 막는다.

| 컬럼 | 적용 | 설명 |
|------|------|------|
| `experience_id` / `education_id` | 소속 | 복합 FK, cascade. `num_nonnulls(experience_id, education_id) <= 1` — 둘 다 null이면 독립 프로젝트 |
| `name` | 공통 | ≤ 100자 |
| `start_month`, `end_month`, `is_current` | 공통 | 진행 중이면 종료월 비활성 |
| `project_type`, `experience_type` | 소속 | 단일 선택 분류 |
| `competencies` | 소속 | 역량, 최대 3개 |
| `situation`, `task`, `action`, `result`, `learnings` | 소속 | **STAR**(상황 / 역할 / 행동 / 결과·성과 / 배운 점), 각 ≤ 2,000자 |
| `role` | 독립 | 담당 업무, ≤ 100자 |
| `description` | 독립 | 프로젝트 내용(긴 마크다운) |
| `link_url` | 독립 | URL 1개. AI 입력에 넣지 않는다 |
| `source_writing_chat_id` | 소속 | 마지막으로 반영한 AI 작성 대화(set null) |
| `content_updated_at` | 공통 | 근거가 될 수 있는 필드가 바뀔 때만 갱신. 근거 "변경됨" 판정에 쓴다 |

- STAR는 별도 테이블이 아니라 `projects`의 컬럼이다. 프로젝트당 STAR가 하나라 별도 행의 이점이 없다.
- `learnings`(배운 점)는 사용자의 회고라 AI가 사실 근거로 쓰지 않는다.

### 3.5 project_deliverables

| 컬럼 | 설명 |
|------|------|
| `project_id` | 독립 프로젝트만(트리거로 검사), cascade |
| `title` | ≤ 100자 |
| `body` | 마크다운 본문, ≤ 20,000자 |
| `sort_order` | 프로젝트 안 순서 |

- 파일 업로드가 아니라 사용자가 직접 쓰는 글이다. **AI 근거 원본**이다.
- 상태 컬럼이 없다. 부모 독립 프로젝트가 `complete`이면 AI 팩에 들어간다. 프로젝트당 최대 50개.

### 3.6 skills / project_skills

- `skills`: `name`(≤ 50자), `normalized_name`(사용자 안에서 유일), `is_manual`. 연결이 없는 자동 태그 스킬은 자동으로 지운다.
- `project_skills`: `(project_id, skill_id)` PK. 독립 프로젝트만.

---

## 4. AI 작성 대화

### 4.1 writing_chats

AI와 대화하며 커리어 항목이나 서류를 채우는 세션이다. 대상은 정확히 하나다.

| 대상 | 키 |
|------|----|
| 소속 프로젝트의 STAR | `project_id` |
| 산출물 본문 | `project_id` + `project_deliverable_id` |
| 자기소개서 | `application_project_id` + `document_kind = 'cover_letter'` |

| 컬럼 | 설명 |
|------|------|
| `title` | 대화 기록 목록 제목. 첫 사용자 메시지 앞 30자 |
| `status` | `active` / `closed`(메시지 상한 도달 — 열람·반영만) |
| `structured_draft` | 대화별 **제안**. 반영 전에는 커리어 데이터가 아니다 |
| `message_count` | 0~40 (사용자 + AI, 시작 인사 제외) |
| `last_extracted_sequence`, `last_activity_at`, `last_applied_at` | 진행·정렬·반영 기록 |
| `return_target` | 데이터 최소 기준 미달로 열렸을 때 돌아갈 기능 |

- **제안의 출처(필드별 사용자 발화)는 `structured_draft` 안에만 둔다.** `evidence_links`에는 넣지 않는다. 데이터를 만드는 과정의 기록이지, 결과의 근거가 아니기 때문이다.
- `structured_draft`는 슬롯(STAR 필드 / 산출물 본문 / 문항)마다 제안 값, 출처, `rev`(단조 증가), `applied_at`, `review`(`ok` / `needs_review` / `accepted`)를 가진다.
- 대상 하나에 대화를 여러 개 둘 수 있다. 대화를 지워도 저장된 STAR·본문·서류는 남는다.

### 4.2 writing_chat_messages

`writing_chat_id`, `sequence`, `role`(`user` / `assistant`), `content`, `status`, `ai_job_id`. 사용자 메시지는 사용자 세션 RPC로, AI 메시지는 `app_ai_writer` RPC로만 쓴다.

### 4.3 페이지 저장 RPC

프로젝트 상세·산출물 상세·자기소개서 작성 화면의 "저장하기" 한 번이 RPC 한 번이다.

| 항목 | 규칙 |
|------|------|
| 실행 주체 | security invoker(사용자 RLS로 쓴다) |
| 만들기 / 고치기 | 대상 id가 null이면 만들기, 있으면 고치기 |
| 멱등 키 | `p_client_id` — 새 페이지를 열 때 화면이 만든 id. 같은 요청이 두 번 와도 행이 하나만 생긴다 |
| 기대 버전 | `p_expected_updated_at`이 행과 다르면 아무것도 쓰지 않고 `stale_write`(409) |
| 반영됨 기록 | `p_applied_proposals` — 커리어 값을 쓴 뒤 제안마다 "반영됨"을 기록한다. 기록 실패는 저장을 막지 않고 `skipped`로 돌려준다 |
| 로그 | 입력 값·대화 원문을 남기지 않는다 |

---

## 5. 지원 프로젝트

### 5.1 application_projects

| 컬럼 | 설명 |
|------|------|
| `name` | "{기업명} 자기소개서", 기업명이 비면 "새 자기소개서 (YYYY-MM-DD)" |
| `name_source` | `user` / `default` |
| `deadline` | 마감일(date, 선택) |
| `memo` | ≤ 2,000자 |
| `stage` | `before_apply` / `document` / `assignment` / `closed` — 지원 전 / 서류 전형 / 과제 전형 / 전형 종료 |
| `stage_outcome` | 전형 종료 결과 `passed` / `failed`. `closed`일 때만 값이 있다(null이면 "결과 미기록") |
| `stage_changed_at` | 단계 변경 시각 |
| `last_activity_at` | 목록 정렬 |

- 생성은 RPC `create_application_project`로만 한다. 생성할 때 AI를 부르지 않는다.
- `stage` 관련 컬럼은 직접 update 권한이 없고 RPC로만 바꾼다(전형 이력 누락 방지).
- 인덱스: `(user_id, stage, stage_changed_at desc)` 보드, `(user_id, created_at desc)` 목록, `(user_id, deadline)`.

### 5.2 application_stage_events

전형 단계·결과 변경 이력. 불변이다. `event_type`, `from_stage`, `to_stage`, `from_outcome`, `to_outcome`, `created_at`.

### 5.3 job_descriptions

| 컬럼 | 설명 |
|------|------|
| `application_project_id` | unique, 1:1 |
| `raw_text` | 공고 원문, 1~50,000자 |
| `raw_text_hash` | 원문 해시. 인사이트 "공고가 바뀌었어요" 판정 |
| `sentences` | `[{sid, text, start, end}]` — 저장할 때 서버가 문장 단위로 나눈 결과 |
| `raw_text_edited_at` | 마지막 수정 시각 |
| `company_name`, `position_title`, `source_url` | 사용자가 입력한 기업명·포지션, 가져온 공고 URL |

- **원문은 언제든 고칠 수 있다.** RPC `update_jd_raw_text`로만 바꾸고, 그 지원 건의 인사이트가 대기·실행 중이면 `jd_job_in_progress`로 막는다.
- 원문을 고치면 해시와 문장 목록이 함께 바뀐다. 이전 원문은 보관하지 않는다. 자소서 본문과 대화는 원문을 읽지 않으므로 영향이 없다.

### 5.4 application_documents

지원 프로젝트당 자기소개서 1행이다.

| 컬럼 | 설명 |
|------|------|
| `application_project_id` | 소유 키, cascade |
| `document_kind` | `cover_letter`. `unique (application_project_id, document_kind)` |
| `body` | `{questions: [...]}` — 문항, 글자 수 제한, 메모, 답변 제목, 본문 블록 |
| `meta` | `tone`(`concise` / `detailed`) |
| `filled_slot_count` | 답변이 채워진 문항 수 |
| `slot_count` | 문항 수(generated) |
| `first_copied_at` | 첫 복사 시각. 초안 활용률 지표 |

- 대화 밖에 정본을 둔다. 한 서류에 대화가 여러 개여도 정본이 하나이고, 대화를 지워도 본문이 남게 하기 위해서다.
- 저장은 `save_application_document`(security invoker) 한 번이다. 본문과 근거(`evidence_links`)를 같은 트랜잭션에서 쓴다. 문항 상한 5개도 이 RPC가 지킨다.

### 5.5 insights

| 컬럼 | 설명 |
|------|------|
| `application_project_id` | 소유 키 |
| `version_no`, `is_latest` | 생성할 때마다 새 버전. `is_latest`는 `ready` 행만 |
| `status` | `generating` / `ready` / `failed` |
| `match_stage_result` | 1단계 결과 — 요건별 `{match_key, requirement_text, sids, status, rationale, missing_aspect}` |
| `result` | 최종 결과 — 요건별 판정, 강점, 보완점·대응 방안, 지원 방향 |
| `raw_text_hash` | 생성에 쓴 공고 원문 해시. JD의 현재 해시와 다르면 "공고가 바뀌었어요" |
| `input_hash` | 동일 입력 재사용 판정. 현재 latest `ready` 행만 재사용한다 |

- 요건 키 `MT-n`은 그 인사이트 안에서 서버가 붙인 고정 키라 그대로 저장한다.
- latest 버전을 지우면 남은 `ready` 중 가장 큰 버전이 latest가 된다.

---

## 6. 근거 — evidence_links

| 컬럼 | 설명 |
|------|------|
| `application_project_id` | 소유 키, cascade |
| `owner_type`, `owner_id`, `item_key` | 어느 결과의 어느 항목인지(`insight`, `application_document` 등) |
| `source_type`, `source_id`, `source_field` | `experience` / `education` / `project` / `project_deliverable` / `skill` / `jd_sentence` / `user_note` |
| `quote` | 인용문 |
| `source_locator` | JD 문장 오프셋, 산출물 본문 원문 마크다운의 `{start, end}` |
| `source_label` | 저장 시점의 표시 이름("부모 › 프로젝트") |
| `source_snapshot_at` | 생성 시점. 원본의 `content_updated_at`(프로젝트) / `updated_at`(산출물)이 더 늦으면 "변경됨" |
| `source_deleted_at` | 원본 삭제 시 트리거가 채운다. 화면은 "원본 삭제됨" |

- 원본은 soft reference다. 원본을 지워도 결과는 남는다.
- `source_type = 'project'`이고 `source_field = 'learnings'`면 화면이 "배운 점" 칩으로 표시한다.
- AI 역할은 `evidence_links`에 직접 INSERT하지 않는다. 모든 근거는 결과 저장 RPC가 소유·세대를 검사한 뒤 함께 쓴다.
- 인덱스: `(owner_type, owner_id)`, `(user_id, source_type, source_id)`, `(application_project_id)`.

---

## 7. AI 작업과 사용량

### 7.1 ai_jobs

| 컬럼 | 설명 |
|------|------|
| `job_type` | `insight`, `cover_letter`, `writing_chat_turn`, `key_verification`, `writing_assist`, `chat_reply` 등 |
| `application_project_id`, `target_type`, `target_id` | 작업 대상 |
| `status` | 작업 상태(`queued`, `running` 등). 실행 중에는 heartbeat를 남긴다 |
| `provider`, `model_tier`, `connection_tier` | 실행 시작 시점의 활성 공급자·등급. 실행 중에는 바뀌지 않는다 |
| `progress` | `{stage, done, total, waiting_retry_until}` |
| `step_outputs` | 끝난 단계의 결과. 재시도 때 건너뛴다 |
| `retry_count`, `next_run_at`, `retry_wait_total_ms` | 자동 재시도 예약. 함수 안에서 기다리지 않는다 |
| `error_code`, `error_category`, `failure_cause` | 세부 오류 코드와 화면 안내용 분류(generated) |
| `quota_resets_at` | 일일 한도 초기화 시각 |
| `run_generation` | 실행 세대. 수동 재시도로 공급자가 바뀌면 올라가고, 이전 세대의 늦은 쓰기를 거부한다 |

90일이 지난 작업은 지운다(결과 행의 `ai_job_id`는 null이 된다).

### 7.2 ai_usage_records

공급자 호출 1회 = 1행. 운영자 비용 통제용이 아니라 **사용자가 자기 비용을 보는 미터**다.

`occurred_at`, `period_month`(KST 달력 월), `feature`, `job_type`, `ai_job_id`, `call_key`, `application_project_id`(지원 건을 지워도 기록은 남고 null), `provider`, `model`, `model_tier`, `connection_tier`, `input_tokens`, `cached_input_tokens`, `cache_write_tokens`, `output_tokens`, `reasoning_tokens`, `outcome`, `error_code`, `price_table_version`, `input_cost_usd`, `output_cost_usd`, `estimated_cost_usd`.

- 예상 비용은 기록 시점에 버전 관리되는 `ai_price_tables`(모델별 입력·캐시·출력 단가)로 계산한다.
- 월 집계는 RPC `get_ai_usage_summary`가 공급자 × 기능으로 돌려준다. 보관 13개월.

---

## 8. AI 연결

### 8.1 ai_provider_keys

| 컬럼 | 설명 |
|------|------|
| `provider` | `openai` / `gemini` / `anthropic`. `unique (user_id, provider)` |
| `connection_tier` | `free` / `paid` |
| `key_ciphertext`, `key_nonce`, `wrapped_dek`, `kek_id`, `encryption_version` | 암호문. **어떤 역할에도 select grant가 없다** |
| `key_last4` | 화면 표시용 끝 4자리 |
| `status` | `valid` / `invalid` / `needs_check` |
| `last_verified_at`, `last_failure_cause`, `last_failure_at` | 확인 기록 |

화면과 서버는 메타 컬럼만 담은 뷰 `ai_provider_keys_public`(security invoker)을 읽는다.

### 8.2 키 암호화와 복호화

- **봉투 암호화.** 키를 등록하면 서버가 데이터 키(DEK)를 만들어 원문을 AES-256-GCM으로 암호화하고(AAD = `user_id || provider || 키 행 id`, 행 바꿔치기 방지), DEK를 마스터 키(KEK)로 감싼다. KEK는 DB 밖에 있다(출시 = 환경 변수, 이후 KMS).
- **복호화는 작업 실행 시점에만.** 작업 실행기는 별도 DB 역할 `app_key_reader`로 `get_provider_key_secret(ai_job_id)` 하나만 부를 수 있다. 이 함수는 그 작업이 `running`이고 heartbeat가 2분 이내이며 사용자·공급자가 맞을 때만 암호문을 돌려준다.
- 서버는 복호화한 키를 그 단계의 공급자 호출에만 쓰고 버린다. 큐·작업 행·로그에 키를 싣지 않는다.

### 8.3 동의와 고지

- `ai_data_use_consents`: 공급자 × 등급별 동의(`disclosure_version`, `free_tier_acknowledged`, `agreed_at`, `withdrawn_at`).
- `ai_disclosures` / `ai_providers`: 공급자·등급별 고지 문서와 버전. 새 버전에 `requires_reconsent = true`가 있을 때만 재동의를 받는다.
- 동의를 철회하면 그 공급자·등급의 대기·실행 중 작업에 취소를 요청한다.

---

## 9. 권한 (RLS)

| 테이블 | select | insert / update / delete |
|--------|--------|--------------------------|
| 커리어(경력·교육·프로젝트·산출물·스킬) | 본인 | 사용자 세션 |
| `writing_chats`, `writing_chat_messages` | 본인 | RPC만(사용자 메시지 = 사용자 세션, AI 메시지·제안 = `app_ai_writer`) |
| `application_projects` | 본인 | 생성은 RPC, `name`·`deadline`·`memo`는 본인, 전형 단계는 RPC만 |
| `application_stage_events` | 본인 | RPC만, 수정·삭제 없음 |
| `job_descriptions` | 본인 | 생성 RPC, 원문 수정은 `update_jd_raw_text`만 |
| `application_documents` | 본인 | `save_application_document`만 |
| `insights` | 본인 | 소유·세대 검사 RPC만 |
| `evidence_links` | 본인 | 결과 저장 RPC 안에서만 |
| `ai_provider_keys` | 메타 컬럼만(뷰) | 키 RPC만 |
| `ai_usage_records` | 본인 | `app_ai_writer` insert, 수정 없음 |
| `profile_options`, `ai_price_tables`, `ai_disclosures`, `ai_providers` | 인증 사용자 | 운영자 |

**`app_ai_writer` 권한**

- 읽기: 커리어 테이블 전체, `application_projects`(메모 제외), `job_descriptions`.
- 직접 쓰기: `ai_jobs`(상태·진행), `ai_usage_records` insert.
- 그 밖의 쓰기는 모두 소유·세대를 검사하는 definer RPC로만 한다.
- AI 역할은 사용자 ID를 담은 짧은 수명의 JWT로 접속하므로 RLS의 `auth.uid()`가 그대로 작동한다.

---

## 10. 삭제·보유

### 10.1 개별 삭제

| 삭제 대상 | 함께 삭제 | 유지 |
|-----------|-----------|------|
| 경력 / 교육 | 소속 프로젝트 전부 → 그 대화 → 메시지 | — |
| 소속 프로젝트 | STAR(같은 행), 그 프로젝트의 대화 | — |
| 독립 프로젝트 | 산출물 → 산출물 대화, `project_skills` | — |
| 산출물 | 그 산출물의 대화 | 부모 프로젝트 상태 |
| AI 작성 대화 | 메시지 | 저장된 STAR·산출물·서류 본문 |
| 서류 | 서류 대화, 서류 근거 | 지원 프로젝트, 커리어 |
| 지원 프로젝트 | JD, 전형 이력, 인사이트, 서류, 서류 대화, 작업, 근거 | 커리어, 사용량 기록 |
| API 키 | 키 행(hard delete) | 기존 AI 결과·사용량 기록. 활성 공급자는 null, 동의는 철회 처리 |

- 근거의 원본이 삭제되면 트리거가 `source_deleted_at`을 채운다.
- **커리어 항목 삭제 전 영향 확인**: `get_deletion_impact`가 함께 지워질 하위 항목 수와, 그 항목을 근거로 쓴 인사이트·자소서 수를 지원 프로젝트별로 돌려준다. 사용자는 결과를 남기거나(`keep_results`, 기본) 함께 지울 수 있다(`delete_results`).

### 10.2 보유 기간

| 데이터 | 보유 |
|--------|------|
| 커리어, 지원 프로젝트, 결과, 전형 이력, 근거, 동의 이력 | 탈퇴 또는 개별 삭제까지 |
| 내 정보 | 탈퇴까지(값을 비우면 즉시 없어짐, 이력 없음) |
| AI 작성 대화, 서류 본문 | 대상 삭제·대화 삭제·탈퇴까지. 자동 삭제 없음 |
| `ai_jobs` | 90일 |
| `ai_usage_records` | 13개월 |
| API 키 | 삭제·탈퇴 즉시 hard delete. 백업 안의 암호문은 백업 보관(≤ 30일) 뒤 소멸, KEK 없이는 복원 불가 |
| `account_deletion_logs` | 3년, 비식별 |
| 장기 미접속 계정 | 마지막 접속 1년이 되기 30일 전에 안내, 1년이 지나면 탈퇴와 같은 범위로 파기 |

- 탈퇴는 RPC가 public 데이터를 명시적으로 지운 뒤 서버가 auth 사용자를 지운다. `on delete cascade`는 안전망이다.

---

## 11. 테이블 목록

- **사용자 테이블 21**: `profiles`, `consents`, `profile_job_interests`, `experiences`, `educations`, `projects`, `project_deliverables`, `skills`, `project_skills`, `writing_chats`, `writing_chat_messages`, `application_projects`, `application_stage_events`, `job_descriptions`, `insights`, `application_documents`, `evidence_links`, `ai_jobs`, `ai_usage_records`, `ai_provider_keys`, `ai_data_use_consents`
- **참조·운영 6**: `policy_versions`, `profile_options`, `ai_price_tables`, `ai_disclosures`, `ai_providers`, `account_deletion_logs`
- **뷰 1**: `ai_provider_keys_public`
- **Should 4**: `chat_threads`, `chat_messages`, `result_ratings`, `ai_suggestions`
