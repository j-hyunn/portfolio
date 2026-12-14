**Data Model**

---

## 관련 문서
- [[PRD]] — 제품 요구사항과 기능 범위
- [[TRD]] — 시스템 구성·AI 파이프라인·배포
- [[AI 기능 명세]] — AI 기능별 입력·처리·출력과 검증

---

## 0. 설계 원칙과 핵심 결정

| # | 결정 | 이유 |
|---|------|------|
| DM-1 | 모든 사용자 데이터 테이블은 `user_id ... references auth.users(id) on delete cascade` | 탈퇴 시 전체 파기의 안전망.|
| DM-2 | 부모–자식은 복합 FK `(parent_id, user_id)` | 소유자 혼합 차단 |
| DM-3 | 열거값은 `text + CHECK` | 기획 중 값 변경이 잦다 |
| **DM-22** | **설정 "내 정보"의 선택 값 목록만 예외로 참조 코드 테이블 `profile_options`에 둔다**(DM-3의 `text + CHECK`를 쓰지 않는다). 저장은 안정적인 **코드 키**, 화면 문구는 코드 테이블의 `label` | ① 값이 7종 카테고리 합계 약 40개이고 **표시 문자열이 바뀔 전제**다(PRD 9.7 — "코드가 아니라 표시 문자열 + 안정적인 키로 관리"). ② 값 하나 추가·문구 수정마다 CHECK 재작성 마이그레이션이 필요해진다. ③ 관심 직군·직무는 **상하 관계**(직군 안의 직무)가 있어 CHECK로는 쌍 유효성을 검사할 수 없다. ④ 대가: 화면이 라벨을 함께 읽어야 하고(한 번의 추가 조회), 카테고리가 상수라 FK를 걸 수 없어 **검증 트리거 1개**가 필요하다(2.1.1) |
| DM-4 | 년-월은 `date`(1일 고정) | 정렬·기간·연도 묶음 계산 |
| DM-5 | AI 결과는 jsonb + `schema_version`, 재생성은 새 행 ||
| DM-6 | 근거는 `evidence_links`에만 | 삭제 시 인용문 일괄 삭제 |
| DM-7 | 근거·근거 선택은 soft reference | "원본 삭제됨" 표시 |
| DM-8 | 커리어 데이터 자동 저장은 본 테이블 `status = 'draft'` | |
| DM-9 | AI 실행은 `ai_jobs`, **토큰 사용 기록은 `ai_usage_records`**(호출 1회 = 1행, 예상 비용은 버전 관리되는 `ai_price_tables`로 기록 시점 계산). 운영자 비용 통제용 예약·차감·무료 한도는 없다 | PRD D-17 재정의, D-34 |
| **DM-16** | **사용자 API 키는 앱 수준 봉투 암호화로 저장하고, 어떤 DB 역할도 원문을 볼 수 없다.** 복호화는 작업 실행 시점 서버 메모리에서만, 실행 중인 작업에 묶인 전용 함수로만 암호문을 꺼낸다(2.11). **출시 시 KEK는 Vercel 암호화 환경 변수(`AI_KEY_KEK_BASE64`, `kek_id = 'env-v1'`)**운영자 1인이 관리하고 접근 범위 = Vercel 프로젝트 권한이다. DB 사본만으로는 여전히 복원할 수 없지만(KEK가 DB 밖), "운영자도 원문 불가·KMS 감사 로그"는 **출시 후 외부 KMS로 전환할 때** 충족한다. 전환은 `kek_id`로 DEK만 다시 감싼다(키 원문 재암호화 없음, 스키마 변경 없음). 전환 대상 후보 AWS KMS 서울 + Vercel OIDC | NFR-KEY-01~09, D-29, **, OD-L1** |
| **DM-17** | **활성 공급자 1개**(`profiles.active_ai_provider`, 키 행에 FK). 작업은 실행 시점 공급자·등급을 `ai_jobs`에 기록하고(같은 행 다시 시도는 그 시점 활성 값으로 갱신, 2.9.1 A1), 모든 AI 결과 행에 `provider`·`model`을 남긴다 | D-28, F-AI-03 |
| DM-10 | RAG·pgvector 미사용 | |
| DM-11 | 커리어 테이블과 지원 프로젝트 테이블 분리, 둘 사이는 soft reference뿐 | |
| DM-12 | 지원 프로젝트 하위 결과의 소유 키는 `application_project_id` 하나. 새 `application_documents`와 **서류 작성 대화**(`writing_chats.application_project_id`)도 같은 키를 따른다 | D-19 (a) 전제 |
| DM-13 | **커리어 데이터 쓰기는 사용자 세션에서만.** AI 작업용 DB 역할 `app_ai_writer`는 커리어 테이블을 읽기만 한다. AI 제안의 **[반영]은 화면이 폼을 채우는 동작**이라 DB를 쓰지 않고, 커리어 값은 사용자의 **"저장하기"**(사용자 세션 RPC `save_project_page` / `save_project_deliverable`, 2.5.1)만 바꾼다. "반영됨" 기록(`applied_at`)도 같은 저장 트랜잭션에서 남긴다. **서류 본문·문항 쓰기도 같은 원칙이다**[반영]은 화면이 서류 폼을 채우는 동작이고, 서류 값은 사용자의 "저장하기"(`save_application_document`, 2.5.1)만 바꾼다. `app_ai_writer`는 `application_documents`를 **읽기만** 한다(5장, AI 회신 10) | NFR-AI-05, **, ** |
| **DM-21** |기대 버전(`updated_at`)이 다르면 `stale_write`로 거부한다 |, UX DM-1·2·6·8. 섹션 단위 update로는 "반영됨 기록과 저장을 한 트랜잭션"·"다른 곳에서 바뀜" 판정을 만들 수 없다. 서류도 같다 — 자소서는 문항 **최대 5개**를 **한 번에** 저장한다(문항별 저장으로 쪼개지 않는다, UX 회신 1·PRD 요청 11) |
| **DM-14** | **커리어 계층: 경력 / 교육 > 소속 프로젝트(STAR 1개), 그리고 독립 프로젝트 > 산출물.** 정량 성과·상세 내용 단계는 없다. 연도는 저장하지 않는 보기(시작 연도에 한 번, 2.4) | PRD F-P1-03·09·15·17·18 |
| **DM-19** | **STAR는 `projects`의 컬럼이다(`project_details` 1:1 테이블로 남기지 않는다)** | ① 프로젝트당 STAR 1개라 별도 행의 이점(여러 개·순서)이 없다. ② 1:1로 남기면 완료 판정이 두 단계(자식 트리거로 부모 재계산), 근거 `source_type` 2종, 삭제 트리거·readiness 카운트·RLS·복합 FK가 그대로 남아 복잡도만 는다. 합치면 완료 판정이 행 하나의 CHECK가 된다. ④ 대가: 소속·독립 프로젝트 한쪽에서 쓰지 않는 컬럼이 생긴다 → DM-20 CHECK로 막는다. 필드 단위 "변경됨"은 `content_updated_at`(2.3)으로 보완 |
| **DM-20** | **소속 프로젝트와 독립 프로젝트는 한 테이블. 구분은 소속 컬럼(`num_nonnulls(experience_id, education_id)`), 구성은 CHECK로 강제하고 둘 사이 전환은 막는다** | 두 종류는 이름·기간·근거 경로·삭제 규칙을 공유하고, 지원 프로젝트 쪽 참조(`draft_section_sources.project_id`, 근거 `project`, `drafts.options.included_project_ids`)가 하나라 테이블을 나누면 참조가 갈라진다. 구성이 다르므로 쓰지 않는 컬럼은 CHECK로 비워 두고, 소속 ↔ 독립 전환은 거부(PRD F-P1-03 (7)) |
| **DM-15** | **AI 작성 대화의 출처(필드별 발화)는 `writing_chats.structured_draft` 안에 둔다. `evidence_links`에는 넣지 않는다** | 커리어 데이터를 만드는 과정의 기록이며, 반영 후의 근거 원본은 커리어 항목(프로젝트 STAR) 자체다(AI 명세 AI-12 동의). 반영한 STAR에는 필드 단위 출처를 남기지 않는다(MVP, UX D-11 회신). **서류 대화만 예외다**서류 본문은 커리어 데이터를 **인용한 결과물**이라 블록 근거·섹션(문항) 근거가 저장 때 `evidence_links` 행이 된다(2.8, AI 회신 14). 사실(`facts`)과 블록의 대화 출처(`source_fact_ids`·`source_body_quotes`)는 지금처럼 `structured_draft` 안에만 둔다 |
| **DM-18** | **공고 원문은 언제든 고칠 수 있다 — 그 지원 건의 인사이트 작업이 대기·실행 중일 때만 막는다. RPC `update_jd_raw_text`로만 바꾸고(2.6.1), 이미 있는 인사이트는 지우지 않고 "공고가 바뀌었어요"(`raw_text_hash` 비교)로 표시한다.** . 이전: | 요건은 없어졌고 근거 문장 ID(`jd_sentence`)·인사이트 `sids`가 원문 분할에 묶인다. 이전: 요건·근거의 문장 ID(`source_sids`, `jd_sentence`)가 원문에 묶여 있어 결과가 있으면 바꿀 수 없다. 결과가 없으면 깨질 것도 없다. |

### 공통 컬럼
`id` uuid PK / `user_id` / `created_at` / `updated_at`(트리거, 모든 근거 원본 테이블 필수). 예외는 표에 명시.

### AI 출력 공통 메타
`ai_job_id`, `schema_version`, `prompt_version`, **`provider`**, `model`, **`model_tier`**, **`connection_tier`**, `input_hash`, `career_snapshot_hash`, `validation_report`, `usage`.
- 적용 테이블: `insights`,, **`writing_chat_messages`**(assistant 행), `chat_messages`(Should). 폐기 — 두 컬럼 drop, JD에는 AI 결과 메타가 없다.
- `usage` jsonb는 결과 행 단위 합계(표시용)로 남기고, 미터의 원천은 `ai_usage_records`다.
- **결과 테이블 내부 컬럼**화면·명세에는 노출하지 않는다.
  - `ai_job_id`는 soft가 아니라 **복합 FK `(ai_job_id, user_id) → ai_jobs on delete set null (ai_job_id)`**. 다른 사용자 작업 지정을 막고, 작업 90일 정리 때 null이 된다.
  - **`run_generation`** integer: `insights`,. 이 행을 쓴 실행 세대(`ai_jobs.run_generation`, 2.9.1). 수동 재시도(같은 행 다시 시도)에서 **공급자·등급이 작업에 기록된 값과 다르면 `step_outputs`를 비우고, 그 작업이 이미 저장한 결과 행도 모두 다시 열어 새 결과로 덮어쓴다**. **같으면 이전 세대에서 실패한 행만 다시 연다.** 어느 쪽이든 늦게 도착한 이전 세대의 완료는 `stale_run`으로 버린다.
- **결과 쓰기는 소유·세대 검사 RPC로만**(5장). 결과 jsonb 안의 별칭 참조는 UUID 키로 바꿔 저장한다(`requirement_ids`, `project_id` 등, AI C-3).

---

## 1. ERD

```mermaid
erDiagram
  auth_users ||--|| profiles : "1:1"
  auth_users ||--o{ consents : agrees
  auth_users ||--o{ profile_job_interests : "관심 직군·직무 쌍"
  profile_options ||..o{ profile_job_interests : "코드 검증 (트리거, FK 아님)"
  profile_options ||..o| profiles : "내 정보 코드 검증 (트리거)"
  auth_users ||--o{ experiences : "커리어"
  auth_users ||--o{ educations : "커리어"
  auth_users ||--o{ projects : "커리어"
  auth_users ||--o{ skills : "커리어"
  auth_users ||--o{ writing_chats : "AI 작성 대화"
  auth_users ||--o{ application_projects : "지원 프로젝트"
  auth_users ||--o{ ai_usage_records : "토큰 사용 기록"
  auth_users ||--o{ ai_provider_keys : "API 키 (공급자별 1)"
  auth_users ||--o{ ai_data_use_consents : "공급자 동의"
  ai_provider_keys |o--|| profiles : "active_ai_provider (FK set null)"
  application_projects |o..o{ ai_usage_records : "set null"

  experiences |o--o{ projects : "소속 프로젝트 (cascade, STAR 1개 = 컬럼)"
  educations |o--o{ projects : "소속 프로젝트 (cascade)"
  projects ||--o{ project_deliverables : "산출물 (독립 프로젝트만)"
  projects ||--o{ project_skills : "사용 기술 (독립 프로젝트만)"
  skills ||--o{ project_skills : tags

  projects ||--o{ writing_chats : "대화 여러 개 (소속 프로젝트 = STAR 대화 / 독립 프로젝트 = 산출물 대화의 부모, cascade)"
  application_projects ||--o{ writing_chats : "서류 작성 대화"
  project_deliverables |o--o{ writing_chats : "산출물 대화"
  writing_chats ||--o{ writing_chat_messages : has
  writing_chats |o..o{ projects : "source_writing_chat_id = 마지막 반영 대화 (set null)"

  application_projects ||--|| job_descriptions : "1:1 (D-19)"
  application_projects ||--o{ application_stage_events : "전형 이력"
  application_projects ||--o{ insights : versions
  application_projects ||--o| application_documents : "자소서 정본 1행"
  application_projects ||--o{ ai_jobs : "scoped"
  application_projects ||--o{ evidence_links : "scoped"

  evidence_links }o..|| experiences : "source (soft)"
  evidence_links }o..|| educations : "source (soft)"
  evidence_links }o..|| projects : "source (soft, STAR·담당 업무·내용 필드)"
  evidence_links }o..|| project_deliverables : "source (soft, 제목·본문)"
  evidence_links }o..|| skills : "source (soft)"
```

- 실선 = FK, 점선 = soft reference 또는 set null 참조. 커리어 → 지원 프로젝트 방향 FK 없음.
- 산출물 대화는 `project_id`(부모 독립 프로젝트) + `project_deliverable_id`(대상 산출물)를 함께 가진다.
- 대화 대상이 **세 가지**다 — ① `project_deliverable_id`가 있으면 **산출물**, ② 없고 `project_id`가 있으면 **소속 프로젝트 STAR**, ③ `application_project_id`가 있으면 **서류**(**자소서뿐**`document_kind = 'cover_letter'`). `project_id`와 `application_project_id`는 **배타**이며 둘 중 정확히 하나가 채워진다(2.5). `drafts`·`draft_sections`·`draft_section_sources`는 폐기하고 서류 정본은 `application_documents` 한 행이다(2.7.3).
- `project_details`·`achievements`는 없다. STAR는 `projects`의 컬럼이다. 산출물 `project_deliverables` 신설.
- 지원 프로젝트 아래에 남는 것은 JD·요건·전형 이력·인사이트·서류·서류 대화·작업·근거다.
- : 내 정보 값은 `profiles`의 컬럼 + `profile_job_interests`(쌍 최대 3)이고, 값 목록은 참조 테이블 `profile_options`다. 코드 검증은 FK가 아니라 트리거다(2.1.1). `educations`와는 선이 없다.
- 비사용자 테이블(`policy_versions`, **`profile_options`**, `ai_price_tables`, `ai_disclosures`, `ai_providers`, `account_deletion_logs`)과 Should 테이블(`chat_threads`, `chat_messages`, `result_ratings`, `ai_suggestions`)은 생략.

---

## 2. 테이블 정의

### 2.1 계정·동의
- `profiles`: 전체 정의는 A.1. `career_data_updated_at` 트리거 대상은 **6개 테이블**(experiences, educations, projects, **project_deliverables**, skills, project_skills). **설정 "내 정보" 필드 개정은 2.1.1**(삭제 2개·신설 다수) — 새 필드는 `career_data_updated_at` 트리거 대상이 **아니다**(커리어 데이터가 아니다).
- `consents` / `policy_versions`: 전체 정의는 A.2. 국외 이전 항목에 AI 작성 대화 추가(NFR-PRV-03)는 정책 버전 갱신 → 재동의로 처리, 스키마 영향 없음. **`policy_versions.policy_type`에 `ai_data_use` 추가**(2.1.3), **선택 동의 토글 2개는 변경 없음**(2.1.4).

#### 2.1.1 설정 "내 정보" 필드

**전부 nullable·선택 입력**이고 **어떤 게이트·완료 판정에도 쓰지 않는다**(PRD F-P1-01 (4), 6장 `profile_filled` 삭제). **AI 프롬프트에 보내지 않는다**(.1.5).

**삭제하는 컬럼 (파괴적)**

| 컬럼 | 결정 | 이유 |
|------|------|------|
| `total_years_of_experience` smallint | **삭제**|연차 요건 판정은 서버 계산 `computed_total_months` 하나로 한다(6.2, AI C-1) |
| `desired_job_title` text | **삭제**| 새 화면에 자유 입력 칸이 없고 관심 직군·직무 쌍이 그 자리를 대신한다.으로 AI에도 가지 않으므로 읽기 전용으로 남길 이유도 없다 |
| `interested_industries text[]` | **단일 선택 `interested_industry text`로 교체**| 화면이 셀렉트 한 칸이다. 배열을 두고 화면에서 1개로 제한하면 "2개 들어 있는 행"을 화면이 어떻게 보일지 영구히 분기해야 한다 |

**신설·개정 컬럼** (`profiles`, 전부 null 허용)

| 컬럼 | 타입 | 제약 / 상한 | 설명 |
|------|------|-------------|------|
| `job_search_status` | text | `profile_options` 카테고리 `job_search_status`의 코드 (검증 트리거) | 구직 상태. 값 목록 PRD 9.7 (1) `[결정 필요: 값 목록]` |
| `interested_company_type` | text | 같음, 카테고리 `company_type` | 관심 기업군. PRD 9.7 (2) |
| `interested_industry` | text | 같음, 카테고리 `industry` | 관심 산업. **단일 선택**. PRD 9.7 (3) |
| `highest_education_school_name` | text | **≤ 100자** | 최종 학력 — 학교 명 |
| `highest_education_degree` | text | `profile_options` 카테고리 `degree` | 학위. PRD 9.7 (6) |
| `highest_education_status` | text | `profile_options` 카테고리 `graduation_status` | 졸업 상태. PRD 9.7 (7) |
| `highest_education_start_month` | date | 1일 고정 | 기간 시작 연월 |
| `highest_education_end_month` | date | 1일 고정, `CHECK (end IS NULL OR start IS NULL OR end >= start)` | 기간 종료 연월. 재학·휴학이면 비울 수 있다(상태와 교차 검증하지 않는다 — 졸업 상태는 자유롭게 고르는 값이다) |
| `highest_education_major` | text | **≤ 100자** | 전공 |
| `highest_education_gpa` | text | **≤ 20자**, 자유 입력 | 학점. 값 목록을 만들지 않는다(예: `3.8/4.5`, `상위 10%`) — PRD 9.7 열어 둔 점, UX 요청 1 |

- **연월 전송 형식**: 기간 두 컬럼은 API·RPC에서 **`'YYYY-MM'` 문자열**로 오가고 저장은 그 달 1일(date)이다 — 커리어 연월과 같은 관행. `save_profile_basics`는 `^[0-9]{4}-(0[1-9]|1[0-2])$`만 받고, 조회는 date를 `'YYYY-MM'`로 잘라 돌려준다.
- **최종 학력을 평면 컬럼으로 두는 이유**: 칸이 6개(**컬럼 7개**기간 한 칸이 `start_month`·`end_month` 2컬럼)로 고정이고(화면 섹션 하나), 기간 정렬 CHECK·길이 CHECK를 그대로 쓸 수 있다. jsonb로 두면 같은 6칸에 `schema_version`과 앱 검증이 따라붙는다. 반복되지 않는 단일 묶음이라 별도 테이블도 두지 않는다.
- **이름 접두사 `highest_education_`**: 커리어의 `educations`와 읽는 사람이 헷갈리지 않게 한 눈에 "설정 전용 최종 학력"으로 읽히는 접두사를 쓴다(아래 동기화 금지 규칙).
- **`educations`와의 관계**: **`profiles.highest_education_*`와 `educations`는 서로 무관한 별개 값이다**FK도, 트리거도, 백필도, 양방향 동기화도 두지 않고, 두 값이 달라도 DB·서버는 경고하지 않는다(화면 안내 문구만, UX F-P1-01a).
- **관심 직군·직무 쌍**: `profiles`에 두지 않고 **별도 테이블 `profile_job_interests`**(2.1.2).

**값 목록을 코드 테이블로 두는 결정**참조 테이블 `profile_options` (비사용자, `user_id` 없음)

| 컬럼 | 타입 | 설명 |
|------|------|------|
| `category` | text | PK 일부. CHECK in (`job_search_status`, `company_type`, `industry`, `job_family`, `job_role`, `degree`, `graduation_status`) — **카테고리 목록만 CHECK**로 고정하고 값은 행으로 둔다 |
| `code` | text | PK 일부. 안정적인 키(snake_case, 예: `employed_open_to_offers`, `startup_seed_series_a`, `it_software_platform`, `bachelor`, `graduated`). **표시 문구가 바뀌어도 코드는 바꾸지 않는다** |
| `parent_code` | text | null. **카테고리 `job_role`만** 상위 직군 코드를 가진다(`(job_family, parent_code)` 행을 가리킨다, 검증 트리거). 그 밖 카테고리는 null |
| `label` | text | 화면 표시 문구(PRD 9.7) |
| `sort_order` | integer | 화면 표시 순서 |
| `is_active` | boolean | not null default true. **행을 지우지 않고 `false`로 내린다**이미 그 값을 고른 사용자 행이 깨지지 않게. 셀렉트 목록은 `is_active`만 보이고, 비활성 값을 가진 사용자에게는 저장된 값을 계속 보여 준다 |

- PK `(category, code)`. 인덱스 `(category, sort_order)`. RLS: select 인증 사용자 전체, 쓰기 운영자만.
- **FK를 걸지 않는 이유와 대신 두는 것**: `profiles.job_search_status`가 가리키는 카테고리는 **상수**라 FK 컬럼으로 넣을 수 없다(`(category, code)` 중 category를 컬럼으로 또 저장하면 테이블이 지저분해진다). 대신 `profiles`·`profile_job_interests`의 **저장 트리거 `private.validate_profile_options()`** 하나가 각 컬럼을 해당 카테고리에서 찾고 없으면 `invalid_profile_option`(400)으로 거부한다. `is_active = false`인 코드는 **새로 고를 때만** 거부하고(앱이 목록에서 주지 않음) 이미 저장된 같은 값을 다시 저장하는 것은 통과시킨다.
- **시드**: PRD 9.7 초안 7종(구직 상태 7 · 기업군 9 · 산업 11 · 직군 8 · 직무 52 · 학위 8 · 졸업 상태 6)을 시드 마이그레이션으로 넣는다. **값 목록은 `[결정 필요]`**이므로 이 문서는 코드 키를 열거하지 않는다 — 확정된 라벨에서 `snake_case` 키를 만들고, 그 매핑 표를 시드 마이그레이션에 둔다(백엔드 후속 11.7).

**마이그레이션 방향·순서 (문서만. SQL은 쓰지 않는다)**

| 순서 | 내용 | 파괴성 |
|------|------|--------|
| ① | `profile_options` 생성 + 시드, `profile_job_interests` 생성, `profiles`에 새 컬럼 추가(전부 null 허용), 검증 트리거 | 비파괴 |
| ② | **`interested_industries` → `interested_industry` 백필**: 배열 원소가 **정확히 1개**이고 그 문자열이 새 `industry` 코드의 `label`과 **글자 그대로** 같을 때만 그 코드를 넣는다. 그 밖(0개·2개 이상·대응 없는 문자열)은 **null로 두고 사용자가 다시 고른다**임의 매핑 표를 만들어 뜻을 추측하지 않는다. 백필 결과 건수를 로그로 남긴다 | 비파괴(읽기만) |
| ③ | 읽는 코드 제거: `get_data_readiness`의 `profile_filled`(6장), 컨텍스트 팩 조회의 `profiles`(2.1.5), 서버·화면의 `desired_job_title`·`total_years_of_experience`·`interested_industries` 참조 | 코드만 |
| ④ | **`drop column total_years_of_experience, desired_job_title, interested_industries`** | **파괴적 **③ 배포가 끝난 뒤 별도 마이그레이션. 값은 복구되지 않는다(PRD·UX·AI 모두 쓰지 않기로 확정했고, 보존 요구가 없다) |

#### 2.1.2 profile_job_interests

관심 직군·직무 **쌍**을 담는다(**최대 2쌍**, D-DM-14 닫힘).

| 컬럼 | 타입 | 제약 |
|------|------|------|
| `user_id` | uuid | not null, FK `auth.users(id) on delete cascade`. **PK `(user_id, sort_order)`** |
| `sort_order` | smallint | not null, `CHECK (sort_order between 1 and 2)` — **상한을 PK·CHECK로 강제**해 트리거 없이 2쌍을 넘기지 못한다 |
| `job_family` | text | not null. `profile_options` 카테고리 `job_family`의 코드 |
| `job_role` | text | null. 카테고리 `job_role`의 코드이고 **`parent_code = job_family`**여야 한다(검증 트리거). 직군만 고르고 직무를 비워 둔 상태를 허용한다(화면에서 직군을 먼저 고른다) |
| `created_at` | timestamptz | `updated_at` 없음(쌍은 고치지 않고 전체를 다시 쓴다) |

- **`unique nulls not distinct (user_id, job_family, job_role)`**같은 쌍을 두 번 담지 않는다. Postgres unique의 기본값 `NULLS DISTINCT`로 두면 `job_role`이 null인 행끼리는 서로 다른 값으로 취급되어 **"같은 직군 + 직무 비움" 쌍 2개가 제약을 통과한다**직무를 비운 상태는 위 표에서 명시적으로 허용한 상태이므로 그대로 두면 UX S-24 ①의 "DB도 막는다"가 깨진다. 부분 unique 2개(`unique (user_id, job_family, job_role) where job_role is not null` + `unique (user_id, job_family) where job_role is null`)도 같은 결과지만 **쓰지 않는다**: `nulls not distinct`는 PG 15+ 문법이고 Supabase Postgres는 15 이상이므로 제약 하나로 끝나고, 위반 오류가 한 제약 이름으로 모여 RPC의 오류 매핑이 단순해진다.
- **중복 쌍은 RPC가 insert 전에 거부한다 — 오류 코드 `duplicate_job_interest`(400)**: 쌍 목록은 저장마다 전체 덮어쓰기이므로 **한 요청 안에 중복이 들어올 수 있다**. `save_profile_basics`가 받은 목록에서 `(job_family, job_role)` 중복(**null 직무끼리도 같은 값으로 본다**위 제약과 같은 판정)을 delete·insert 전에 찾아 `duplicate_job_interest`로 거부한다(7장 오류 목록). 제약은 동시 저장 등의 마지막 방어선이고, 제약 위반(23505)이 올라와도 **같은 코드로 변환해** 올린다(raw 23505를 화면에 올리지 않는다). 화면 문구는 UX S-24 ① 오류 표가 정한다.
- RLS: **select·insert·delete 본인(`user_id = auth.uid()`), update 없음**쌍은 고치지 않고 전체를 다시 쓴다(아래 "쌍 전체 덮어쓰기", 5장 표와 같다). AI 역할(`app_ai_writer`)에는 **권한을 주지 않는다**(2.1.5).
- **쌍 전체 덮어쓰기**: 저장 RPC가 한 트랜잭션에서 `delete … where user_id = auth.uid()` → 받은 목록을 `sort_order` 1.n으로 insert 한다. 부분 수정 API는 두지 않는다.
- **별도 테이블로 둔 이유 (jsonb를 쓰지 않는 근거)**: ① 쌍의 **상하 관계 검증**(직무가 그 직군의 것인지)을 코드 테이블 조회로 한 곳에서 할 수 있다 — jsonb면 같은 검사를 앱이 들고 있어야 한다. ② 최대 2쌍·중복 금지·순서가 **PK와 unique로** 끝난다(jsonb면 CHECK 식이 길고 읽기 어렵다). ③ "서비스 안 추천"(PRD F-P1-01 (6))이 생기면 조인·집계 대상이 된다. ④ 대가: 내 정보 조회가 2쿼리가 되고, 저장이 delete + insert다 — 섹션 단위 저장(UX)과 모양이 맞아 문제가 되지 않는다.

#### 2.1.3 AI 데이터 처리 문서의 버전 원천

약관 탭의 [전문 확인] 4개(개인정보 처리방침 · 이용 약관 · 국외 이전 약관 · **AI 데이터 처리**)가 **모두 같은 모양**(`/policies/{type}` 문서 페이지 + "버전 {version} · 시행일 {effective_at}")으로 열려야 한다.

- **결정: `policy_versions`에 `policy_type = 'ai_data_use'` 행을 더한다.** CHECK 목록을 `terms` / `privacy` / `cross_border_transfer` / **`ai_data_use`**로 늘린다(비파괴). `document_path = '/policies/ai_data_use/{version}'`, `requires_reconsent = false` 고정.
- **잠정 값과 바꾸는 법**: 법무 확인 전이라 백엔드 R13(`20261113002500`)이 **`version = '2026-11-05'`, `effective_at = 2026-11-05 00:00 KST`, `document_path = '/policies/ai_data_use/2026-11-05'`**를 잠정으로 넣었다(같은 날 시행된 `ai_disclosures v2026-11-05`·다른 세 문서와 맞춤). **— 이 값 그대로 출시**. 법무 확인 뒤 값이 달라지면 **그 행을 고치지 않고 새 버전 행을 추가한다**`policy_versions`는 버전 이력이고(과거 행 보존 관행), `requires_reconsent = false`라 새 행이 동의 게이트·재동의에 영향을 주지 않는다.
- **`ai_disclosures`를 그대로 쓰지 않는 이유**: `ai_disclosures`는 **공급자 × 등급 6행**이라 "이 문서의 버전 하나"가 없다. 6행 중 무엇을 머리글에 보일지 화면이 정해야 하고(활성 공급자가 없으면 고를 수조차 없다), 버전 문자열 모양도 다른 세 문서(`2026-11-04`)와 `ai_disclosures`(`v2026-11-05`)가 다르다. 한편 **문서 본문의 공급자별 요약은 `ai_disclosures`에서 읽는다**페이지 = `policy_versions`의 머리글 + `ai_disclosures` 6행의 공급자·등급별 사실 표(AI C-7.1).
- **동의 종류는 늘리지 않는다**: 이 문서는 **고지 문서**이고 동의는 키 연결 때 공급자별로 받는다(`ai_data_use_consents`, 2.11.5). 따라서 **`consents.consent_type`에 `ai_data_use`를 더하지 않는다**(UX가 물은 점). `policy_versions`에만 값이 는다.
- 가입 필수 동의 게이트(`get_consent_status().needs_consent`)는 `terms`·`privacy_required`만 본다 — 새 `policy_type`이 게이트를 건드리지 않는다(A.2 재동의 판정 그대로).

#### 2.1.4 선택 동의 토글 2개

- **기존 `consents`의 `service_improvement`(이용 패턴 기록 활용)·`marketing`(기능 업데이트, 소식 받기)에 그대로 붙는다.** 새 동의 종류·새 컬럼·새 테이블 없음.
- **토글 켜기** = `consents`에 **새 행 insert**(`consent_type`, `agreed = true`, `policy_version` = 그 시점 시행 중인 `privacy` 버전, `agreed_at = now()`, `withdrawn_at = null`, `user_agent_hash`).
- **토글 끄기** = 그 종류의 **가장 최근 유효 행**(`withdrawn_at is null`)에 `withdrawn_at = now()` **update**. 행을 지우지 않는다(RLS update는 선택 동의의 `withdrawn_at`만 허용, A.2 그대로).
- **현재 토글 상태** = 그 종류의 가장 최근 행이 `agreed = true AND withdrawn_at is null`이면 켜짐. 껐다 켜면 새 행이 또 쌓인다(동의 이력이 그대로 남는 것이 의도).
- **필수 동의 기록은 약관 탭에 표시하지 않는다**: 약관 탭은 문서 4종과 선택 동의 2종만 읽는다. `terms`·`privacy_required` 동의 행을 **읽는 화면 경로는 없앤다**(데이터·RLS는 그대로 두고 동의 게이트·탈퇴 요약이 계속 쓴다). 동의 이력을 사용자가 서비스 안에서 볼 길이 사라지므로 **출시 전 법무 확인 권장**(PIPA 열람). 아래는 확정 전 서술이다.

#### 2.1.5 `profiles`는 AI 입력 경로가 아니다

- **컨텍스트 팩 조립 쿼리는 `profiles`를 읽지 않는다.** 빠지는 컬럼: `desired_job_title`·`interested_industries`·`total_years_of_experience`(이 셋은 컬럼 자체가 2.1.1로 삭제·교체)·`display_name`(원래 보내지 않았고 조회에서도 뺀다).
- **`profiles`·`profile_job_interests`에 어떤 컬럼을 더하든 AI 입력과는 무관하다.** 내 정보 값(구직 상태·관심 기업군·관심 산업·관심 직군·직무·최종 학력)은 **어떤 프롬프트에도 들어가지 않는다**화면 표시와 (서비스 안) 추천에만 쓴다. 다음 사이클에 "AI에도 넣자"가 조용히 생기지 않게 **이 줄을 데이터 모델에 둔다**.
- **권한으로도 막는다**: `app_ai_writer`에게 `profiles`의 내 정보 컬럼과 `profile_job_interests` **select 권한을 주지 않는다**(5장 컬럼 단위 grant 관행). **읽는 경로와 grant 목록을 나눠 적는다**: ① **`app_ai_writer`의 `profiles` select grant = `id`·`career_data_updated_at`·`updated_at`뿐**(백엔드 R13 `20261113002700`). ② **`active_ai_provider`는 `app_ai_writer` 경로가 읽지 않는다**사용자 세션(활성 공급자 조회)과 security definer 게이트 RPC(`check_ai_run_allowed` 등)만 읽으므로 AI 역할에 grant가 필요 없다(R13 이전부터 grant가 없었다).

#### 2.1.6 개선 요청 — 테이블 없음

- 설정 "개선 요청" 탭은 **외부 폼으로 나가는 링크 하나**다. 서비스가 **내용을 받지도, 보낸 내역을 보여 주지도 않는다**.
- 따라서 **테이블·컬럼·RPC를 두지 않는다.** 폼 주소는 **설정 상수(env 또는 앱 상수)**이고 DB에 두지 않는다 — 주소 하나를 위해 참조 테이블을 만들 이유가 없고, 주소가 정해지기 전에는 화면이 "준비 중"이다(`[결정 필요]`).
- 탈퇴·삭제 정책에 영향 없음(서비스 안에 데이터가 없다).

### 2.2 커리어 — 공통 규칙

- `experiences`, `educations`, `projects`는 `status text not null default 'draft' CHECK in ('draft','complete')`. 서버(트리거)가 저장마다 다시 계산하고, 필수 필드는 `CHECK (status = 'draft' OR (필수 필드 not null))`로 강제한다(draft 행에서는 필수 컬럼 nullable). `project_deliverables`에는 `status`가 없다(아래).
- **완료 판정**

  | 대상 | complete 조건 | 판정 위치 |
  |------|---------------|-----------|
  | experiences | `company_name`, `start_month`, (`job_rank` 또는 `job_position`) | 저장 시 + CHECK (변경 없음) |
  | educations | `institution_name`, `education_type`, `start_month` | 저장 시 + CHECK (변경 없음. `education_type`은 앱이 채운다 — 2.3) |
  | **소속 프로젝트** (`experience_id` 또는 `education_id` 있음) | `name` + `situation` + `action` (공백만 있는 값은 빈 값) | 저장 시 + CHECK. **자식 의존이 없어져 CHECK 하나로 표현된다**|
  | **독립 프로젝트** (소속 없음) | `name` + `description`(프로젝트 내용) | 저장 시 + CHECK. **산출물은 완료 조건이 아니다**(PRD F-P1-17 (4)).|
  | project_deliverables | 상태 없음. `title`은 항상 필수, `body`는 빈 문자열 허용 | AI 팩 포함 여부는 부모 독립 프로젝트의 `complete`로 정한다 |

  - 분류 3종·기간·`is_current`·`role`·`link_url`·사용 기술은 완료 조건이 아니다(F-P1-19).
- **`skills.normalized_name` 규칙**: 앞뒤 공백 제거 → 연속 공백 1칸 → 소문자. 표기 차이(`React.js` / `React`)는 합치지 않는다.
- **길이 제한**: `experiences.company_name`·`job_rank`·`job_position`·`department`, `projects.name`·`role`은 DB CHECK 없이 서버 입력 검사로만 제한한다(100자). STAR 5필드·`description`·`link_url`·산출물은 아래 표의 DB CHECK.
- **마크다운 저장 형식**: STAR 5필드(`situation`·`task`·`action`·`result`·`learnings`, S-10)와 산출물 `body`(S-44)는 문서형 편집기(쓰는 즉시 서식이 보이는 Notion식 편집기)가 내보내는 **마크다운 문자열을 그대로** 저장한다 — HTML·JSON 문서 모델로 바꿔 저장하지 않는다. 컬럼·타입·CHECK 변경 없음.
  - 지원 문법: 문단(Enter = 새 문단, `\n\n`), 목록(`-`·`1.`, Tab 들여쓰기 = 중첩 목록), 제목 h1~h3(`#`~`###`), 굵게·기울임·취소선(`~~`)·인라인 코드, 코드 블록(펜스), 인용(`>`), 링크(`[글자](URL)` — 화면은 클릭으로 열지 않고 자동 링크도 만들지 않는다), 표(GFM 파이프 표). 이 밖의 문법은 편집기가 만들지 않는다(DB는 검사하지 않음 — 텍스트일 뿐).
  - 글자는 그대로 저장한다: `&`·`<`를 HTML 엔티티로 바꾸지 않고, 단어 안 `_`를 이스케이프하지 않는다. **서식으로 읽힐 기호만** `\`로 이스케이프하고, **HTML 태그 시작 `<`(뒤가 영문자·`/`·`!`·`?`)만 엔티티 `&lt;`로** 저장한다(구현 `doc-markdown-editor.tsx`, AI C-1.1 — 정규화가 `&lt;`만 `<`로 되돌림). 과거 데이터(한 줄 바꿈 `\n`으로 나눈 글, 이전 원문 입력)는 이관하지 않고 그대로 읽는다.
  - 길이 상한(STAR 2,000자·`body` 20,000자, 2.3)은 **저장되는 마크다운 문자열**(기호 포함) 기준이다. 화면 글자 수·2,000자 하드 상한도 같은 문자열을 센다.
  - AI 입력: 산출물 `body`는 이 문자열을 정규화 평문으로 바꿔 쓴다(AI C-1.1 — 취소선·인용·표·코드 포함). STAR 5필드는 원문 마크다운 그대로 들어가고, 검증(V-3·V-9c/d/e·V-9j)만 마크다운을 걷어낸 평문으로 비교한다. 근거 `evidence_links.source_locator`의 `{start, end}`는 정규화 평문이 아니라 **저장된 문자열**의 JS UTF-16 오프셋이다(2.8). 편집기가 같은 내용을 다른 기호로 다시 내보내면(예: 이스케이프) 문자열이 바뀌므로 기존 오프셋은 `content_updated_at`/`updated_at` "변경됨" 판정을 따른다(오프셋을 다시 계산하지 않음).
  - 독립 프로젝트 `description`(S-43)은 범위가 아니다(입력 방식 기존 그대로, 저장은 같은 마크다운 텍스트).
- **AI 경력 팩·데이터 최소 기준 포함 규칙**: `complete` 행만. `draft` 부모(경력·교육)의 소속 프로젝트는 `complete`여도 제외. **산출물은 부모 독립 프로젝트가 `complete`일 때만** 들어간다.
- **쓰기 주체**: 사용자 세션(RLS)만. `app_ai_writer`는 select만(5장).

### 2.3 커리어 테이블

#### experiences
`status`, `company_name`, `start_month`, `end_month`, `is_current`, `job_rank`, `job_position`, `department`, `employment_type`, `summary`(화면 "근무 내용"). 인덱스 `(user_id, start_month desc)`, `(user_id) where status = 'draft'`.

#### educations
- 설명: 학위 과정 또는 교육 과정(부트캠프·사내외 교육). 관련 기능: F-P1-14 / 요청: ux S-08·S-34 요청 1, ai C-1

| 컬럼 | 타입 | 제약 | 설명 |
|------|------|------|------|
| `status` | text | 공통 규칙 | |
| `institution_name` | text | complete 시 필수, ≤ 100자 | 학교·교육기관명. **화면 라벨 "운영 기관 *"**(추가 모달·S-34 편집 공통). 필수·완료 판정은 변경 없음. 교육 명이 비면 표시 이름으로 쓴다(아래 "교육 표시 이름") |
| `education_type` | text | complete 시 필수, CHECK in (`degree`, `course`) | 학위 과정 / 교육 과정. **화면 입력이 아니다**앱이 정한다: 새 교육 = `course`, 수정 때는 기존 값 유지(`add-career-dialog.tsx`). `degree`는 기존 데이터용으로 CHECK에 남지만 화면에서 만들 수 없다. 상세 보기에서도 숨김. 앱이 항상 채우므로 완료 판정(위 표)은 바뀌지 않는다 |
| `program_name` | text | null, ≤ 100자 | 전공·과정명. **화면 라벨 "교육 명"**(선택, 추가 모달·S-34 편집 공통, — 이전 S-34 편집 "전공/과정명", 피그마 "교육 직무" 은 대체). 비어 있지 않으면 **교육 표시 이름**이 된다 |
| `start_month` | date | complete 시 필수, 1일 고정 | |
| `end_month` | date | null, `>= start_month` | |
| `enrollment_status` | text | null, CHECK in (`enrolled`, `graduated`, `completed`, `dropped_out`, `on_leave`), `CHECK (enrollment_status <> 'enrolled' OR end_month IS NULL)` | 재학·수강 중 / 졸업 / 수료 / 중퇴 / 휴학. **화면 입력이 아니다 — 앱이 기간에서 정한다**: 진행 중 체크 → `enrolled`, 아니면 기존 값이 `enrolled`가 아닌 값(`graduated`·`completed`·`dropped_out`·`on_leave`)이면 유지, 없으면 종료 월이 있을 때 `completed`, 없으면 null. 위 `enrolled` ↔ `end_month` CHECK는 이 규칙으로 늘 지켜진다 |
| `description` | text | null, ≤ 2,000자 | 화면 "교육 내용" |

- **학점·성적 컬럼 없음**(NFR-PRV-01). 자격증.
- `unique (id, user_id)`. RLS 4개 동작 본인(사용자 세션). 인덱스 `(user_id, start_month desc)`, `(user_id) where status = 'draft'`.
- **교육 표시 이름**저장하지 않는 계산 값. 컬럼 추가 없음.
  - 규칙: 앞뒤 공백을 지운 `program_name` → 비면 앞뒤 공백을 지운 `institution_name` → 둘 다 비면 **null**(화면이 "이름 없는 교육"으로 보인다. 저장 라벨에는 이 문구를 쓰지 않는다). 공백 집합은 JS `String.prototype.trim()`과 같다(U+3000 전각 공백·탭·줄바꿈·NBSP·BOM 포함, U+0085 제외).
  - 앱: `src/server/services/career/education-name.ts` `educationDisplayName(program_name, institution_name)`.
  - DB: `private.trim_js_whitespace(text)`(위 공백 집합으로 앞뒤 trim), `private.education_display_name(p_program_name, p_institution_name)`(위 규칙, null 가능). 둘 다 immutable·`search_path = ''`, public 실행 권한 회수 — 클라이언트·`app_ai_writer`가 직접 부르지 않고 라벨 빌더·트리거 안에서만 쓴다.
  - 적용: 커리어 목록 응답 `name`(2.4), S-08 목록 행·상세 제목·메뉴/삭제 확인 라벨, S-34 제목·브레드크럼, C-23·S-10/S-43 소속 목록·브레드크럼(UX 화면 명세), **근거·출처 저장 라벨 `source_label`**(2.7·2.8).
  - 적용하지 않음: AI 모델 입력. 컨텍스트 팩은 원본 필드 `institution_name`·`program_name`을 그대로 넣고, AI-03 교육 섹션 머리글(`draft_sections.heading`)은 "운영 기관 교육 명" 형식 그대로, AI-12 `affiliation`은 기관명 그대로. `prompt_version` 변경 없음. 근거 `source_field`의 `institution_name`·`program_name`(2.8)도 그대로다.

#### projects

- 설명: 커리어의 업무 단위. **소속 프로젝트**(경력·교육 아래, STAR 1개 + 분류 3종)와 **독립 프로젝트**(소속 없음, 프로젝트 정보·내용 + 산출물·사용 기술)를 한 테이블에 두고, 어느 쪽인지는 소속 컬럼으로 정한다. 관련 기능: F-P1-03, F-P1-13, F-P1-15, F-P1-17, F-P1-19 / 요청: ux D-1~D-5·D-13·D-17, ai 1·3·4·5·10, prd 1·3·4·6·8·10

| 컬럼 | 타입 | 제약 | 적용 | 설명 |
|------|------|------|------|------|
| `status` | text | 공통 규칙 | 공통 | 완료 조건은 2.2 표 |
| `experience_id` | uuid | null, 복합 FK → `experiences on delete cascade` | 소속 | |
| `education_id` | uuid | null, 복합 FK → `educations on delete cascade` | 소속 | |
| — | — | `CHECK (num_nonnulls(experience_id, education_id) <= 1)` | | 경력 / 교육 / 없음(독립) 중 하나 |
| `name` | text | not null, 공백 아님, ≤ 100자(서버) | 공통 | 독립 프로젝트는 S-43 새 독립 프로젝트의 첫 저장 때 이름과 프로젝트 정보를 함께 받아 만든다. 소속 프로젝트는 이름 다이얼로그 없이 빈 S-10에서 첫 "저장하기"(또는 첫 AI 메시지 직전 자동 저장) 때 `save_project_page`가 만든다. 이름이 비면 화면이 저장·첫 메시지를 막는다 — **임시 이름 없음**|
| `start_month`, `end_month` | date | null, 1일 고정, `end_month >= start_month` | 공통 | |
| **`is_current`** | boolean || 공통(소속·독립) | 화면 "진행 중" 체크. 체크하면 종료월 입력 비활성(경력 `is_current`와 같은 방식). 근거 필드(`content_updated_at` 갱신 대상, 기간 근거 `period`에 포함) |
| **`project_type`** | text || 소속 | 화면 "프로젝트 종류"(카드 태그). 단일 선택 |
| **`experience_type`** | text || 소속 | 화면 "경험 유형". 단일 선택 |
| **`competencies`** | text[] || 소속 | 화면 "역량". 복수 선택 최대 3(F-P1-19). 선택 순서를 저장 |
| **`situation`** | text | 이동(← `project_details`), null, ≤ 2,000자 | 소속 | 상황 S. 마크다운 텍스트 — STAR 5필드 모두 문서형 편집기의 마크다운 문자열 그대로(2.2 "마크다운 저장 형식") |
| **`task`** | text | 이동, null, ≤ 2,000자 | 소속 | 화면 **"역할"**(Task). 이 프로젝트에서 맡은 일 |
| **`action`** | text | 이동, null, ≤ 2,000자 | 소속 | 행동 A (본인이 직접 한 일) |
| **`result`** | text | 이동, null, ≤ 2,000자 | 소속 | 화면 **"결과/성과"**. 서술만(수치도 서술 안에) |
| **`learnings`** | text | 이동, null, ≤ 2,000자 | 소속 | 화면 **"배운 점"**("회고 및 배운 점" 대체). 컬럼명은 그대로. **사용자의 회고**AI는 사실 근거로 쓰지 않음(NFR-AI-06, AI V-8) |
| `role` | text | null, ≤ 100자(서버). 필수 해제, 독립 프로젝트 전용 | 독립 | 화면 "담당 업무". 소속 프로젝트에서는 쓰지 않는다(역할은 STAR `task`) |
| **`description`** | text || 독립 | 화면 **"프로젝트 내용"**(긴 본문, 마크다운). `summary`(≤ 200자 한 줄 요약)와 다른 컬럼 |
| **`link_url`** | text || 독립 | 화면 "Link". URL 1개 (F-P1-17 (2)). AI 팩·해시에 넣지 않는다(AI C-1) |
| `source_writing_chat_id` | uuid | null, FK → `writing_chats on delete set null` | 소속 | 이 프로젝트에 **마지막으로 반영한** AI 작성 대화. `save_project_page`가 반영됨 기록에 성공한 대화로 쓴다. 이 컬럼만 바뀌는 update는 `updated_at`을 올리지 않는다(아래) |
| **`content_updated_at`** | timestamptz || 공통 | 근거가 될 수 있는 필드(`name`, 기간·`is_current`, STAR 5필드, `role`, `description`)가 바뀔 때만 트리거가 갱신. 근거 "변경됨" 판정용(2.8). 분류·`link_url`·`source_writing_chat_id`만 바뀌면 그대로 |

- 팀·배경은 STAR `situation`에 쓴다.
- **소속 / 독립 구성 CHECK**:
  ```
  CHECK (num_nonnulls(experience_id, education_id) = 1
         OR (situation IS NULL AND task IS NULL AND action IS NULL AND result IS NULL AND learnings IS NULL
             AND project_type IS NULL AND experience_type IS NULL AND competencies = '{}'
             AND source_writing_chat_id IS NULL)) -- 독립 프로젝트에는 STAR·분류·대화가 없다
  CHECK (num_nonnulls(experience_id, education_id) = 0
         OR (role IS NULL AND description IS NULL AND link_url IS NULL)) -- 소속 프로젝트에는 담당 업무·내용·Link가 없다
  CHECK (status = 'draft' OR (CASE WHEN num_nonnulls(experience_id, education_id) = 1
                                   THEN situation IS NOT NULL AND action IS NOT NULL
                                   ELSE description IS NOT NULL END))
  ```
  공백만 있는 값은 트리거 `projects_set_status`가 빈 값으로 보고 `draft`로 둔다.
- **소속 변경 규칙 (PRD F-P1-03 (7))**: 경력 ↔ 교육 사이 이동만 허용한다. 소속 ↔ 독립 전환은 update 트리거가 `project_scope_change_not_allowed`로 거부한다(구성이 달라 CHECK와도 충돌). 이동 대상 경력·교육은 같은 사용자 행(복합 FK).
- **부모 삭제 FK를 cascade로 바꾼 이유**: 경력·교육이 지워질 때 소속 프로젝트를 독립으로 남기면(set null) STAR가 있는 독립 프로젝트가 되어 위 CHECK에 걸린다. **함께 지운다 —(D-UX-22 (a))**. 삭제 확인 창에 함께 지워지는 프로젝트 수·대화를 보인다(`get_deletion_impact`의 `cascade.projects`·`cascade.writing_chats`, 4.2).
- **분류 값 목록**화면 표시명은 앱 상수, DB에는 키만:

  | 컬럼 | 키 → 표시명 |
  |------|-------------|
  | `project_type` | `new_build` 신규 구축 / `improvement` 개선·고도화 / `operation` 운영·유지보수 / `research` 분석·리서치 / `marketing` 마케팅·캠페인 / `process_improvement` 프로세스·조직 개선 / `migration` 전환·마이그레이션 / `coursework` 교육·학습 과제 / `other` 기타 |
  | `experience_type` | `impact` 성과 창출 / `problem_solving` 문제 해결 / `collaboration` 협업·갈등 조정 / `leadership` 주도·리딩 / `failure_recovery` 실패·극복 / `new_challenge` 새로운 시도 / `customer_facing` 고객·사용자 대응 |
  | `competencies` 원소 | `problem_solving` 문제 해결력 / `analysis` 분석력 / `planning` 기획력 / `execution` 실행력 / `communication` 커뮤니케이션 / `collaboration` 협업 / `leadership` 리더십 / `technical_expertise` 기술 전문성 / `customer_insight` 고객 이해 / `learning_agility` 학습 민첩성 |

  - `text + CHECK`. 값 목록이 나중에 바뀌면 CHECK만 바꾼다(로 현재 목록 확정). 같은 키(`problem_solving` 등)가 두 컬럼에 있어도 컬럼이 달라 충돌하지 않는다.
  - AI 팩에는 표시명 문자열로 넣는다(AI C-1.2). 근거 `source_field` 허용값이 아니다(2.8). `career_snapshot_hash` 포함 필드다(AI C-1).
- **기간 표시 (C-25, PRD F-P1-03 (3), 후속)**: "(N년 N개월)"은 **저장하지 않고 앱이 계산**한다(뷰 없음). 개월 수 = (끝 달 − `start_month`)의 달 수 + 1(양 끝 달 포함).
  | 상태 | 표시 | 끝 달 |
  |------|------|-------|
  | `end_month` 있음 | "YYYY.MM - YYYY.MM (N년 N개월)" | `end_month` |
  | `is_current = true` | "YYYY.MM - 현재 (N년 N개월)" | 이번 달(KST) |
  | `is_current = false`, `end_month` 없음 | "YYYY.MM -", 개월 수 없음 | — |
  | `start_month` 없음 | 기간 줄 생략 | — |
  - AI 팩의 기간 표기도 같은 규칙이다(진행 중이면 "~ 현재", 서버가 이번 달까지 계산한 개월 수는 V-5 허용 값 목록에 넣는다). 연도 묶음은 `start_month`만 쓰므로 `is_current`의 영향이 없다(2.4).
- `unique (id, user_id)`. RLS 4개 동작 본인(사용자 세션). 인덱스 `(user_id, experience_id)`, `(user_id, education_id)`, `(user_id, start_month desc)`, **`(user_id) where experience_id is null and education_id is null`**, `(user_id) where status = 'draft'`.
- **`updated_at` 규칙**: `updated_at`은 S-10 "다른 곳에서 바뀜" 판정의 기대 버전으로 쓰인다(`save_project_page`의 `p_expected_updated_at`, 2.5.1). 그래서 **`source_writing_chat_id`만 바뀌는 update에서는 올리지 않는다**패널에서 대화를 지우면 FK `set null`이 프로젝트 행을 update하는데, 이것으로 열린 페이지의 저장이 `stale_write`가 되면 안 된다. 그 밖의 컬럼(분류·`is_current`·`link_url` 포함)이 바뀌면 올린다. 근거 "변경됨" 기준은 여전히 `content_updated_at`(2.8)이다.
- **쓰기 경로**: 소속 프로젝트의 만들기·고치기(머리·STAR·소속 변경)는 S-10 페이지 저장 RPC `save_project_page`(2.5.1)로 한다. 독립 프로젝트(S-43)는 사용자 세션 insert·섹션 update(C-24). RLS 직접 쓰기는 막지 않는다(같은 CHECK·트리거가 지킨다).

#### project_deliverables
- 설명: 독립 프로젝트 아래 사용자가 직접 쓰는 산출물(제목 + 마크다운 본문), 여러 개. 파일 업로드가 아니다(Storage 없음). **AI 근거 원본**이다. 관련 기능: F-P1-18, F-P2-04, NFR-AI-01 / 요청: ux D-6, ai 6·7, prd 5

| 컬럼 | 타입 | 제약 | 설명 |
|------|------|------|------|
| `project_id` | uuid | not null, 복합 FK `(project_id, user_id)` → `projects(id, user_id) on delete cascade` | **독립 프로젝트만**(insert·update 트리거가 부모의 소속 컬럼을 보고 `deliverable_requires_standalone_project`로 거부. 프로젝트는 소속 ↔ 독립 전환이 없으므로 이 검사로 충분) |
| `title` | text | not null, 공백 아님, ≤ 100자 | 목록 한 줄. AI 명세 제안 200자 대신 화면 명세 100자 |
| `body` | text | not null default `''`, ≤ 20,000자 | 마크다운 원문 — S-44 문서형 편집기가 내보낸 마크다운 문자열 그대로(2.2 "마크다운 저장 형식", 근거 오프셋 기준 문자열). AI에는 앞부분만 들어간다(AI C-1.1: 산출물당 정규화 6,000자, 팩 전체 15,000자) |
| `sort_order` | smallint | not null, `unique (project_id, sort_order)` 지연 검사 | 새 행은 마지막(최댓값 + 1) |

- 공통 컬럼(`id`, `user_id`, `created_at`, `updated_at`). `unique (id, user_id)`. **상태 컬럼 없음**(부모 프로젝트 `complete`가 팩 포함 조건).
- 개수 상한: 프로젝트당 **50개** (PRD F-P1-18 (3) "제한 없음, 남용 방지 상한은 구현 시"). insert 트리거가 `deliverable_limit_reached`로 거부.
- RLS 4개 동작 본인(사용자 세션). `app_ai_writer` select. 인덱스 `(project_id, sort_order)`, `(user_id)`.
- 트리거: `updated_at`, `profiles.career_data_updated_at` 갱신, 근거 원본 삭제 표시(2.8). 부모 프로젝트의 `status`·`content_updated_at`은 건드리지 않는다(산출물은 완료 조건이 아님).
- 순서 변경: RPC `reorder_project_deliverables(project_id, ordered_ids uuid[])`(security invoker, 지연 unique로 한 트랜잭션) — 화면에 순서 변경 UI가 없으면 쓰지 않는다.
  - **분류 컬럼 없음**: 산출물에는 `project_type`·`experience_type`·`competencies`를 두지 않는다. 분류는 부모가 아니라 **소속 프로젝트**에만 있다(독립 프로젝트에도 없음, DM-20). 변경 없음.
  - **만들기·고치기 = `save_project_deliverable`** (S-44 "저장하기", 2.5.1): 제목 + 본문을 한 번에. 새 행은 `sort_order` 맨 뒤(기존 insert 트리거), 50개 상한(`deliverable_limit_reached`)도 같은 트리거.
  - **`unique (id, project_id, user_id)` 추가 **: 산출물 대화의 복합 FK `(project_deliverable_id, project_id, user_id)`가 참조한다(2.5). 이 FK 때문에 대화가 있는 산출물의 `project_id`는 바꿀 수 없다(화면에 이동 기능도 없음).
  - **AI 작성 대화**: 산출물마다 대화 여러 개(`writing_chats.project_deliverable_id`, 2.5). 산출물을 지우면 대화도 함께 지워진다(FK cascade, F-COM-04).
  - **`source_writing_chat_id`는 두지 않는다** (AI DA-13 선택 요청 거절): 읽는 화면이 없고(카드의 "반영됨"은 `structured_draft`에, 마지막 반영 시각은 `writing_chats.last_applied_at`에 있음), 두면 산출물 ↔ 대화 사이 FK가 양방향이 되어 대화 삭제의 `set null`이 산출물 행을 update한다. 산출물 `updated_at`은 이미 `title`·`body`가 바뀔 때만 오르므로(구현 그대로) 기대 버전으로 쓸 수 있다.

#### skills / project_skills
- **`project_skills`는 독립 프로젝트에만 단다**(화면 "사용 기술"). insert 트리거가 소속 프로젝트면 `project_skill_requires_standalone_project`로 거부. 경력·교육 안 프로젝트에는 사용 기술이 없다(PRD F-P1-05, Q- → 확정).
- `skills`는 독립 프로젝트 사용 기술의 자동완성 사전 겸 전체 스킬 목록이다. 직접 추가(`is_manual = true`)는 유지하되 화면 진입점은 S-12 (UX). 고아 태그 스킬 자동 삭제 규칙은 그대로.

### 2.4 커리어 목록 — 저장하지 않는다

- 연도는 **컬럼·테이블로 저장하지 않는다.** 화면이 읽을 때 앱에서 계산한다(뷰·RPC 없음, UX D-14 회신).
  - 목록 항목 = **경력, 교육, 독립 프로젝트**. 각 항목은 **`start_month`의 연도 밑에 한 번만** 나온다. 연도 밑에 소속 프로젝트 행은 없다(소속 프로젝트는 경력·교육 상세의 카드).
  - 같은 연도 안은 `start_month` 최신순, 같으면 `created_at` 최신순.
  - 경력·교육은 화면이 처음 저장할 때 시작월을 받는다(UX P-3). 그래도 `draft` 행에 `start_month`가 없거나, **독립 프로젝트에 시작월이 없으면 맨 아래 "연도 미정"** 묶음(PRD F-P1-09 (3)).
- 화면 응답 모양(앱 타입, DB 아님): `{ entity_type: 'experience' | 'education' | 'project', id, name, start_month }`(UX `career_list` 가정과 같음). `name` = `company_name` / **교육 표시 이름**/ `projects.name`.
- 지원 장치: 기존 `(user_id, start_month desc)` 인덱스 + 독립 프로젝트 부분 인덱스(2.3). 사용자당 수십 행이라 한 번에 읽어 메모리에서 묶는다.
- 접힘 상태·선택 항목은 URL·브라우저 저장(UX), DB 없음.

### 2.5 AI 작성 대화

#### writing_chats
- 설명: AI와 대화하며 **커리어 항목 또는 서류**를 채우는 세션. **대상은 세 가지**: ① **소속 프로젝트 1건의 STAR**(프로젝트 상세 S-10 패널, AI 명세 AI-12) ② **산출물 1건의 본문**(산출물 상세 S-44 패널, AI-13) ③ **서류 1건**(지원 프로젝트의 자소서 — 자소서 작성 화면 S-46 패널, 개정된 AI-04. **경력기술서 폐기**). 모든 대화는 대상에 묶이고, 대상마다 여러 개다. 관련 기능: F-P1-13, F-P1-18, F-P1-06, F-AP-06, **F-DOC-01·02·11** / 요청: ux D-8~D-11·DM-3~DM-9·**5**, ai 9·DA-1~DA-17·**1~12**, prd 7· 1~3·**1·6**
- **왜 자매 테이블이 아니라 확장인가**: 서류 대화는 AI-12·AI-13과 **턴 구조·추출·제안·반영·민감정보·"-음" 체·인용 되묻기·꼬리 질문 상한을 공유**하기로 결정됐다(AI C-15). 다른 테이블·다른 라우트·다른 RPC에 올리면 그 공통 규칙이 갈라진다. 그래서 컬럼 ~14개·RPC 5개·라우트 1개·SSE 계약 1벌·테스트 1벌을 복제하는 자매 테이블(`document_chats`) 안을 기각하고 **이 테이블을 늘렸다**. 유일한 실질 비용은 아래 `project_id` not null 해제다(서류는 어떤 프로젝트에도 속하지 않아 중간안이 없다). 대상을 일반화한 `(target_type, target_id)` 한 벌도 복합 FK를 걸 수 없어 기각한다(409행이 같은 이유로 배타 모양을 기각했다).

| 컬럼 | 타입 | 제약 | 설명 |
|------|------|------|------|
| `project_id` | uuid | null 허용 (아래 배타 CHECK가 "대상 정확히 하나"를 지킨다), 복합 FK → `projects on delete cascade` | 대화가 속한 프로젝트. 서류 대화는 null이다. STAR 대화 = 대상 소속 프로젝트, 산출물 대화 = 그 산출물의 부모 독립 프로젝트(목록·연쇄 삭제·소유 검사용). 프로젝트를 지우면 대화도 삭제(NFR-PRV-06) |
| **`project_deliverable_id`** | uuid || 산출물 대화의 대상 산출물. null이면 STAR 대화. FK가 "산출물은 같은 프로젝트·같은 사용자"를 보장하고, 산출물을 지우면 대화도 지워진다(F-COM-04) |
| **`application_project_id`** | uuid || 서류 대화가 속한 지원 프로젝트. 서류는 지원 프로젝트 직속이라 2단 FK가 필요 없다. 지원 프로젝트를 지우면 서류 대화도 삭제(4.1, 2.7.2 트리거와 같은 문장에서 돈다) |
| **`document_kind`** | text || 서류 종류. **값은 하나지만 컬럼은 남긴다**이관·근거·삭제 영향 쿼리를 다시 쓰지 않기 위해서다. 11.8 미배포라 기존 행이 없어 바로 1값으로 만든다. `application_project_id`와 **함께 있거나 함께 없다**(아래 CHECK). `application_documents.document_kind`·`structured_draft.target`과 같은 값이어야 한다 |
| **`title`** | text || 대화 기록 목록 제목. **첫 사용자 메시지가 들어올 때 `append_writing_chat_message`가 앞 30자(연속 공백 1칸)로 채운다**(AI 호출 없음) . null이면 화면이 "새 대화"로 보인다. 사용자 이름 바꾸기는 없다 |
| `status` | text | not null default `active`, **CHECK in (`active`, `closed`)** | 진행 중 / **상한 도달로 끝남**(열람·반영만). 아래 전이 |
| `structured_draft` | jsonb | not null default `'{}'` | 대화별 **제안**(아래 형식). 반영 전에는 커리어 데이터가 아니며 팩에 들어가지 않는다 |
| `message_count` | smallint | not null default 0, `CHECK (message_count BETWEEN 0 AND 40)` | 사용자 + AI 메시지 합계, 시작 인사 제외(A5, 변경 없음) |
| `last_extracted_sequence` | smallint | not null default 0 | 변경 없음 |
| `last_activity_at` | timestamptz | not null default now | 대화 기록 목록 정렬(최근 활동순) |
| **`last_applied_at`** | timestamptz || 이 대화의 제안을 마지막으로 반영한 시각. 반영이 저장된 시각(페이지 저장 RPC가 기록, 폼에 채운 시각이 아님) |
| `return_target` | jsonb | null, `CHECK ((project_deliverable_id IS NULL AND application_project_id IS NULL) OR return_target IS NULL)` | 그대로. 게이트에서 패널 새 대화를 열 때 저장, 복귀하면 비움. 산출물 대화와 **서류 대화는 항상 null**서류가 곧 복귀 대상이다(게이트 복귀 대상을 들고 있는 것은 게이트에서 연 **커리어** 대화뿐이다, 6장). **`feature` 새 값은 `cover_letter`뿐이다**테이블 CHECK `writing_chats_return_target_check`의 값 목록에는 `career_description`을 남기고(기존 커리어 대화 행, 자동 삭제가 없다) **`start_writing_chat`의 `p_return_target` 허용 목록에서는 뺀다 **(새로 보내면 `invalid_return_target` 400, 11.10 #8) |

- **대상 규칙**:
  - **대상은 정확히 하나**다. 판정 순서: ① `application_project_id`가 있으면 **서류**(`document_kind`가 종류) ② 없고 `project_deliverable_id`가 있으면 **산출물** ③ 그 밖은 **소속 프로젝트 STAR**.
  - **CHECK 3개**:
    1. `num_nonnulls(project_id, application_project_id) = 1` — 커리어 대상과 서류 대상은 배타이고 대상 없는 대화는 생기지 않는다.
    2. `(application_project_id is null) = (document_kind is null)` — 서류 대화에는 종류가 반드시 있고, 서류가 아니면 종류가 없다.
    3. `(project_deliverable_id is null or project_id is not null)` — 산출물 대화는 부모 프로젝트를 늘 채운다.
  - **`project_id` not null에 기대던 곳 (전부)**: `get_deletion_impact`의 `cascade.writing_chats`, `delete_career_item`, S-10·S-44 대화 목록 쿼리, 턴 파이프라인의 대상 판정, `get_account_deletion_summary` — 모두 `where project_id is not null`(또는 `where application_project_id is null`) 조건 한 줄을 더한다. 커리어 삭제 경로는 서류 대화를 만나지 않는다.
  - 판정(유지): `project_deliverable_id`가 있으면 산출물, 없으면 프로젝트. 리더가 제안한 "프로젝트 / 산출물 중 하나만 채우는 배타 CHECK" 대신 **`project_id`를 늘 채우고 산출물 열을 더하는 모양**을 골랐다. 이유: ① 기존 `project_id` not null·인덱스·턴 파이프라인·삭제 집계를 그대로 쓴다(산출물 대화도 프로젝트 단위로 연쇄 삭제된다). ② 복합 FK 하나로 "산출물이 그 프로젝트의 것"을 DB가 보장한다(배타 모양이면 산출물 → 프로젝트를 트리거로 따라가야 함). ③ 독립 프로젝트에는 STAR 대화가 없으므로 한 프로젝트의 대화는 모두 STAR 대화이거나 모두 산출물 대화다 — S-10 목록 `where project_id = ?`가 그대로 맞다.
  - **트리거 `writing_chats_check_target`**: `project_deliverable_id`가 null이면 `project_id`가 **소속 프로젝트**여야 한다(아니면 `writing_chat_requires_affiliated_project`, 코드 유지). null이 아니면 FK가 같은 프로젝트를 보장하고, 산출물은 독립 프로젝트에만 있으므로(`deliverable_requires_standalone_project`) 부모는 자동으로 독립 프로젝트다. **서류 대화(`application_project_id is not null`)는 이 소속 검사를 건너뛴다**복합 FK가 "같은 사용자의 지원 프로젝트"를 보장하고, 서류는 프로젝트에 속하지 않는다. 종류·대상 불일치(예: `document_kind`가 `structured_draft.target`과 다름)는 패치 RPC가 `invalid_patch`로 막고, 시작 RPC는 빈 초안을 대상에 맞게 만든다. 대상 열(`project_id`·`project_deliverable_id`·**`application_project_id`·`document_kind`**)은 update로 바꿀 수 없다(가드 트리거, 사용자 세션 grant 없음).
  - 독립 프로젝트 정보·내용(S-43, `projects.description`)의 대화는 여전히 없다(남는 부분, AI D-AI-16 **: (a) MVP에 없음 유지**권고 (a) 유지). 생기면 대상 키가 하나 더 필요하다.
- 프로젝트에 묶이지 않은 대화가 없어져 **90일 자동 삭제(D-DM-08)와 크론도 폐기**(3.4).
- **상태 전이**:

  | 전이 | 주체 | 조건 |
  |------|------|------|
  | `active → closed` | definer RPC(`finish_assistant_message`, 또는 실패로 닫는 턴 정리) | 사용자 메시지를 더 받을 수 없게 된 때(`message_count > 38`이고 살아 있는 턴이 없음). 마지막 응답이 40번째가 되는 정상 경로에서는 그 응답 완료 시점 |

  - 되돌리는 전이는 없다. 사용자는 `status`를 직접 바꾸지 않는다.
  - `active` 대화는 대화 기록에서 언제든 다시 열어 이어 간다. 이어서 보내면 `message_count`가 누적된다.
  - `closed` 대화는 열람·제안 수정·수락/거절·반영만 된다. 화면은 "새 대화에서 이어 하기"를 권한다(새 행).
- **`structured_draft` 형식** (AI 명세 AI-12 매핑 채택, 출처는 메시지 UUID):

```json
{
  "schema_version": 3,
  "project": {
    "start_month": { "value": "2023-03", "origin": "ai", "source_message_ids": ["uuid"], "source_quotes": ["23년 3월부터"], "review": "ok", "reviewed_at": null, "applied_at": null }
  },
  "star": {
    "action": { "value": "결제 승인 API의 병목 쿼리를 APM으로 찾아 인덱스를 재설계했다", "op": "set", "origin": "ai", "source_message_ids": ["uuid"], "source_quotes": ["…"], "review": "ok", "reviewed_at": null, "applied_at": null },
    "result": { "value": "결제 승인 실패 문의가 줄었고, 결제 승인 API 응답 시간이 1.2초에서 0.7초로 줄었음", "op": "set", "origin": "ai", "source_message_ids": ["uuid"], "source_quotes": ["…"], "review": "needs_review", "reviewed_at": null, "applied_at": null }
  },
  "classification": {
    "experience_type": { "value": "problem_solving", "origin": "ai", "source_message_ids": ["uuid"], "reason": "장애 원인을 찾아 해결한 과정이 중심이에요", "review": "ok", "reviewed_at": null, "applied_at": null },
    "competencies": { "value": ["analysis", "execution"], "origin": "ai", "source_message_ids": ["uuid"], "reason": null, "review": "ok", "reviewed_at": null, "applied_at": null }
  },
  "clarifications": [ { "kind": "actor_ambiguous", "field": "action" } ],
  "sensitive_flags_count": 0
}
```
  - 키: `project`는 `start_month`·`end_month`만(**`is_current`는 AI가 제안하지 않는다**사용자가 S-10 기간 입력(페이지 저장)에서만 정한다, R-. R-: 섹션 편집 → 페이지 저장), `star`는 `situation`·`task`·`action`·`result`·`learnings`, **`classification`은 `project_type`·`experience_type`·`competencies`**. **필드 키 = 저장 대상 `projects` 컬럼명.** 이름·소속·`role`·스킬은 제안하지 않는다(UX A-3).
  - **분류 추천**: AI가 대화 내용을 바탕으로 분류를 **추천**하고, 사용자가 반영해야 저장된다. 분류는 사실 근거가 아니다(AI C-1.2).
    - 필드 객체: `value`(`project_type`·`experience_type` = 키 문자열 1개, `competencies` = 키 배열 1~3개, 중복 없음), `origin`(`ai` / `user_edit`), `source_message_ids`(선택 — 판단의 실마리가 된 사용자 발화, 비어도 됨), **`reason`**(text null, ≤ 200자 — 추천 이유 한 줄, 카드에 표시, R-), `review` = `ok`(V-9e 대상 아님, `needs_review` 없음), `reviewed_at`, `applied_at`. **`op`는 두지 않는다**(채우기 하나뿐). `source_quotes`는 두지 않는다. AI 출력 키는 `classification_suggestions`(AI 명세), 저장 경로는 `structured_draft.classification.{…}`.
    - **값 검증**(AI V-9i의 DB 방어): `apply_structured_draft_patch`가 CHECK 값 목록 밖의 키를 **버린다**(`competencies`는 원소 단위로 걸러 내고 앞 3개까지). 남는 값이 없으면 그 필드 패치를 거부한다.
    - **빈 값만 추천**: AI는 프로젝트 값이 비어 있는 분류만 추천한다 — `project_type`/`experience_type`은 null일 때, `competencies`는 **사용자가 하나도 고르지 않았을 때**(`'{}'`)만. 바꾸기 제안은 없다. "비어 있음"은 **`form_snapshot` 기준으로 서버 앱 계층이 판정**한다. DB는 저장 전 폼을 모르므로 `apply_structured_draft_patch`는 DB 값이 있다는 이유로 분류 패치를 **거부하지 않는다**. AI 추천 규칙(빈 분류만, V-9i)은 그대로지만, **화면 분류 추천 행의 [반영]은 사용자가 이미 고른 분류도 추천 값으로 바꾼다**(행 [반영]에서는 `classification_already_set` 건너뜀 없음 — 사용자가 그 행을 보고 고른 동작이므로). 확인 줄 [반영 (n)]·[모두 반영]은 지금처럼 **빈 분류만** 채운다. 저장 때 반영됨 기록은 `rev` 기준이라(2.5.1) DB·RPC 변경이 없다.
    - **[무시]**: 분류 추천 행마다 [무시]. 화면은 사용자 세션 `apply_structured_draft_patch`로 그 슬롯에 **사용자 패치 `set` value null**을 보낸다 — 슬롯은 지우지 않고 빈 객체(`value` null, `review = 'ok'`, `reviewed_at = now()`, `applied_at` null, `rev` + 1)로 남는다(구현 `20261113000300` 기준). **이 빈 객체는 `origin = 'ai'`로 저장되어 보호되지 않는다**(AI 패치 보호 조건 `user_edit`/`accepted`에 해당 없음) → 다음 턴에 AI가 같은 분류를 다시 추천할 수 있다. 지금은 화면이 **대화별 브라우저 저장소**(`localStorage`, 키 = 대화 id)에 무시한 필드를 기억해 다시 보이지 않는다(다른 기기·시크릿 창·저장소 차단에서는 잊힘). 무시한 분류가 서버에서 다시 추천되지 않게 하는 "무시됨" 표식 또는 V-9i 규칙은 **후속(미구현, 11.5)** 방식 후보는 11.5.
  - **`rev`**: 정수, 1부터. **필드 키(슬롯) 단위로 단조 증가**한다 — `apply_structured_draft_patch`가 그 슬롯의 `value`를 바꿀 때마다(AI 패치, 사용자 직접 수정, 거절로 값 비움) +1, 슬롯을 **새 필드 객체로 바꿀 때도 이전 `rev` + 1**(1로 되돌리지 않는다 — 되돌리면 저장 때 보낸 옛 `rev`가 새 객체와 우연히 같아질 수 있음). `review`만 바뀌는 수락(`needs_review → accepted`)은 `rev`를 올리지 않는다. 화면은 [반영]으로 폼에 채운 시점의 `rev`를 기억해 저장 때 보낸다(2.5.1). `schema_version`은 3 그대로 두고, `rev`가 없는 기존 필드 객체는 1로 읽는다(마이그레이션이 채워도 됨).
  - 화면이 "기존 값 + 덧붙일 문장 강조"를 그릴 때: `op = 'append'`면 `value` 전체가 강조 부분이다. 현재 값은 `projects`에서 읽는다(UX A-3 회신). 값이 있는 필드의 `op = 'set'`은 "기존 내용과 합친 제안" — 화면이 폼 현재 값과 `value`를 비교해 보여 준다(UX S-10). 저장 모양은 같다(`schema_version` 3 유지).
  - **채운 뒤 들어온 AI 패치**: 서버 앱 계층이 "미반영 필드 객체의 `value`가 이번 턴 `form_snapshot`의 같은 필드에 (정규화 부분 문자열로) 이미 있다"고 판단하면 패치에 **`new_object: true`**를 단다. RPC는 그 슬롯을 **새 필드 객체로 바꾸고**(이전 객체는 버림, `rev` + 1) 이어 붙이지 않는다 — 이미 폼에 채운 문장이 카드에 다시 나와 두 번 채워지는 경로를 막는다. **같은 슬롯에 미반영 객체를 여러 개 두는 모양(배열·`star_prev`)은 두지 않는다**: 이전 객체의 내용은 이미 폼에 있고, 저장하면 그 반영 기록만 `proposal_changed`로 건너뛴다(저장은 성공, 데이터 손실 없음). `new_object`는 `app_ai_writer` 패치에서만 받는다. `new_object: true`는 보호 필드(`origin = 'user_edit'`·`review = 'accepted'` 미반영)도 새 객체로 바꾼다 — 서버가 "그 값이 이미 폼에 있다"고 판정할 때만 다는 표시라 내용 손실이 없다.
  - `schema_version = 1` 행은 마이그레이션 때 비운다(`'{}'`) — 11장.
  - 민감정보로 걸러진 내용은 저장하지 않는다(개수만, NFR-PRV-05).
- **메시지 상한 규칙**: A5 그대로(시작 인사 제외 40, 사용자 메시지는 `message_count ≤ 38`일 때만). 상한에 닿으면 위 전이로 `closed`.
- **`structured_draft`는 RPC로만 바꾼다**`apply_structured_draft_patch(writing_chat_id, patch jsonb)`:
  - 공통: 행 잠금. **AI 패치는 `status = 'active'`만**, 사용자 패치는 `active`·`closed` 모두 (닫힌 대화도 검토·반영은 되므로).
  - AI 패치 규칙: `origin = 'user_edit'`이거나 `review = 'accepted'`이고 아직 반영 안 된 필드는 덮어쓰지 않는다. **`applied_at`이 있는 필드에 들어온 패치는 새 필드 객체로 바꾼다**(반영된 내용은 이미 프로젝트에 있으므로). 같은 필드의 미반영 제안이 있으면 `set`은 교체, `append`(과거)는 이어 붙인다(AI-12 매핑).
  - V-9h: "이미 값이 있음"의 정본 판정은 서버 앱 계층이 이번 턴 `form_snapshot`(없으면 DB 값)으로 한다(AI 명세 AI-12 V-9h). DB RPC는 저장 전 편집을 모르므로 거부하지 않는다. (AI, R8 새 마이그레이션 — 비파괴, RPC 교체): AI 패치(`app_ai_writer`)의 `set`은 DB 값이 있는 STAR 필드에도 그대로 `set`으로 받아 미반영 제안을 교체한다(낮춤 없음, `new_object` 규칙 유지). `append`는 과거 초안 호환으로 계속 받아 이어 붙인다(빈 필드의 `append`는 `set`으로 보는 규칙은 그대로). 그 밖의 사용자 편집 op 판정은 기존 규칙 그대로. 기간·분류의 "비어 있을 때만"도 DB에서는 검사하지 않는다. 최종 안전장치는 서버 V-9j(기존 사실 보존 → `needs_review`)와 화면 채우기 규칙(`set` = 교체 + 비교·되돌리기, 기간은 빈 칸만, 분류는 확인 줄 일괄 반영만 빈 칸만이고 행 [반영]은 덮어씀)이다. `project.is_current` 패치는 계속 거부한다. 값 검증(STAR ≤ 2,000자, 기간 `YYYY-MM`, 분류 CHECK 목록 밖 키 버림)은 그대로.
  - 사용자 패치 규칙: 값 수정(→ `origin = 'user_edit'`, `review = 'ok'`, `op` 유지 — 화면은 STAR 제안의 값 수정 패치를 더 보내지 않는다. 경로는 과거 객체 호환·분류 [무시]를 위해 남긴다), **값 비우기**(`set` null — 슬롯은 `origin = 'ai'`인 빈 객체로 남고 `rev` + 1, 보호되지 않음. 분류 [무시]가 쓴다. 슬롯을 지우지 않는 이유는 지우면 다음 객체의 `rev`가 1로 돌아가기 때문 — R5-DB-3 확정), `needs_review` → `accepted` / 거절(값 비움 + `ok`). **반영된 필드(`applied_at` 있음)는 사용자 패치도 거부**(`field_already_applied`) — 반영 뒤 고치기는 왼쪽 STAR 입력란에서(페이지 저장. R-).
- **대상별 패치 범위**: STAR 대화에는 `project`·`star`·`classification`·`clarifications`·`sensitive_flags_count`만, 산출물 대화에는 아래 산출물 모양의 키만, **서류 대화에는 2.5.0 서류 모양의 키만**(`facts`·`document.questions[]`··`document.question_edit_proposal`·`meta.tone_requested`·`clarifications`·`sensitive_flags_count`·`draft_count`) 받는다. 다른 대상의 키가 오면 `invalid_patch`(400). `target`과 대화의 `document_kind`가 어긋나도 `invalid_patch`.

- `usage_event_id` 없음(D-34). 대화의 토큰 사용은 `ai_usage_records.ai_job_id` → `ai_jobs`(`writing_chat_turn`, `target_id` = 대화)로 찾는다.
- **대화 시작 RPC**
  - **STAR 대화 `start_writing_chat(p_project_id uuid, p_return_target jsonb default null, p_form_snapshot jsonb default null)`**: 그대로 + `p_form_snapshot`(선택). 대상은 **이미 있는** 소속 프로젝트뿐이다. 시작 인사 4종(STAR 비어 있음 / 일부 / 다 채워짐 / 게이트 진입) 분기를 `p_form_snapshot.star`가 있으면 그 값으로, 없으면 DB 값으로 고른다. 스냅숏은 **저장하지 않는다**.
  - **산출물 대화 `start_deliverable_writing_chat(p_project_deliverable_id uuid, p_form_snapshot jsonb default null)`** (신설): 산출물 소유 확인 → `writing_chats` insert(`project_id` = 산출물의 부모, `project_deliverable_id`, `return_target` null, 빈 산출물 모양 `{schema_version: 1, target: 'project_deliverable', writing_kind: null, facts: [], deliverable: {}, clarifications: [], sensitive_flags_count: 0, draft_count: 0}`) + 고정 시작 인사 3종(본문 비고 종류 모름 / 제목으로 종류 짐작 / 본문 있음 — 본문 유무는 `p_form_snapshot.body` 우선, AI-13) + 민감정보 안내 줄(+ 무료 등급 안내). 제목 키워드로 짐작한 `writing_kind`를 빈 초안에 미리 넣는다(키워드는 아래).
  - **서류 대화 `start_document_writing_chat(p_application_project_id uuid, p_document_kind text, p_form_snapshot jsonb default null)`**: 지원 프로젝트 소유 확인(없거나 남의 것이면 `application_project_not_found` 404) → `writing_chats` insert(`project_id` null, `application_project_id`, `document_kind`, `return_target` **null 고정**, 빈 서류 모양 `{schema_version: 1, target: <document_kind>, facts: [], document: {}, meta: {}, clarifications: [], sensitive_flags_count: 0, draft_count: 0}`) + 고정 시작 인사 **3종**(본문 없음 / 일부 채워짐 / 전부 채워짐 — **삭제 **: 대화는 원문을 읽지 않고 추출 상태도 없다. 인사이트 상태 줄(없음 / 만드는 중 / 공고·경력 변경 뒤 — UX F-UX-2)은 **화면이 인사이트 조회로 그리는 고정 문구**이고 시작 인사 메시지에 저장하지 않는다. `private.writing_chat_document_greeting`의 `p_requirements_ready` 인자·분기 삭제 — AI 회신 12·UX AI-8) + 민감정보 안내 줄(+ 무료 등급 안내). 본문 유무는 `p_form_snapshot` 우선, 없으면 `application_documents.body`. **`p_return_target` 인자는 두지 않는다**서류가 곧 복귀 대상이고 위 `return_target` CHECK가 null을 강제한다. 반환은 다른 두 시작 RPC와 같이 **`uuid`**(새 `writing_chat_id`)이고 인사는 `writing_chat_messages`의 `sequence = 1`로 저장된다. 서류 정본 행이 아직 없어도 대화는 열 수 있다(첫 저장 때 행이 생긴다, 2.5.1). **`p_document_kind`는 `cover_letter`만 받는다**(그 밖은 `invalid_fields` 400). 인자는 시그니처를 유지하려고 남긴다.
  - 셋 다 security definer + 소유 검사, `authenticated`만 execute, 활성 키 확인만. **반환은 `uuid`(새 `writing_chat_id`) 하나**다. 시작 인사는 **`writing_chat_messages`의 `sequence = 1`** 메시지로 저장되고, 화면은 대화를 다시 읽어 그 메시지를 보인다.
  - 대상 없음 코드: `start_writing_chat` = `project_not_found`, `start_deliverable_writing_chat` = `project_deliverable_not_found`(둘 다 404). `p_form_snapshot` 모양·길이 오류 = `invalid_form_snapshot`(400). 산출물 종류 짐작은 제목의 서버 상수 키워드로 이 순서의 첫 일치: 회고/retrospective/retro → `retrospective`, 설계/아키텍처/architecture/design doc → `design_doc`, 기획/planning → `planning_summary`, 발표/presentation/keynote → `presentation`(대소문자 무시). 시작 인사 슬롯 1 질문 문구는 DB 상수다(최종 문구 원천은 UX — 바뀌면 RPC 교체).
  - **"새 대상"을 받아 행까지 만드는 모양(AI 제안 `p_target = {kind: 'new_project' | 'new_project_deliverable', …}`)은 두지 않는다.** 리더 정렬 2(UX D-UX-25 (a))에 따라 첫 AI 메시지는 **먼저 페이지를 저장해 행을 만든다**행 생성은 페이지 저장 RPC 하나로만 일어나고, 시작 RPC는 있는 행에 대화만 붙인다. 첫 메시지 순서는 7장.
- **쓰기 주체 요약**: 대화 시작(`start_writing_chat` / `start_deliverable_writing_chat` / **`start_document_writing_chat`**), 사용자 메시지 추가(+ `title` 채움), assistant 메시지 시작·완료(+ `closed` 전이), 정리 완료 표시, `message_count`·`last_activity_at`은 **소유 검사 security definer RPC**로만. 사용자 세션 직접 update는 **`return_target`만**. `structured_draft`는 `apply_structured_draft_patch`와 **페이지 저장 RPC의 내부 헬퍼 `private.wc_mark_proposal_applied`**(`applied_at`·`applied_mode`·`applied_rev`, 2.5.1)만.: `save_writing_chat`, `hand_off_writing_chat`, `set_writing_chat_affiliation`, `purge_unlinked_writing_chats`, **`apply_writing_chat_proposal`**. **서류 결과 RPC 일괄**: `begin`/`complete`/`fail_career_description`, `begin`/`complete`/`fail_cover_letter`, 자소서 문항 사용자 RPC(`20261102000300_s7_cover_letter_user_rpcs` 전부 — 문구·글자 수·메모·근거 선택·편집본 저장), `ai_jobs_release_drafts`, `private.draft_source_label`·`draft_source_parent_name`·`draft_sources_mark_project_deleted`·`draft_sources_mark_education_deleted`·`backfill_education_display_labels`(`private.education_display_name`·`trim_js_whitespace`는 남긴다). 폐기 시점은 **11.8 배포 4단계(가드 + drop, 코드 배포 뒤)**.
- RLS: select/delete 본인. insert·update는 위 RPC와 `return_target`만. `service_role`은 select·delete(탈퇴).
- 프로젝트·산출물**·서류**당 대화 개수 상한은 두지 않는다.
- **메시지 상한·상태**: 산출물 대화**와 서류 대화**도 같은 규칙이다 — 시작 인사 제외 40(`message_count`, A5), 초안 턴의 고정 문구 AI 메시지도 센다(AI DA-17), `active → closed`만. `closed` 대화는 열람·초안 [빼기]·반영(폼 채우기)·저장 때 반영됨 기록이 된다.
  - **자소서 5문항에도 상한 40을 올리지 않는다**: 초안 제안이 한 턴 최대 3문항이라 **5문항은 초안 턴 2회(메시지 4개)로 한 바퀴가 돌고 남은 36개가** 질문·보강이다. 모자라면 사용자가 **"+ 새 대화"로 이어 간다****정본이 대화 밖(`application_documents`)이라 본문·문항이 끊기지 않는다**. 상한 변경은 평가 세트 실측 뒤로 미룬다.

#### writing_chat_messages

| 컬럼 | 타입 | 제약 | 설명 |
|------|------|------|------|
| `writing_chat_id` | uuid | 복합 FK → `writing_chats on delete cascade` | |
| `sequence` | smallint | not null, `unique (writing_chat_id, sequence)` | 화면 "내 답변 #n"은 사용자 메시지만 다시 번호 매김 |
| `role` | text | not null, CHECK in (`user`, `assistant`) | |
| `content` | text | not null, ≤ 4,000자 | |
| `status` | text | not null default `done`, CHECK in (`streaming`, `done`, `failed`) — **CHECK 그대로, `canceled` 값 추가 안 함** | AI 응답 실패 턴 "다시 보내기". **사용자 중단과 실패의 구분은 메시지 상태가 아니라 연결된 작업으로 한다(지금 구현)**: 중단된 턴 = assistant 행 `status = 'failed'` + `ai_job_id`의 `ai_jobs.status = 'canceled'`(`error_code = 'canceled'`, `turn.ts` close) → 화면 "답을 받지 못한 메시지 · 다시 보내기"(실패 표시 없음). 그 밖의 `failed`(작업 `failed`) = 실패한 턴(C-20, 원인 = 작업 `error_code`). 읽기는 `writing-chat-view.ts`처럼 메시지 ↔ 작업을 함께 읽어 판정 |
| `ai_job_id` | uuid | null (soft) | assistant 메시지를 만든 턴 작업. 시작 인사(고정 문구)는 null — 메시지 상한에서 빠지는 행(A5) |

- 공통 컬럼 중 `updated_at`은 streaming → done 전환에만 쓰인다.
- RLS: select 본인. user 메시지 insert는 RPC `append_writing_chat_message`(security definer + 소유 검사, 상한 검사 + `message_count` 증가 + **첫 사용자 메시지면 `title` 채움**을 한 트랜잭션). **`closed` 대화에는 `writing_chat_closed`로 거부**. assistant 메시지 insert/update는 `app_ai_writer`가 부르는 definer RPC(`begin_assistant_message` / `finish_assistant_message`). 직접 insert/update·개별 delete 없음(대화 삭제로만).
- 시작 인사 문구: 모드별 2종 → **STAR 상태별 4종(비어 있음 / 일부 / 다 채워짐 / 게이트 진입) + 무료 등급이면 서비스 개선 사용 안내 1문장**(AI 명세 AI-12 초안, 최종 문구 UX). 고정 상수이며 `ai_job_id` null.

### 2.5.1 페이지 저장 RPC

> 만들기와 고치기를 같은 RPC로 하고, 화면이 이번 방문에서 [반영]으로 폼에 채운 제안의 **"반영됨" 기록을 같은 트랜잭션에서** 남긴다. 요청: AI DA-3~DA-7, UX DM-1~DM-3·DM-6·DM-8, PRD 요청 2·3.

**공통 규칙**

| 항목 | 규칙 |
|------|------|
| 실행 주체 | **security invoker**(커리어·**서류** 쓰기는 사용자 RLS), `authenticated`만 execute. 반영됨 기록은 내부 definer 헬퍼 `private.wc_mark_proposal_applied`(외부 execute 없음). **서류 근거 쓰기도 내부 definer 헬퍼 `private.doc_replace_slot_evidence`**(외부 execute 없음 — 사용자 세션에 `evidence_links` 직접 insert grant를 주지 않는다, 2.8·5장). **키·동의·활성 공급자를 보지 않는다**(AI 호출 없음 — 키가 없거나 무효여도 저장·반영됨 기록 가능) |
| 만들기 / 고치기 | 대상 id 인자가 null이면 만들기, 있으면 고치기. 고치기 대상이 없거나 남의 행이면 `not_found`(404) |
| **멱등 키 `p_client_id`** | 두 RPC 모두 마지막 인자 **`p_client_id uuid default null`**. 화면이 새 페이지(행 없는 S-10·S-44)를 열 때 만든 id(`crypto.randomUUID()`)를 첫 저장 성공까지 **같은 값으로** 보낸다. **만들기 요청(대상 id 인자 null)에서만 쓴다**: ① 값이 있고 **같은 사용자의 같은 id 행이 이미 있으면** 새로 만들지 않고 그 행을 대상으로 고치기 규칙을 그대로 적용한다(기대 버전은 만들기 요청이라 null — 덮어씀. 값이 같으면 R5-DB-11대로 update 없음) → 응답 유실 뒤 다시 저장해도 행은 1개다. ② 없으면 **그 id로 insert**한다(행 id = `p_client_id`, 화면 URL도 이 id). ③ null이면 지금처럼 서버가 id를 만든다(이전 호출부 호환). 고치기 요청(대상 id 인자 있음)에서는 무시한다. 찾은 행이 이 RPC의 대상 모양이 아니면 고치기와 같은 코드(`save_project_page` = 독립 프로젝트면 `project_not_affiliated`, `save_project_deliverable` = `p_project_id`가 그 산출물의 부모와 다르면 `not_found`). 다른 사용자 행과 id가 겹치면(사실상 없음) PK 충돌을 `not_found`(404)로 돌려준다(남의 행 존재를 드러내지 않음). 다시 보낸 요청의 `p_applied_proposals`는 첫 호출이 이미 기록했으면 `already_applied`로 건너뛰고, 화면은 이를 성공으로 본다. 첫 저장 토스트는 화면이 "만들기 요청이 성공했다"로 판정한다(응답에 `created` 필드를 두지 않음) |
| 기대 버전 (UX DM-8) | `p_expected_updated_at timestamptz default null`. 고치기에서 값이 있고 행의 `updated_at`과 다르면 **아무것도 쓰지 않고** `stale_write`(409, details `{current_updated_at}`). null이면 덮어쓴다(화면 "내 내용으로 저장"은 이 인자 없이 다시 보낸다). 만들기에서는 무시. **서류 예외 — `save_application_document`는 행이 이미 있는데 null이면 덮어쓰지 않고 `stale_write`(409, details `{current_updated_at}`)**이 RPC는 만들기/고치기를 인자로 가르지 않아 null이 "첫 저장"과 "강제 덮어쓰기"를 함께 뜻하고, 행이 생기기 전에 연 탭의 [자기소개서 작성 시작]이 다른 탭의 정본을 조용히 덮는 경로가 생기기 때문이다(백엔드 UQ-741). 행이 없을 때의 null(첫 저장)은 그대로 통과. 서류의 "내 내용으로 저장"은 인자를 비우지 않고 **`stale_write` 응답의 `current_updated_at`을 기대 버전으로 다시 보낸다**. 다른 저장 RPC(`save_project_page`·`save_project_deliverable`·`save_profile_basics`)는 만들기가 인자로 갈려 모호함이 없으므로 그대로. 기준 컬럼은 `updated_at`(프로젝트는 `source_writing_chat_id`만 바뀌면 오르지 않음, 산출물은 제목·본문이 바뀔 때만 오름 — 2.3) |
| 반영됨 기록 | `p_applied_proposals jsonb default null` — 배열, 최대 50개 . **커리어 값을 쓴 뒤** 원소마다 하위 트랜잭션(PL/pgSQL 예외 블록)에서 기록한다. **기록 실패는 저장을 막지 않는다**: 실패한 원소는 `skipped`에 사유와 함께 돌려주고 커리어 저장은 커밋된다. 모양이 틀린 원소도 거부하지 않고 `skipped`(`invalid_entry`) |
| `skipped[].reason` (AI DA-6) | `not_found`(대화·필드 없음, 대화가 이 대상의 것이 아님) / `already_applied`(이미 `applied_at` 있음 — 다른 탭 등) / `proposal_changed`(보낸 `rev` ≠ 현재 `rev` — 채운 뒤 AI 턴·직접 수정·새 초안) / `needs_review`(필드 `review = 'needs_review'`. 산출물은 **채울 수 있는 내용 블록(`ok`·`accepted`)이 하나도 없음**수락하지 않은 `needs_review` 블록이 남아 있는 것만으로는 건너뛰지 않는다. 그 블록은 채우기 결과에서 이미 빠졌기 때문이다(3.3, 리더 판정 2026-11-03). 반영 뒤 남은 블록 수락은 `field_already_applied`로 거부) / `invalid_entry`(모양 오류) / `mark_failed`(그 밖의 예외). 판정 순서도 이 순서. 단 원소 모양 오류(uuid 아님, `rev` 정수 아님, `field`/`mode` 문자열 아님)와 허용 목록 밖 `field`(예: `is_current`)·`mode`는 대화를 찾기 전에 `invalid_entry`로 판정하고, `value`가 null인 필드 객체(거절·비우기 뒤)는 `not_found`다.|
| 기록 내용 | 필드 객체 `applied_at = now()`(산출물은 + `applied_mode`·`applied_rev`), 대화 `last_applied_at`·`last_activity_at = now()`. 대화 `status`는 `active`·`closed` 모두 허용. "반영됨"은 "제안을 폼에 받아 저장했다"는 기록이며, 채운 뒤 사용자가 폼에서 값을 고쳐 저장해도 기록한다(값 일치를 검사하지 않음 — AI-12) |
| 잠금 순서 | 대상 행(`projects` 또는 `project_deliverables`, `for update`) → 대화 행(`writing_chats`, id 순). 턴 처리(`apply_structured_draft_patch`)는 대화 행만 잠그고 커리어 행을 잠그지 않으므로 교착이 없다.|
| 반환 | 성공 200. `applied: [...]`, `skipped: [...]`는 기록 대상이 없으면 빈 배열 |
| 로그 | 입력 값·대화 원문을 로그에 남기지 않는다(NFR-PRV-09). 거부 코드·필드 이름만 |

**`save_project_page(p_project_id uuid, p_values jsonb, p_expected_updated_at timestamptz default null, p_applied_proposals jsonb default null, p_client_id uuid default null)`**S-10 (`p_client_id`:)

- `p_values` 허용 키(이 밖의 키는 `invalid_fields` 400): `name`, `experience_id`, `education_id`, `start_month`, `end_month`(`'YYYY-MM'` 또는 null), `is_current`, `project_type`, `experience_type`, `competencies`(키 배열), `situation`, `task`, `action`, `result`, `learnings`. **키가 없으면 기존 값 유지**(만들기면 null·기본값), 값이 null이면 비운다. 화면은 페이지 전체를 보낸다.
- **만들기** (`p_project_id` null, UX DM-1): `name`과 소속(`experience_id` 또는 `education_id` 중 정확히 하나, 같은 사용자 행)이 필수. 소속이 없거나 둘 다면 `project_affiliation_required`(400). `status`는 트리거가 계산(대부분 `draft`). 독립 프로젝트는 이 RPC로 만들지 않는다(S-43 경로).
- **고치기** (UX DM-2): 대상이 **소속 프로젝트**여야 한다(독립 프로젝트면 `project_not_affiliated` 400 — S-43은 섹션 저장). **소속 변경**(D-UX-30)은 `experience_id`/`education_id`를 함께 보내 경력 ↔ 교육 사이로만(둘 다 null이면 트리거가 `project_scope_change_not_allowed`).
- 값 검사(거부 코드, 모두 400, 아무것도 쓰지 않음): 이름 공백 → `project_name_required`, 이름 100자·STAR 2,000자 초과 → `field_too_long`(details `{field}`), 월 형식 오류·`end_month < start_month`·`is_current = true`인데 `end_month` 있음 → `invalid_period`(details `{field}`), 분류 키가 목록 밖·역량 3개 초과·중복 → `invalid_classification`(details `{field}`). DB CHECK가 같은 것을 다시 지킨다.
- `p_applied_proposals` 원소: `{writing_chat_id, field, rev}`. `field` ∈ `situation`·`task`·`action`·`result`·`learnings`·`start_month`·`end_month`·`project_type`·`experience_type`·`competencies`. 대화는 `project_id` = 이 프로젝트이고 `project_deliverable_id`가 null이어야 한다(아니면 `not_found`). 만들기 요청에도 올 수 있다(첫 메시지 뒤 대화가 생긴 다음 저장 — 이미 만든 행을 고치는 요청이 됨).
- 기록에 성공한 원소가 있으면 마지막 원소의 대화로 `projects.source_writing_chat_id`를 쓴다(`updated_at`은 그대로).
- 반환: `{ project_id, status, updated_at, applied: [{writing_chat_id, field}], skipped: [{writing_chat_id, field, reason}] }`. 화면은 `updated_at`을 다음 저장의 기대 버전으로 쓰고, 복귀 대상이 있으면 `get_data_readiness()`를 다시 부른다(6장).

**`save_project_deliverable(p_project_deliverable_id uuid, p_project_id uuid, p_title text, p_body text, p_expected_updated_at timestamptz default null, p_applied_proposals jsonb default null, p_client_id uuid default null)`**S-44 (`p_client_id`:)

- **만들기** (`p_project_deliverable_id` null, UX DM-6): `p_project_id` 필수(독립 프로젝트만 — `deliverable_requires_standalone_project`, 50개 — `deliverable_limit_reached`, 기존 insert 트리거). `sort_order`는 맨 뒤.
- **고치기**: `p_project_id`는 null이거나 그 산출물의 부모와 같아야 한다(다르면 `not_found`). 산출물을 다른 프로젝트로 옮기는 경로는 없다.
- 값 검사: 제목 공백 → `deliverable_title_required`(400), 제목 100자·본문 20,000자 초과 → `field_too_long`(details `{field}`).
- `p_applied_proposals` 원소: `{writing_chat_id, rev, mode}`, `mode` ∈ `replace`/`append`(대상은 `deliverable.body` 하나라 `field`는 없다). 대화는 `project_deliverable_id` = 이 산출물이어야 한다. 한 저장에 여러 대화의 초안을 차례로 채웠으면 원소가 여러 개다.
- 반환: `{ project_deliverable_id, project_id, sort_order, updated_at, applied: [{writing_chat_id}], skipped: [{writing_chat_id, reason}] }`.

**`save_application_document(p_application_project_id uuid, p_document_kind text, p_body jsonb, p_meta jsonb default null, p_expected_updated_at timestamptz default null, p_applied_proposals jsonb default null, p_client_id uuid default null, p_application_values jsonb default null)`**(마지막 인자 `p_application_values` 추가) — S-46

- **대상 지정이 id가 아니다**: 서류는 **지원 프로젝트 × 종류당 한 행**이므로(`unique`. **종류가 `cover_letter` 하나라 지원 프로젝트당 한 행**이다) 대상 id 대신 `(p_application_project_id, p_document_kind)`로 찾는다. **행이 없으면 만들고 있으면 고친다**(DM-21, 만들기/고치기 구분 인자 없음 → `p_client_id`도 쓰지 않지만 다른 두 RPC와 시그니처를 맞추기 위해 **마지막 인자로 남긴다**: 값이 와도 무시한다. 주소에 서류 id가 없어(UX 회신 10) 화면이 멱등 키를 만들 자리도 없다 — unique 제약이 같은 역할을 한다).
- 원소 모양은 2.7.3. 받은 배열 순서가 **정본 순서**이고 `sort_order`는 서버가 1부터 다시 매긴다. 보내지 않은 슬롯은 **삭제된 것으로 본다**(그 슬롯의 근거 행도 지운다 — 화면이 삭제 확인 문구로 알린다, UX 회신 7).
- **`p_meta`** = `{tone}`만 받는다(없으면 기존 값 유지). 그 밖 키는 `invalid_fields`(400).
- **`p_application_values`** = S-46 머리(문항 설정·작성 두 상태 공통)의 **`{name, deadline}`**(지원 프로젝트 쪽 값). 키가 없으면 그 값 유지, 그 밖 키는 `invalid_fields`(400). 서류 쓰기와 **같은 트랜잭션**이라 "저장하기" 한 번 = RPC 한 번이 유지되고 **한쪽만 성공하는 경우가 없다**. `name`: 앞뒤 공백을 잘라 100자를 넘으면 `field_too_long`(details `application.name`). **비었거나 null이면 기본 이름 규칙으로 되돌린다**내부 definer 헬퍼 **`private.application_reset_name`**(외부 execute 없음)이 지금 회사명으로 "{회사명} 자기소개서"를 다시 만들고 `name_source`는 회사명 출처(`company_name_source`)를 따른다. 회사명이 없으면 "새 자기소개서 (YYYY-MM-DD)"(`default` — 뒤의 AI 추출이 이름을 다시 만들 수 있다). 헬퍼가 필요한 이유: 사용자 세션 update 트리거(`private.application_projects_user_update`)는 빈 이름을 `invalid_name`으로 막고 바뀐 이름의 `name_source`를 늘 `user`로 쓴다. 비지 않은 이름은 지금처럼 사용자 세션 update(트리거가 `user`). `deadline`: `'YYYY-MM-DD'` 또는 null(비우기), 형식·달력 오류는 `invalid_fields`(details `application.deadline`). **기대 버전은 서류 행 `updated_at` 하나만 본다**`stale_write`면 이름·마감일도 쓰지 않는다. 다만 이름·마감일만 바꾼 저장은 서류 `updated_at`을 올리지 않으므로 두 탭의 이름·마감일 변경은 **나중 저장이 이긴다**. 값이 바뀌면 `last_activity_at`은 기존 트리거가 올린다. 문항 설정 상태의 첫 저장도 이 인자로 이름·마감일을 함께 보낸다.
- **정본 행이 생기는 때**: 행을 만드는 길은 **이 RPC(첫 저장)뿐**이다(이관 없음). 대화 시작(`start_document_writing_chat`)·대화 턴·은 행을 만들지 않는다. 그래서 S-46의 두 상태를 **행 유무로 판정**해도 된다(없음 = 문항 설정 상태, 있음 = 작성 상태). `p_body`는 `{questions: [...]}` 모양이어야 하고(키가 없으면 `invalid_fields`) **배열 길이 0도 받는다**작성 상태에서 문항을 모두 지우고 저장하면 행은 있고 문항은 0개인 작성 상태로 열린다(문항 설정 상태로 돌아가지 않는다. 돌아가게 하려면 UX가 `slot_count = 0`을 문항 설정 상태로 볼지 정한다, 2.7.3). (이관 행 없음). **[자기소개서 작성 시작]은 이 RPC 하나다**선행 추출이 없다. 문항 설정 상태에서는 "저장하기"가 비활성이라(화면 쪽 게이트, RPC 변경 없음) 첫 저장은 [자기소개서 작성 시작]뿐이고, 그 저장 뒤 같은 화면이 작성 상태로 넘어간다(UX S-46).
- 값 검사(모두 400, 아무것도 쓰지 않음): 4.5 "서류" 행의 상한 — 슬롯 수(문항 **≤ 5**. 이관 행이 없어 6문항 이상 서류는 생기지 않는다 — CF-DM-2 닫힘, 8장), 문항 문구 ≤ 1,000자, **답변 제목 `answer_title` ≤ 100자**, `char_limit` 1~10,000(**null·빈 값은 `invalid_fields`**(details `questions.q_n.char_limit`) — **CF-U2: 기본값 800자**화면이 기본 3문항·새 문항에 800을 채워 보내고, 저장 값은 여전히 필수다. **예외: 저장돼 있던 같은 `question_id`의 값이 이미 null이면(이관 행) null 유지를 허용한다**(이관이 없어 실제로는 생기지 않는다 — 가드가 멈춰 이관을 다시 계획할 때를 위해 남긴다) — 문항 수 규칙처럼 기존 데이터의 다른 편집을 막지 않는다. 화면은 그 문항에 필수 표시를 보이고, 값을 넣으면 다시 null로 돌릴 수 없다. null 문항에서의 AI-04 목표 길이·보정 동작은 AI 명세 몫이다(DM은 null이 올 수 있다는 것만 보장). 서버 기본값은 두지 않는다 — 기본값 800(CF-U2 확정)도 화면이 채워 보낸다), 메모 ≤ 300자, 섹션·문항 본문 ≤ 8,000자, 블록 ≤ 200개·블록 텍스트 ≤ 5,000자, 블록당 근거 ≤ 20개를 넘으면 `field_too_long`(details `{field}` = `questions.q_2.body` 같은 점 경로) / `slot` 형식·중복·`document_kind` 불일치는 `invalid_slot` / `template_key`·`count_basis`·`question_class`·`tone` 값 목록 밖은 `invalid_fields`. **`p_document_kind`가 `cover_letter`가 아니면** `invalid_fields`. **문항 수 초과는 별도 코드 `too_many_questions`**(400, details `{limit: 5, current: n}` — `current` = 저장돼 있던 문항 수, 행이 없으면 0). 판정은 **"보낸 문항 수 > 5 이고 저장돼 있던 문항 수보다 많을 때"만** 거부한다 — 이관 행이 없어(CF-DM-2 닫힘) 5개를 넘는 행이 없으므로 이 식은 실제로 "5개 초과 거부"와 같다. 식은 그대로 둔다(가드가 멈춰 6~10문항 행을 이관하게 되면 고치기·줄이기는 되고 늘리기만 막힌다). `field_too_long`과 나눈 이유: 화면 문구("문항은 5개까지예요. 지금 {n}개라 더 추가할 수 없어요")가 다르고 `details`에 개수가 필요하다(`too_many_job_interests` 선례). R5-DB-8 형식으로 raise detail = `'5,{current}'`, 서버가 `{limit, current}`로 바꾼다.
- **근거 쓰기(같은 트랜잭션)**: 슬롯마다 `evidence_links`를 **전부 지우고 다시 넣는다**(`owner_type = 'application_document'`, `owner_id` = 이 서류 행 id, `item_key` = `{slot}.blocks.{block_id}` / `{slot}.sources.{n}`, 2.8). 허용 출처 목록은 **insert 트리거와 같은 목록**을 쓰고(커리어 5종 + 자소서 문항은 `user_note` — 답변 출처 삭제, **`jd_requirement`·`jd_sentence` 삭제 **자소서 근거 = 커리어 5종 + `user_note`), `job_competency` 문항의 `source_type = 'project' AND source_field = 'learnings'`는 거부한다(V-8 마지막 안전망). 근거 쓰기 실패는 **저장을 되돌린다**(반영됨 기록과 달리 근거는 본문의 일부다). **슬롯 근거 `{slot}.sources.{n}`의 원천** (백엔드 R15-AI-2): 이 저장의 `p_applied_proposals`에서 그 슬롯의 제안이 **적용(`applied`)되면** 그 제안의 `structured_draft.document.questions[slot].draft.sources[]`(같은 `rev`)로 그 슬롯의 `sources.*` 행을 바꾼다 — `n`은 배열 순서(1부터, `primary` 먼저), `role`은 행에 저장하지 않고 순서로만 남는다. 적용된 제안이 없는 슬롯(손으로만 고쳤거나 `skipped`)은 **기존 `sources.*` 행을 그대로 둔다** (블록 근거만 본문대로 다시 쓴다). 보내지 않은 슬롯은 위 규칙대로 둘 다 지운다. **화면은 슬롯 근거를 보내지 않는다**(`p_body`에 `sources` 키 없음 — 화면 값이 AI 근거로 저장되는 위조 경로가 없다과 같은 원칙). 근거를 바꾸려면 대화로 지시해 새 초안 제안을 받는다(C-11, PRD 문항 근거 변경률).
- **`filled_slot_count`**(2.7.3)를 같은 트랜잭션에서 다시 계산해 저장한다 — **화면의 "서류 수"는 사라졌다. 이 값은 보드 카드 "자소서 작성 중/작성됨"·탈퇴 집계의 원천으로 남는다**(2.7.3). **본문(`body`)이 빈 문항은 `answer_title`이 있어도 세지 않는다**. 문항 수 `slot_count`는 생성 컬럼이라 RPC가 따로 쓰지 않는다(2.7.3, — UX DM-7).
- `p_applied_proposals` 원소: **`{writing_chat_id, slot, rev}`**. 대화는 `application_project_id` = 이 지원 프로젝트이고 `document_kind` = 이 종류여야 한다(아니면 `not_found`). 기록 내용·`skipped` 사유 6종·판정 순서·"기록 실패는 저장을 막지 않는다"는 위 공통 규칙 그대로. `applied_mode`는 두지 않는다.
- **`blocks[].user_modified` 판정**(AI 회신 13의 에 대한 답): **화면이 판정해 보내고 RPC는 모양만 본다**제안에서 온 블록(`block_id`가 제안에 있던 값)인데 텍스트가 다르면 `true`. DB가 다시 판정하지 않는 이유는 비교 기준 제안이 새 초안으로 교체되면 되돌아볼 텍스트가 없기 때문이다. 반영됨 기록을 처리할 때 그 턴 제안이 아직 남아 있으면 RPC가 비교해 `true`로 올려 쓴다. C-08 "편집됨 — 근거 재확인 권장" 배지가 이 값을 읽는다.
- 반환: `{ application_document_id, document_kind, filled_slot_count, slot_count, name, name_source, deadline, updated_at, applied: [{writing_chat_id, slot}], skipped: [{writing_chat_id, slot, reason}] }`(`slot_count`·`name`·`name_source`·`deadline` 추가 — 머리 표시를 다시 읽지 않게). 화면은 `updated_at`을 다음 저장의 기대 버전으로 쓰고, 복귀 대상이 있으면 `get_data_readiness()`를 다시 부른다(6장).
- **키·동의를 보지 않는다**(공통 규칙) —대로 문항 설정·문항 편집·본문 편집·저장·복사는 AI 연결 없이 된다.

**거부 코드**: `stale_write`(409), **`invalid_slot`**(400), **`application_project_not_found`**(404, — 서류 대화 시작·서류 저장), **`too_many_questions`**(400, — 문항 수를 늘리는 저장), `project_name_required`, `project_affiliation_required`, `project_not_affiliated`, `deliverable_title_required`, `invalid_period`, `invalid_classification`, `invalid_fields`, `invalid_patch`, `invalid_form_snapshot`(턴 요청, 이상 400), `writing_chat_draft_limit_reached`(409, 2.5.0). 기존 코드 재사용: `not_found`, `field_too_long`, `project_scope_change_not_allowed`, `deliverable_limit_reached`, `deliverable_requires_standalone_project`, `writing_chat_requires_affiliated_project`, `field_already_applied`.

| ID | 규칙 |
|----|------|
| R5-DB-8 | 오류 detail은 raise `detail` **문자열**: `field_too_long`·`invalid_period`·`invalid_classification`·`invalid_fields` = 필드 이름(쉼표 구분), `stale_write` = ISO 8601 UTC(`YYYY-MM-DDTHH:MM:SS.ffffffZ`), 만들기 부모 `not_found` = `experience_id`/`education_id`/`project_id`. 서버(api)가 응답 details `{field}`(`field_too_long`은 `{field, fields}`)·`{current_updated_at}`로 바꾼다 |
| R5-DB-9 | 만들기 부모 소유 검사: `save_project_page` 만들기·소속 이동에서 없는(또는 남의) 경력·교육 → `not_found`(404, detail 필드 이름). `save_project_deliverable` 만들기에서 `p_project_id`가 null·남의 것 → `not_found`(detail `project_id`) |
| R5-DB-11 | 값이 하나도 바뀌지 않은 저장은 update를 하지 않아 `updated_at`이 그대로다(다른 탭의 기대 버전을 깨지 않음). 반영됨 기록·`source_writing_chat_id`는 그대로 처리 |
| R5-DB-12 | `save_project_page`는 STAR 값이 공백뿐이면 null로 저장한다(완료 판정과 같은 기준). 이름은 앞뒤 공백을 자르고, STAR 본문은 자르지 않는다 |
| R5-API-2 | 서버 액션 zod는 **JSON 모양만** 검사한다(타입·uuid·배열 크기·문자열 20,000/40,000자 상한). 규칙 판정은 RPC가 해서 화면이 받는 거부 코드가 이 절의 코드 하나로 통일된다(`invalid_input`이 앞에서 섞이지 않음). `field_too_long`은 400 |

**`form_snapshot` (AI DA-15·UX UX-6, 저장하지 않음)**: 대화 턴 요청 본문의 일시 입력이다(7장). 본문은 블록이 아니라 조립된 마크다운 문자열이다). 서버는 DB 상한과 같은 길이(이름·제목 100자, STAR 2,000자, 본문 20,000자)와 형식만 검사하고 넘으면 턴을 `invalid_form_snapshot`(400)으로 거부한다. AI는 스냅숏 값을 저장된 값보다 우선해 읽는다. 스냅숏이 없으면 DB 값. **S-46 서류 대화의 스냅숏은 저장된 문항(슬롯)의 값만 덮어쓰고, 문항을 더하거나 빼지 않는다**초안 대상 문항은 정본 `body.questions[]`다. 저장되지 않은 문항 추가·삭제·순서 바꿈은 화면이 턴 전에 `save_application_document`로 저장한 뒤 보낸다(UX S-46). 백엔드 변경 없음 — 지금 컨텍스트 빌더 동작(정본 문항만 순회)이 정본이다.

### 2.6 지원 프로젝트 (AP + ST)

#### application_projects

| 컬럼 | 변경 |
|------|------|
| `name`, `name_source`(user/ai/default), `deadline`, `memo`, `last_activity_at`, `duplicated_from_id` ||
| `application_status` ||
| `stage` |drop 마이그레이션은 그런 행이 있으면 **멈춘다**|
| `stage_outcome` |null + closed = "결과 미기록" |
| `stage_changed_at` ||

- `stage`·`stage_outcome`·`stage_changed_at`은 **직접 update 권한을 주지 않고** RPC로만 바꾼다(이력 누락 방지, 아래).
- 인덱스: `(user_id, stage, stage_changed_at desc)` (보드), 기존 `(user_id, last_activity_at desc)`, `(user_id, deadline)`. **`(user_id, created_at desc)` 신설**자기소개서 목록(S-13) "최근 작성 순" = **`created_at desc`**이고 지금 이 정렬을 받치는 인덱스가 없다(`20261031000100_s5_application_projects`는 `last_activity_at`·`deadline`·`stage` 3개뿐). 비파괴. 목록이 더는 `last_activity_at`으로 정렬하지 않지만 그 인덱스는 다른 읽기(보드 등)를 확인하기 전까지 지우지 않는다.
- **마감일 `deadline`**: 타입은 **`date` 그대로**(일 단위 — 시안의 연·월 선택은 자리표시자). null 허용(공고에 없으면 비운다). 쓰는 길 세 가지:
  1. **사용자 세션 쓰기**(지금 column grant `name`·`deadline`·`memo` 그대로). **S-46 머리(두 상태 공통)는 `save_application_document`의 `p_application_values`로 서류와 같은 트랜잭션에서 쓴다**(invoker라 같은 grant·트리거를 탄다, 2.5.1). 사용자가 지우면(null) 그대로 null이다.
  2. **생성 RPC `create_application_project(p_deadline)`****추가 모달 2단계에 마감일 칸이 생겨 사용자가 넣은 값이 그대로 온다(선택 — 비면 null). 시그니처의 `p_deadline`은 그대로다.**
  - 목록 D-day는 값이 있을 때만(화면 계산, KST 기준). 마감일을 쓰는 길은 1·2 둘뿐이다.
- 조립 = `btrim(company_name) || ' 자기소개서'`, 100자 상한 안에서 **회사명을 앞 94자로 자른다**(` 자기소개서` 6자). 포지션명은 이름에 넣지 않는다(목록 행 두 번째 줄이 포지션이다). **기업명이 비면 기본 이름 "새 자기소개서 (YYYY-MM-DD)"**(`default`, 지금 규칙 그대로).
  - `name_source` 뜻(값 3개 그대로): **`user`** = 사용자가 입력한 이름·기업명으로 만든 이름 또는 사용자가 직접 바꾼 이름 / **`ai`** = **과거 행만**AI-01 시절 추출한 기업명으로 만든 이름(새 행에는 생기지 않는다) / **`default`** = 기업명이 없어 기본 이름. 폐기 — 기록. 이름을 다시 만드는 추출이 없다.
  - 바뀌는 함수 : `private.application_compose_name`(조립식), `private.application_fallback_name`(키 없는 경로 — 포지션만 있을 때도 기본 이름), `create_application_project`(아래 2.6.2 — **기업명을 받으면 키 유무와 관계없이 바로 이름을 만든다**), `apply_jd_extraction`·`fail_jd_extraction`(조립식 호출).
  - **새 행의 `name_source`는 `user`(이름 또는 기업명 입력) / `default`(둘 다 빈 칸)뿐이다.** `ai`·null은 **과거 행에만** 남는다(CHECK 3값 그대로 — UX DM-5). 생성 RPC가 키 유무와 관계없이 그 자리에서 이름을 정하므로 이름이 null인 "추출 대기" 행은 더 생기지 않는다. **기존 `name is null` 행은 11.11 마이그레이션이 기본 이름**("새 자기소개서 (생성일 KST)", `default`)으로 채운다 — 채울 추출이 다시 오지 않기 때문이다. 위 "2단계 값의 출처"의 미리 보기·AI 추출 부분, `apply_jd_extraction`·`fail_jd_extraction`의 조립식 호출, `private.application_fallback_name`의 "키 없는 경로" 구분은(항상 같은 규칙: `p_name` → 기업명 → 기본 이름). S-46 머리에서 이름을 비우고 저장할 때의 기본 이름(`private.application_reset_name`, "{회사명} 자기소개서")은 그대로다.
  - **이미 저장된 이름은 바꾸지 않는다**. 대가: 기존 지원 건은 목록에 "회사명 – 포지션명"으로 남는다. `ai` 출처 이름만 다시 만드는 백필(사용자 이름은 그대로)은 할 수 있지만 이 판에서 정하지 않는다 — 리더·사용자 확인 대상.
- 복제(F-AP-09 Could)·신규 생성 시 `stage = 'before_apply'`, 생성 이벤트 기록.

#### application_stage_events
- 설명: 전형 단계·결과 변경 이력. 화면에 보이지 않아도 MVP부터 쌓는다. 불변.

| 컬럼 | 타입 | 제약 | 설명 |
|------|------|------|------|
| `application_project_id` | uuid | 복합 FK → `application_projects on delete cascade` | 지원 프로젝트와 함께 삭제(F-AP-05) |
| `event_type` | text | not null, CHECK in (`created`, `stage_changed`, `outcome_changed`) | |
| `from_stage` | text | null, CHECK in 위 4값 | `created`면 null |
| `to_stage` | text | not null, CHECK in 위 4값 | |
| `from_outcome` | text | null | 종료에서 나가며 지워진 결과도 여기 남는다(D-UX-12) |
| `to_outcome` | text | null | |
| `created_at` | timestamptz | | 이동 시각. `updated_at` 없음(불변) |

- RLS: select 본인. insert는 RPC만(security definer, `auth.uid()` 소유 검사). update·delete 없음(연쇄만).
- 인덱스: `(application_project_id, created_at)`.
- **RPC `move_application_stage(application_project_id, to_stage, outcome default null)`** (한 트랜잭션):
  1. `to_stage = stage`이면 아무것도 하지 않음(이벤트 없음).
  2. 현재 `closed`이고 `to_stage <> 'closed'`이면 `stage_outcome = null`(D-UX-12 (a) 권고. 화면이 사전 확인).
  3. `to_stage = 'closed'`이고 `outcome`이 주어지면 함께 기록.
  4. `stage`, `stage_changed_at = now()`, `last_activity_at` 갱신 → `stage_changed` 이벤트 insert(이전·새 결과 포함).
  5. 반환: 새 상태 `{stage, stage_outcome, stage_changed_at, changed}`. 이동 안 함(`changed: false`) 응답에서도 키가 없어진다. 이동 규칙(4값 사이 어느 방향이든, 아래 2·3단계)은 그대로다.
  - `closed → closed` + outcome은 1단계대로 아무것도 하지 않는다(결과 기록은 `set_application_outcome`).
- **RPC `set_application_outcome(application_project_id, outcome)`**: `stage = 'closed'`일 때만, `outcome_changed` 이벤트.

#### 2.6.1 공고 원문 수정 — 언제든

·D-19 "JD 교체 불가"를 바꾼다: **공고 원문은 언제든 고칠 수 있다.** 원문에서 나온 결과는 인사이트뿐이고(자소서는 원문을 읽지 않는다), 기존 인사이트는 지우지 않고 **"공고가 바뀌었어요 — 다시 생성"**으로 보인다(F-P2-07 "데이터 변경됨"과 같은 자리). AI 호출이 없어 키가 없어도 된다.

**RPC**는 **drop **(별칭 없음)

```
update_jd_raw_text(
  p_application_project_id uuid,
  p_raw_text text,
  p_raw_text_hash text,
  p_sentences jsonb
) returns jsonb  -- {application_project_id, job_description_id, raw_text_edited_at}
```

- security definer, `search_path = ''`, 소유 검사 `auth.uid()`. `public`·`anon` revoke, **`authenticated`만 execute**. Server Action이 `normalizeJdRawText` → `splitJdSentences` → sha256으로 세 인자를 만든다(생성과 같은 코드).
- 잠금 순서: `application_projects` → `job_descriptions`.

**허용 조건 (판정 순서)**

| # | 조건 | 어기면 |
|---|------|--------|
| 0 | 세션 있음 | `not_authenticated` 401 |
| 1 | 인자 검사(공백뿐·50,000자 초과·해시·`sentences` 모양) / **문장 1개 이상** | `invalid_raw_text`·`invalid_raw_text_hash`·`invalid_sentences` 400 / **`jd_no_sentences`** 400 |
| 2 | 지원 프로젝트·JD가 있고 내 것 | `job_description_not_found` 404 |
| 3 | **같은 지원 프로젝트에 `queued`/`running` `insight` 작업이 없다** | `jd_job_in_progress` 409 |
| 4 | 정규화된 원문이 지금 `raw_text`와 다르다 | `jd_raw_text_unchanged` 409 |

- **실행 중 인사이트 = 막는다 (UX DM-10·AI F-DM-7·PRD FU-6 — 두 안 중 단순한 쪽으로 확정)**: (나) "끝낸 뒤 stale로 둔다"는 `complete_insight`의 경합 거부를 빼고, 실행 도중 원문이 바뀐 결과를 "처음부터 낡은 결과"로 저장·표시하는 경로를 따로 만들어야 한다. (가) "막는다"는 조건 한 줄이고 결과 행은 항상 "만든 때의 원문"과 맞는다. 인사이트는 한 번에 1~2분이라 기다리는 비용이 작다.
- 막는 작업은 **`insight`만**이다. 자소서 턴(`cover_letter`)은 원문을 읽지 않으므로 막지 않는다. 실패한 인사이트·`canceled` 작업도 막지 않는다.
-: `jd_has_results`(결과가 있어도 고칠 수 있다), `jd_raw_text_locked`, `jd_failure_not_input`. 남는 코드: `jd_job_in_progress`·`jd_raw_text_unchanged`·`jd_no_sentences`.
- **좁은 틈의 방어**: 조건 3 확인과 인사이트 작업 생성이 겹치는 경우를 위해 **`complete_insight`가 JD 행을 잠근 뒤 저장할 `raw_text_hash`(= `prepare`가 읽은 값)를 현재 `job_descriptions.raw_text_hash`와 비교해 다르면 `stale_run`**으로 거부하고 실행기는 작업을 `canceled`로 닫는다(4.2 선례, 새 `error_code` 없음). 사용자는 인사이트 탭에서 다시 생성한다.

**바꾸는 값** (한 트랜잭션)

| 대상 | 값 |
|------|-----|
| `raw_text`, `raw_text_hash`, `sentences` | 인자 값 |
| `raw_text_edited_at` | `now()` |
| `application_projects.last_activity_at` | `now()` |
| 기업명·포지션명·이름·마감일·단계, **기존 `insights` 행과 그 `evidence_links`** | **그대로**인사이트는 stale 표시로 남고, 그 `jd_sentence` 근거의 `source_locator`는 옛 분할 기준이다(아래) |

- 이전 원문은 보관하지 않는다, 수정 횟수 제한 없음, 끝난 `ai_jobs`·`ai_usage_records`는 그대로.
- **가드 트리거 `private.job_descriptions_guard` **: `raw_text`·`raw_text_hash`·`sentences` 변경은 **`raw_text_edited_at`이 함께 바뀔 때만** 통과(옛 `extraction_status` 조건 삭제). `application_project_id`·`user_id`·`source_url` 불변 그대로.
- **화면 판정 원천 (UX DM-2·DM-10)**: JD 조회가 **`rawTextEditable`**(boolean) + **`rawTextLockedReason`** = **`'job_in_progress'` | null** 하나만 준다(`has_results` 값은 없어진다).
- **stale 판정 (UX DM-11)**: 인사이트 조회가 **`staleReasons.rawText`** = `insights.raw_text_hash ≠ job_descriptions.raw_text_hash`를 준다(2.7.0). `raw_text_edited_at`과 생성 시각 비교는 쓰지 않는다(같은 원문으로 되돌린 경우를 "안 바뀜"으로 맞게 본다). **그 인사이트의 `jd_sentence` 근거 칩의 "변경됨"도 같은 값**이다 — 칩마다 따로 계산하지 않고, `rawText`가 true면 칩은 "공고가 바뀌었어요"로 표시하고 원문 강조를 하지 않는다(옛 `sid`·오프셋이 새 분할과 맞지 않을 수 있다).
- **지난 실패 표시**: 작업 `finished_at < raw_text_edited_at`이면 그 실패를 `lastFailure`로 내리지 않는다(그대로).

·D-19 "JD 필수·교체 불가"의 유일한 예외다. 그 밖의 경우(추출 전, 요건이 있는 추출 성공, 공급자·키·시스템 원인 실패)에는 원문을 바꿀 수 없다. 키가 없어도 된다(AI 호출 없음, D-30).

**RPC**

```
update_failed_jd_raw_text(
  p_application_project_id uuid,
  p_raw_text text,
  p_raw_text_hash text,
  p_sentences jsonb
) returns jsonb  -- {application_project_id, job_description_id, extraction_status: 'pending', raw_text_edited_at, ai_run_allowed}
```

- security definer, `search_path = ''`, 소유 검사는 `auth.uid()`. 사용자 세션에서 Server Action이 부른다. 문장 분할(`splitJdSentences`)과 해시는 `create_application_project`와 같은 서버 코드로 만든다.
- 권한: `public`·`anon` revoke, **`authenticated`만 execute**. `app_ai_writer`·`service_role` execute 없음. 테이블 권한은 그대로다(`job_descriptions` 사용자 update grant 없음).
- 잠금 순서: `application_projects` → `job_descriptions`(다른 JD 쓰기 RPC와 같음). 그 아래에서 조건을 판정한다.
- 저장과 재추출은 별도 요청이다. RPC는 AI를 부르지 않고, 재추출은 기존 `POST /api/application-projects/{id}/jd-extraction`이다(게이트는 2.11.7 경로 ⑤).

**허용 조건 (모두 만족)**

| # | 조건 | 어기면 |
|---|------|--------|
| 1 | 같은 지원 프로젝트에 `queued`/`running` `ai_jobs`가 없다(유형 무관). 인사이트의 `prepare` 선행 추출도 여기서 막힌다 | `jd_job_in_progress` |
| 2 | `extraction_status = 'failed'`. `running`인데 그 작업이 이미 `failed`로 끝난 행도 실패로 본다(읽기 규칙과 같음, 트리거가 `skip locked`로 건너뛴 경우). **또는 `extraction_status = 'succeeded'`(조건 3과 함께 요건 0개)** | `jd_raw_text_locked` |
| 3 | `jd_requirements` 0행(`origin` 무관) | `jd_raw_text_locked` |
| 4 | **실패 행에만 적용(`succeeded`는 건너뜀).** `extraction_job_id`의 작업이 `job_type = 'jd_extraction'`, `status = 'failed'`, `error_code in ('not_a_jd', 'input_too_long', 'safety_blocked')`. 원인은 **가장 최근 추출 실행**의 값이다 | `jd_failure_not_input` |
| 5 | 이 원문으로 만든 결과가 없다: `insights.status = 'ready'` 0행,, `evidence_links.source_type in ('jd_requirement', 'jd_sentence')` 0행 | `jd_has_results` |
| 6 | 원문이 지금 값과 다르다 | `jd_raw_text_unchanged` |

- 조건 5는 실패 행에서는 방어용이다. 인사이트·서류는 모두 `extraction_status = 'succeeded'`를 요구하므로 실패 행에는 문장을 참조하는 AI 결과가 없다(UX S-15 "지우거나 다시 만들 AI 결과가 없다" 확인). **`succeeded` + 요건 0개 행은 뒤 기능이 돌았을 수 있어 이 조건이 실제로 막는다**. 서류 정본(`application_documents`)은 JD 문장을 담지 않으므로(아래 "원문 수정 뒤 처리" 표 — 그대로 두고 다음 초안 턴이 새 요건을 읽는다) **조건 5는 서류 자체를 보지 않는다**자기소개서만 있고 JD 근거 행(`jd_requirement`·`jd_sentence`)이 없으면 원문 수정이 허용되고, 블록 근거에 JD 출처가 달린 자기소개서는 세 번째 절이 막는다.
- **`succeeded` + 요건 0개는 AI-01 정상 경로에서 생기지 않는 안전망이다**(AI-01: 요건 0개면 `not_a_jd` 또는 `schema_invalid`로 실패). 수정 저장으로만 `succeeded`가 `pending`으로 돌아가고, 저장 전 재추출은 `begin_jd_extraction`이 그대로 거부한다.
- 조건 1은 UX S-15 ③(요건 추출·인사이트)보다 넓게 쓰여 있지만, 서류 작업은 추출 성공을 요구하므로 이 상태에서 실제 차이는 없다.
- `insufficient_data`는 제외한다. 커리어 데이터 부족이라 원문과 무관하고 AI-01이 내지도 않는다(C-09로 간다, Q53-9).
- **`ai_jobs` 90일 정리 뒤** `extraction_job_id`가 null이면 원인을 알 수 없어 `jd_failure_not_input`이다. "요건 정리하기"를 다시 실행해 같은 원인이 나오면 수정할 수 있다. 원인을 JD 행에 복사하는 컬럼은 두지 않았다.

**거부 코드** (판정 순서대로. `P0001`, 앞에서 걸리면 뒤는 보지 않는다. `ai_jobs.error_code` 값이 아닌 API 응답 코드)

| 코드 | HTTP | 뜻 |
|------|------|-----|
| `not_authenticated` | 401 | 세션 없음(`42501`) |
| `invalid_raw_text` / `invalid_raw_text_hash` / `invalid_sentences` | 400 | `create_application_project`와 같은 검사(공백뿐, 50,000자 초과 등) |
| `job_description_not_found` | 404 `not_found` | 없음 또는 다른 사용자 |
| `jd_job_in_progress` | 409 | 조건 1 |
| `jd_raw_text_locked` | 409 | 조건 2·3. 수정한 뒤 재추출 전(`pending`)도 여기 걸린다 |
| `jd_failure_not_input` | 409 | 조건 4 |
| `jd_has_results` | 409 | 조건 5 |
| `jd_raw_text_unchanged` | 409 | 조건 6 |

**바꾸는 값** (한 트랜잭션)

| 대상 | 값 |
|------|-----|
| `raw_text`, `raw_text_hash`, `sentences` | 인자 값 |
| `detected_language`, `extraction`, `tech_keywords`, `requirements_hash` | null |
| `extraction_status` | `'pending'` |
| `extraction_job_id`, `extraction_provider`, `extraction_model` | null. 지난 실패가 현재 상태로 읽히지 않게 한다 |
| `company_name`·`position_title` | 출처가 `ai`면 값과 출처를 함께 null, **`user`면 유지** |
| **`raw_text_edited_at`**| `now()` |
| `application_projects.last_activity_at` | `now()`. `name`·`name_source`는 그대로다(`default`면 재추출 성공 때 AI 값으로 바뀜, 2.6) |

- 이전 원문은 보관하지 않는다(덮어씀). 전형 이력(`application_stage_events`)에도 남기지 않는다.
- 끝난 `ai_jobs`·`ai_usage_records`는 바꾸지 않는다(토큰은 이미 썼다).
- 수정 횟수 제한은 없다. 다시 고치려면 그 사이에 재추출 실패가 필요하다.

**이미 묶인 행**조건에서 제외하지 않는다. 선행 추출 실패로 생긴 실패 행이 있는 JD가 바로 Q53-9가 S-15로 보내는 대상이기 때문이다.

| 대상 | 처리 |
|------|------|
| 실패한 `insight` 작업·`insights` 행 | 그대로 둔다. 다음 "다시 생성"이 새 행을 만든다 |
| 서류 정본 행(`application_documents`) — | 그대로 둔다 — 자소서 문항은 사용자 입력이고 JD 문장을 담지 않는다. 다음 초안 턴이 새 요건을 읽는다 |
| 같은 행 다시 시도가 가능한 예전 실패 작업(공급자 원인 등) | 그대로 둔다. 추출 실패로 끝난 작업에는 `prepare` 출력이 없어 다시 돌면 새 원문으로 추출한다 |

- **지난 실패 표시**: 작업의 `finished_at < job_descriptions.raw_text_edited_at`이면 그 실패는 지난 원문의 것이므로 `lastFailure`로 내리지 않는다(S-16 인사이트). 그 뒤의 빈 상태·버튼은 UX 담당.

**`input_hash`와의 관계**해시·재사용 규칙은 바꾸지 않고, RPC도 `input_hash`를 건드리지 않는다.
- AI-01은 `input_hash`를 쓰지 않는다(구현 `null`, `begin_jd_extraction`이 `succeeded`를 거부하는 것으로 충분). 그래서 재추출이 지난 결과로 재사용될 일이 없다.
- 뒤 기능의 `input_hash`는 `requirements_hash`를 포함하고 재사용 대상은 성공·`ready` 행뿐이다. 조건 5로 그런 행이 없고 `requirements_hash`는 null로 돌아가므로, 옛 원문의 결과가 재사용될 수 없다.
- `requirements_hash`에 원문이 들어가지 않아도(AI-01) 문제없다. 수정이 일어나는 시점에 비교할 이전 해시가 없다.

**백엔드 후속 (문서만 고쳤고 구현은 아직 없다)**
1. 마이그레이션: `job_descriptions.raw_text_edited_at` timestamptz null, RPC + grant. **`private.job_descriptions_guard` 트리거 완화**: 지금은 모든 역할의 `raw_text`·`raw_text_hash`·`sentences` 변경을 `job_description_immutable`로 막는다. `old.extraction_status in ('failed', 'running', 'succeeded')`, `new.extraction_status = 'pending'`, `raw_text_edited_at` 변경을 함께 만족할 때만 통과시킨다. `application_project_id`·`user_id`는 계속 불변.
2. **`ensureJdExtracted` 순서 변경**: 지금은 `begin_jd_extraction` 전에 `sentences`를 읽는다. 읽은 직후 수정이 끼어들면 옛 문장 결과가 새 원문에 저장되므로, **`begin` 성공 뒤에 읽는다**(그 뒤로는 조건 1·2가 수정을 막는다).
3. 조회: `getJdView`에 `rawTextEditedAt`과 `rawTextEditable`(조건 1~5와 같은 판정, 최종 판정은 RPC). 인사이트 조회에 위 지난 실패 규칙. Server Action과 거부 코드 → 메시지 매핑(`src/server/db/errors.ts`).
4. pgTAP: 조건별 거부, 다른 사용자, `anon`·`app_ai_writer` execute 거부, 초기화 값, 가드 트리거(그 밖 경로의 원문 변경 거부).

#### 2.6.2 추가 모달 2단계의 데이터 경로

> 모달에 AI가 없다. 키 유무·동의·키 상태와 관계없이 **한 경로**다.

| 단계 | 데이터 동작 | 쓰는 것 |
|------|-------------|---------|
| [다음] — URL을 넣었을 때 | **`POST /api/job-descriptions/fetch` 그대로**(AI 아님, 실패 판정·코드 그대로). **응답 `{rawText}`만**`companyName`·`positionTitle`은 지운다 (`JobPosting` 구조화 값으로 미리 채우지 않는다) | DB 쓰기 없음 |
| [다음] — 직접 입력 | 서버 요청 없음 | — |
| 2단계 | 지원 기업·지원 포지션·**마감일** 직접 입력(**모두 선택**), 공고 내용 **필수**(리더 정정 2026-11-14) | 없음 |
| [자기소개서 작성] | **`create_application_project(p_id, p_raw_text, p_raw_text_hash, p_sentences, p_company_name, p_position_title, p_name, p_deadline, p_source_url)`** 한 번 — 지원 프로젝트 + JD 행 + `created` 전형 이벤트 + 이름 | `application_projects`, `job_descriptions`, `application_stage_events` |
| 모달을 닫음 | 아무 행도 만들지 않는다 | — |

- **생성 RPC **: **`p_preview_job_id` 제거**시그니처가 바뀌므로 옛 함수를 drop하고 다시 만든다(같은 이름 두 개를 남기면 PostgREST 호출이 모호해진다 — 선례). **반환 = `{application_project_id, job_description_id, created, name, name_source}`**`extraction_status`·`ai_run_allowed`·`preview_applied`·`preview_skip_reason` 제거. 같은 `p_id` 재시도(`created: false`)는 그대로.
- **이름**: `p_name` 있음 → 그 값(`user`) / 기업명 있음 → "{기업명} 자기소개서"(`user`, 앞 94자) / 둘 다 없음 → "새 자기소개서 (YYYY-MM-DD)"(`default`). 키 유무로 갈리지 않는다(2.6 "이름 규칙").
- **마감일 (UX DM-7)**: `p_deadline`(date, null 허용)을 **그대로** 쓴다.
- **기업명·포지션명 (PRD DM-5)**: 사용자 입력만 받는다(값이 있으면 출처 `user`). `JobPosting`·AI 값이 들어오는 경로는 없다.
- **Q53-1 생성 게이트 삭제 ** (`key_invalid`·`ai_consent_required` 409): 생성은 AI를 부르지 않는다. 키·동의는 AI 기능을 **시작하는** 경로(2.11.7 ①~⑤)에서만 본다. 2.11.7 경로 ⑥ 삭제.
- **문장 0개** → `jd_no_sentences`(400, 인자 검사 — 행 없음, 2.6).
- **인사이트 자동 시작**: 생성 RPC는 **바꾸지 않는다**(DB 트랜잭션 안에서 AI 작업을 만들지 않는다). **생성 Server Action**이 RPC 성공 뒤 별도 단계로 인사이트 시작 경로(`POST /api/application-projects/{id}/insights`와 같은 서비스 함수)를 부른다.
  - 시작 조건(모두): 활성 공급자 있음 · 키 `valid`/`needs_check` · 실행 동의 있음(`get_data_readiness().ai_connection`) · `insight.ready = true`(D-01) · JD 문장 1개 이상 · 같은 지원 건에 진행 중 `insight` 작업 없음. 판정은 인사이트 수동 시작과 **같은 코드**(`begin_insight` 검사 포함), 공급자·등급은 그 시점 활성 값. 무료 등급 순차 실행 규칙·사용량 기록은 보통 인사이트와 같다(`feature = 'insight'`).
  - 하나라도 아니면 **작업을 만들지 않고 오류도 내지 않는다**생성은 이미 성공했다. 시작 단계의 예외도 삼키고 생성 응답은 성공으로 준다(실패는 인사이트 탭의 보통 실패·다시 시도로 보인다).
  - **응답** (생성 Server Action, camelCase): 기존 생성 결과 + **`insightJobId`**(uuid | null) + **`insightSkipReason`** = `'ai_not_connected'` | `'key_invalid'` | `'consent_required'` | `'insufficient_data'` | `'no_sentences'` | `'in_progress'` | `'start_failed'` | null. 화면은 `insightJobId`가 있으면 문항 설정 상태에 "인사이트를 만드는 중이에요" 줄을 보인다.
  - 같은 `p_id` 재시도(`created: false`)에서는 자동 시작을 하지 않는다(이미 한 번 판단했다).
  - D-18("사용자가 누를 때만, 자동 시작 없음")은 이 경로에 한해 바뀐다. 다른 자동 시작은 없다.
- **원문 정규화**: `normalizeJdRawText` → 분할·해시·저장 원문(생성·원문 수정 두 경로). DB가 `p_raw_text`로 해시를 다시 계산해 대조하던 것(미리 보기 적용 판단용)은 없어진다 — `p_raw_text_hash`는 서버가 만든 값을 그대로 저장한다 (직접 호출로 틀린 해시를 넣어도 본인 인사이트 재사용·경합 판정만 어긋난다).
- **정리 크론의 미리 보기 규칙 삭제 **: `public.purge_unused_jd_preview_outputs` drop, retention 크론(`src/server/jobs/cron.ts`)의 호출 제거. 남아 있는 미리 보기 작업의 `output`·`step_outputs`는 11.11 마이그레이션이 **한 번에** 비우고, 작업 행은 보통 90일 정리로 지워진다(사용량 행은 13개월 그대로).

> 순서: ① 1단계 "JD 입력"(공고 URL 또는 직접 입력) → [다음] → ② 2단계 "지원 기업 / 포지션" + "공고 내용"(고칠 수 있는 상태) → [자기소개서 작성] → 문항 설정 화면. **지원 프로젝트·JD 행은 [자기소개서 작성]에서 한 번에 만든다**(JD 없는 행이 생기지 않는다는 Q53-1 원칙). [다음]의 AI-01은 **행을 만들지 않는 미리 보기 실행**이다.

| 단계 | 데이터 동작 | 쓰는 것 |
|------|-------------|---------|
| [다음] — URL을 넣었을 때 | **URL 가져오기 엔드포인트**(Route Handler, 동기, AI 아님 — 7장·11.10). 응답 `{rawText, companyName, positionTitle}`(schema.org `JobPosting` + 본문). 200자 미만·시간 초과·크기 초과·차단 주소는 실패 응답 → 2단계 "공고 내용"이 빈 칸 + 직접 입력 안내 | **DB를 쓰지 않는다.** `ai_jobs`·`ai_usage_records`·로그에 본문을 남기지 않는다 |
| [다음] — 키가 있을 때 | **미리 보기 추출 엔드포인트**(아래). Q53-1 게이트(`key_invalid`·`ai_consent_required`)를 여기서 판정한다 — 차단되면 작업 행을 만들지 않고 409, **화면은 Q53-1대로 1단계에서 막는다**(C-21/C-20, UX S-14 — 정정) — "AI 없이 계속"은 두지 않는다(**CF-U1 = (a)**, 아래) | `ai_jobs` 1행(대상 없음), `ai_usage_records`(지원 프로젝트 없음) |
| 2단계 | 채움 우선순위: AI-01 미리 보기 값 → `JobPosting` 값 → 빈 칸. **사용자가 고친 값이 최종이다.** 모달이 들고 있는 것은 **표시 값(회사명·포지션명)과 `previewJobId`** 뿐이다 — 요건·마감일 원본은 서버의 그 작업 행에 있다(아래 "왜 결과를 서버 작업 행에 두는가") | 없음 |
| [자기소개서 작성] | **`create_application_project(..., p_source_url, p_preview_job_id)`** 한 번 — 지원 프로젝트 + JD 행(`raw_text` = 2단계 확인 텍스트, `company_name`·`position_title` = 2단계 값(`user`), `source_url`) + `created` 전형 이벤트 + 이름("{회사명} 자기소개서"). **미리 보기 결과를 같은 트랜잭션에서 적용**하거나(원문이 같을 때) 버린다(고쳤을 때) — 아래 | `application_projects`, `job_descriptions`, `jd_requirements`, `application_stage_events`, `ai_jobs`(연결), `ai_usage_records`(연결) |
| 모달을 닫음 | 아무 행도 만들지 않는다. 미리 보기 작업 행·사용량 행은 **지원 프로젝트 없이 남는다**(토큰은 이미 썼다 — 미터 "요건 추출"에 보인다). 작업의 `output`은 24시간 뒤 비운다 | — |

**미리 보기 추출 실행의 기록**

- **엔드포인트**: Route Handler `POST /api/job-descriptions/extract-preview`, 동기(AI-01과 같은 경량 등급·15초 목표). 요청 `{rawText}`(1단계 확정 텍스트 — 가져온 텍스트든 붙여넣은 텍스트든 한 경로) → 서버가 문장 분할·`raw_text_hash`를 `create_application_project`와 **같은 코드**로 만들고 AI-01을 부른 뒤 서버 검증(`source_sids`가 그 분할 안에 있는지 등 — `apply_jd_extraction`과 같은 검사)을 한다. 응답 `{previewJobId, companyName, positionTitle, deadline, requirementCount}`.
- **`ai_jobs` 행**: `job_type = 'jd_extraction'`(새 job_type을 만들지 않는다 — 미터 기능 "요건 추출"과 프롬프트가 같다), **`target_type = 'jd_preview'`(새 값)**, **`target_id` null**, **`application_project_id` null**, `params = {raw_text_hash, sentence_count}`, `input_hash`(C-6 규칙 그대로 — 원문 해시 포함), `output` = 검증을 통과한 AI-01 결과 jsonb(`extraction`·요건 목록·`company_name`·`position_title`·`deadline`·`tech_keywords`), `provider`·`model`·`model_tier`·`connection_tier`·`prompt_version`은 보통 작업과 같다. 요청 범위 작업이라 일반 재시도 경로에 들어가지 않는다(다시 시도 = [다음]을 다시 누름 = 새 행).
- **CHECK 교체 **: 지금 `ai_jobs_jd_extraction_check`는 `jd_extraction`이면 `target_type = 'job_description' and target_id is not null and application_project_id is not null`을 강제한다 → **`… or (target_type = 'jd_preview' and (target_id is null) = (application_project_id is null))`**를 더한다(연결 전에는 둘 다 null, 연결 뒤에는 둘 다 채움). `target_type` 전체 값 목록 CHECK는 지금도 없다(그대로).
- **동시 실행 1개 인덱스**: `ai_jobs_in_flight_target_key (user_id, job_type, target_type, target_id)`는 `target_id` null이면 걸리지 않는다(NULLS DISTINCT) — 미리 보기는 요청 하나 안에서 끝나므로 막을 필요가 없다. `ai_jobs_in_flight_input_key`(같은 입력 해시 동시 1개)는 그대로 적용된다.
- **사용량 `ai_usage_records`**: 호출마다 1행, `feature = 'jd_extraction'`, `job_type = 'jd_extraction'`, `ai_job_id` = 미리 보기 작업, **`application_project_id` null**(컬럼은 이미 null 허용 — 지원 프로젝트 삭제 set null과 같은 모양). 새 `feature`·`call_key` 값 없음. 월 집계(2.9.5)는 지원 프로젝트를 보지 않으므로 변경 없음.
- **연결 (생성 때)**: `create_application_project`가 `p_preview_job_id`를 받으면 ① 소유자 = 나, `job_type = 'jd_extraction'`, `target_type = 'jd_preview'`, `status = 'succeeded'`, **아직 연결되지 않음**(`target_id is null`), `finished_at`이 24시간 안 인지 본다 — 하나라도 아니면 **오류가 아니라 "적용 안 함"**으로 처리하고 생성은 계속한다(반환 `preview_applied: false`, 사유 `preview_not_found`/`preview_expired`/`preview_mismatch`) ② 작업 행에 `target_id` = 새 JD id, `application_project_id` = 새 지원 프로젝트 id를 쓰고, 그 작업의 `ai_usage_records.application_project_id`도 같은 값으로 채운다(지원 건별 귀속). **연결은 원문이 달라 결과를 버린 경우에도 한다**(그 지원 건을 위해 쓴 토큰이다).
- **적용 (원문이 같을 때)**: **RPC가 `p_raw_text`로 다시 계산한 해시가 `params.raw_text_hash`와 같고 `jsonb_array_length(p_sentences) = params.sentence_count`이면**`apply_jd_extraction`과 **같은 내부 함수**로 같은 트랜잭션에서 요건·`extraction`·`tech_keywords`·`requirements_hash`·공급자·모델을 쓰고 `extraction_status = 'succeeded'`, `extraction_job_id` = 그 작업. 회사명·포지션명은 2단계 값(`user`)이 있으면 덮지 않고(빈 칸으로 왔을 때만 추출값 `ai`), **`deadline`은 `application_projects.deadline is null`일 때만**(2.6 규칙 그대로).
- **버림 (2단계에서 공고 내용을 고쳤을 때)**: 해시가 다르면 요건·`deadline`을 적용하지 않고 `extraction_status = 'pending'`으로 만든 뒤, 키가 있으면 **생성 직후 보통 AI-01 1회**(`target_type = 'job_description'`, 지금 경로 D-30)가 돈다. 이때도 사용자가 2단계에서 고친 회사명·포지션명은 덮지 않는다.
- **원문 정규화와 해시**: 미리 보기·생성·원문 수정(2.6.1) 세 경로가 **같은 서버 함수 하나**(`normalizeJdRawText`)로 원문을 정규화한 뒤 **그 결과 문자열 하나로** ① 문장 분할(`splitJdSentences`, AI C-2) ② `raw_text_hash`(sha256 hex) ③ 저장 `raw_text`를 만든다. 해시·분할·저장 원문이 같은 문자열이므로 **해시가 같으면 분할·`sid`·오프셋이 같다**(분할이 결정적 — C-2). 정규화 단계 : 줄바꿈 `\r\n`·`\r` → `\n`, 유니코드 NFC, 앞뒤 공백 제거. **안쪽 공백·빈 줄은 줄이지 않는다**(사용자 원문 모양을 바꾸지 않고, 분할 규칙이 이미 줄 앞뒤 공백을 다룬다 — 정규화된 문자열이 곧 저장 원문이라 오프셋이 어긋나지 않는다). 지금 코드(`src/server/services/application/write.ts`)는 입력 그대로 해시·분할한다 → 이 함수를 끼우는 것이 다(기존 JD 행은 다시 계산하지 않는다 — 해시 비교는 새 미리 보기에만 쓰인다). **DB는 보낸 `p_raw_text_hash`를 믿지 않고** 미리 보기 적용을 판단할 때 `p_raw_text`로 sha256을 다시 계산해 비교한다(`extensions.digest`, hex 소문자 — 서버 `sha256Hex`와 같은 표기). 생성 RPC는 `authenticated`가 직접 부를 수 있으므로 다른 원문에 미리 보기 해시를 붙여 결과를 적용하는 경로를 막기 위해서다. 문장 수가 다르면(분할 코드가 바뀐 배포 사이 등) `preview_mismatch`로 버린다.
- **쓰이지 않은 미리 보기 작업의 정리**: 연결되지 않은(`target_type = 'jd_preview' and target_id is null`) 작업은 `finished_at` + 24시간 뒤 **`output` → null, `step_outputs` → `'{}'`**(기존 `ai_jobs` 정리 크론에 규칙 1줄). **작업 행 자체는 다른 작업과 같이 90일 보관 뒤 지운다**지울 때 `ai_usage_records.ai_job_id`는 기존 복합 FK `on delete set null (ai_job_id)`로 비워지고 **사용량 행은 13개월 보관 그대로 남는다**(`application_project_id` null — 미터 "요건 추출"에 계속 보인다). 24시간 뒤 작업 행에 남는 것은 `params.raw_text_hash`·`input_hash`(해시, 원문 아님)와 공급자·모델·토큰 메타뿐이다. 탈퇴 때는 다른 작업·사용량 행과 함께 지워진다. 연결된 작업은 보통 `jd_extraction` 작업과 같다(`output` 유지, 90일). 별도 테이블·크론은 두지 않는다.
- 활성 공급자가 **없으면** 지금도 게이트를 통과해 추출 없이 만들어진다(D-30 — 이 경우는 결정과 무관하게 지금 되고 인자도 필요 없다). "서버가 readiness로 알아서 판정"은 성립하지 않는다(게이트가 바로 그 판정이다). 두 안의 데이터 경로: **(a) Q53-1 유지**변경 없음. **화면은 [다음]에서 막고 2단계로 넘어가지 않는다(UX S-14) — 생성 게이트는 그 사이 상태가 바뀐 경우의 대비용이다.** 키·동의를 고친 뒤에 만들 수 있다.
- **왜 결과를 서버 작업 행에 두는가 (문구 "모달이 들고 있다가 함께 보낸다"와 다른 점 — 리더 확인 요청)**: 모달이 요건 목록 전체를 들고 있다가 보내면 ① 서버가 `source_sids`·스키마를 다시 검증해야 하고 ② 화면이 보낸 값이 `origin = 'ai'`·공급자 배지를 단 요건으로 저장된다(출처 위조 경로). 작업 행은 사용량 기록 때문에 **어차피 생기고** `output` 컬럼이 이미 있다. 그래서 모달은 **`previewJobId` + 표시 값만** 들고, 정본 결과는 그 작업 행의 `output`에서 읽는다. "행 없이 상태를 서버에 두지 않는다"는 취지는 **지원 프로젝트·JD 행을 만들지 않는다**로 지킨다. 쓰이지 않은 미리 보기 `output`은 **24시간 뒤 비운다** (기존 `ai_jobs` 정리 크론에 규칙 1줄 — 작업 행 자체는 90일 보관 그대로). 리더가 "화면 보관"을 고집하면 대안은 `p_preview_extraction jsonb` + `p_preview_job_id`(서버가 작업 행의 `output_hash`와 대조) — 그래도 작업 행에 해시를 남겨야 한다.
- **생성 RPC 인자 추가 **: `create_application_project(p_id, p_raw_text, p_raw_text_hash, p_sentences, p_company_name, p_position_title, p_name, p_deadline, **p_source_url text default null**, **p_preview_job_id uuid default null**)` — 뒤에 붙여 기존 호출을 깨지 않는다. `p_source_url` 검사 실패는 **`invalid_source_url`**(400). 반환에 **`preview_applied`**(boolean)·**`preview_skip_reason`**(text 또는 null) 추가. 같은 `p_id` 재시도(`created: false`)는 지금처럼 기존 값을 돌려주고 미리 보기를 다시 적용하지 않는다(이미 연결된 작업은 `target_id`가 채워져 있다).

### 2.8 근거 (evidence_links)

| 항목 | |
|------|----|
| `source_type` | CHECK → `profile`, `experience`, `education`, `project`, **`project_deliverable`**, `skill`, `jd_requirement`, `jd_sentence`, `user_note`. **삭제**: `interview_answer` — 원본 테이블이 폐기되고 그 출처의 행은 지워지는 결과에만 달려 있어 함께 지운다. **삭제: `jd_requirement`**11.11 마이그레이션이 기존 행을 **변환 없이 지우고** 0행을 확인한 뒤 CHECK에서 뺀다. `profile`처럼 "남기고 새 행만 막는" 패턴은 쓰지 않는다. **`jd_sentence`는 `owner_type = 'insight'`에서만 허용**한다(자소서 근거에서 제외 — 아래 허용 출처). 최종 목록: `profile`(과거 행), `experience`, `education`, `project`, `project_deliverable`, `skill`, `jd_sentence`, `user_note` |
| `owner_type` | 전체 목록은 A.14. 그 소유자의 행은 결과와 함께 **지운다**`profile`·`draft_section`처럼 "행을 남기고 새 행만 막는" 패턴을 쓰지 않는다. 그 둘은 남는 결과의 근거 칩이었지만 이 행들은 보일 화면이 없다(AI 회신 3) |
| `source_field` — `project` | 공통 `name`, `period` / **소속 프로젝트** `situation`, `task`, `action`, `result`, `learnings` / **독립 프로젝트** `role`, `description`. 분류 3종(`project_type`·`experience_type`·`competencies`)과 `link_url`은 허용값이 아니다(AI C-1.2). insert 트리거가 프로젝트 종류와 필드가 맞지 않으면(소속에 `role`/`description`, 독립에 STAR) `invalid_evidence_source`로 거부 (AI V-2의 DB 방어) |
| `source_field` — `project_deliverable` | `title`, `body` |
| `source_field` — 그 밖 | `education`: `institution_name`, `program_name`, `education_type`, `enrollment_status`, `period`, `description` (변경 없음) |
| `source_locator` — `project_deliverable` | `body`면 **원문 마크다운의 `{start, end}`**(JS UTF-16 오프셋. 기준 문자열 = DB에 저장된 `body` 문자열 그대로 — 편집기 화면의 보이는 글자 위치가 아니다. 화면은 저장 문자열 오프셋을 편집기 위치로 바꿔 강조한다). 모델은 정규화 평문으로 인용하고 서버가 정규화 오프셋 지도로 원문 구간을 계산해 넣는다(AI C-1.1). 화면 S-44가 이 구간을 강조한다(UX A-7 — 구간 단위는 문자 범위). `title`이면 null |
| 회고 근거 표시 | 별도 플래그 컬럼 없음. `source_type = 'project' AND source_field = 'learnings'`이면 화면이 "배운 점" 칩으로 표시. V-8 검사는 저장 전에 끝난다 |
| `source_snapshot_at` | `project`는 **`projects.content_updated_at`**. 필드 단위는 아니어서 다른 STAR 필드 수정도 "변경됨"이 된다. `project_deliverable`은 산출물 행의 `updated_at` |
| `writing_chat_message` | **넣지 않는다**. 출처는 `structured_draft` 안에만 |
| `source_label` | 근거 칩의 저장 시점 출처 이름(≤ 300자). 컨텍스트 팩 별칭의 label을 저장 RPC가 옮긴다. **`education` 근거 = 교육 표시 이름**(2.3, `EDU-n` 별칭의 저장 라벨 — 이전 `institution_name` 원문). 둘 다 비면 라벨 없음(null) — 화면 대체 문구 "이름 없는 교육"은 저장하지 않는다. 같은 `input_hash`로 재사용되는 이전 결과의 근거는 저장 당시 라벨을 그대로 가진다. 모델 입력은 바뀌지 않는다. 기존 행은 마이그레이션 `20261113000200`이 백필: `source_type = 'education'`이고 원본 교육이 살아 있으며 표시 이름이 null이 아닌 행만 다시 계산, **원본이 삭제된 행은 그대로**, 행 삭제 없음. 다른 `source_type`(프로젝트 라벨은 부모 이름 없음)은 손대지 않는다 |

- **`source_type = 'profile'` 처리**

| 항목 | 결정 |
|------|------|
| CHECK 목록 | **`profile`을 빼지 않는다 → 그대로 둔다.** 과거 AI 결과에 이 값을 가진 행이 있고, CHECK에서 빼면 **기존 행이 제약을 위반**해 마이그레이션이 실패하거나(`validate`) 이후 모든 update가 막힌다 |
| 새 행 차단 | **insert 트리거**가 `source_type = 'profile'`이면 `invalid_evidence_source`(400)로 거부한다(기존 "원본·소유자 검사" 트리거에 한 줄). 부분 제약(`CHECK … NOT VALID`)도 같은 효과지만, 거부 코드를 다른 근거 오류와 같게 주려면 트리거 쪽이 낫다. 새 결과에서는 이 출처가 **생기지 않는다**(으로 프로필 값이 프롬프트에 없으므로 모델이 낼 수도 없다 — 트리거는 방어선이다) |
| 기존 행 | **지우지 않고 그대로 둔다.** `source_deleted_at`을 소급해 채우지도 않는다 — 원본 **데이터**가 지워진 것이 아니라 **원본 화면**(S-04)이 없어진 것이라 "원본 삭제됨"은 사실과 다르다. AI 요청 4의 권고(`achievement`처럼 "원본 삭제됨")는 **로 대체됐다**|
| 라벨·화면 | 칩 라벨·`source_label`은 **저장된 값 그대로** 보인다(UX C-01·C-02). **"원본으로 이동"만 비활성**— 갈 화면이 없다. 비활성 판정은 `source_type = 'profile'` 하나로 화면이 한다(새 컬럼·플래그 없음) |
| 소유자별 허용 출처 | 아래 표의 "커리어 6종"에서 **`profile`을 뺀다**(새 결과 기준 5종: `experience`·`education`·`project`·`project_deliverable`·`skill`). **소유자를 가리지 않는다**인사이트·자기소개서 문항의(소유자 정리) 저장 RPC 허용 목록이 모두 5종이고, insert 트리거의 거부 기준과 같다. 과거 행의 집계·읽기는 그대로 |

- 내 정보 값이 바뀌어도 과거 근거를 "변경됨"으로 만들지 않는다), `experiences`, `educations`, `projects`, **`project_deliverables`**, `skills`. `project_details`·`achievements`는 테이블과 함께 빠진다.
- 칩 라벨(UX C-01): `project` = "프로젝트 · {필드 표시명}", `project_deliverable` = "산출물 › {제목}".

- **서류 근거**

| 항목 | 확정 |
|------|------|
| `owner_type` | **`application_document` 신설**. 은 **CHECK 목록에 남기고**(이관으로 옮기지 못한 행이 제약을 위반하면 마이그레이션이 실패한다 — `profile` 선례) **insert 트리거가 새 행을 거부**한다(`invalid_evidence_source`). **운영 DB에 `draft_section` 근거 행이 0이고 11.8 4단계 가드가 그것을 확인하므로 같은 마이그레이션에서 CHECK에서 뺀다**(최종 값 `insight`·`chat_message`·`application_document`). CLA-Q6는 해당 없음으로 닫혔다 |
| `owner_id` | **서류 정본 행 id**(`application_documents.id`, soft).|
| `item_key` | 블록 근거 **`{slot}.blocks.{block_id}`**, 슬롯(섹션·문항) 단위 근거 **`{slot}.sources.{n}`**(≤ 200자 상한 안. 원천은 적용된 `replace_draft` 제안의 `sources[]` — 2.5.1). `slot` = `q_{n}`(2.5.0b — 블록 근거 `q_{n}.blocks.{block_id}`, 문항 근거 `q_{n}.sources.{n}`만 생긴다) — **슬롯 접두를 반드시 둔다**(한 서류에 섹션·문항이 여럿이라 `block_id`만으로는 유일하지 않다, AI 요청 2).|
| 쓰기 주체 | **사용자 세션 저장 RPC `save_application_document`**(invoker) 안의 내부 definer 헬퍼 `private.doc_replace_slot_evidence`. **사용자 경로가 `evidence_links`를 쓰는 첫 사례다**(A24 "결과 저장 RPC 안에서만"의 확장) — 사용자 세션에 직접 insert grant는 주지 않는다. 슬롯 단위로 전부 지우고 다시 넣는다 |
| 검증 분담 | V-1~V-9·숫자 가드·V-8은 **제안 단계**(초안 턴의 서버 검증)에서 돈다(AI 회신 14 — 저장 시점에는 검증 입력인 팩·인용 원문이 없다). 저장 RPC는 ① 원본 소유·존재(기존 insert 트리거) ② 허용 출처 목록 ③ `job_competency` 문항의 `learnings` 근거 거부만 본다 |
| 허용 출처 |인사이트는 AI-04의 입력 신호이지 근거 출처가 아니다. 기존 자소서의 `jd_sentence` 근거 행은 11.11이 지운다). **insert 트리거와 저장 RPC가 같은 목록을 쓴다**(규칙 그대로, `save_application_document`가 세 번째 호출자다) |
| 삭제 표시 | 변경 없음 — 커리어 원본이 지워지면 같은 트리거가 `source_deleted_at`·`quote` null을 찍는다("원본 삭제됨 규칙 현행대로") |

- 근거 규칙 변경 없음. 산출물 대화(AI-13)의 출처(사실·블록 출처)는 `structured_draft` 안에만 두고 `evidence_links`에 넣지 않는다. 저장된 산출물 본문은 지금처럼 `project_deliverable` 근거 원본이며, 저장 RPC가 본문을 바꾸면 `updated_at`이 올라 기존 근거가 "변경됨"이 된다.

| 항목 | 규칙 |
|------|------|
| 근거 저장 직전 원본 삭제 | 팩을 만든 뒤 저장 전에 원본이 지워지면 삭제 트리거가 이미 지나갔다. **insert 트리거**가 원본 행이 없으면 `quote = null`, `source_deleted_at = now()`로 저장한다("원본 삭제됨"). 다른 사용자·다른 지원 프로젝트 원본이면 `invalid_evidence_source`로 거부. `project_deliverables`도 대상 |
| `user_note` | `source_id` = **`application_documents.body` 안의 `question_id`**(uuid, soft — 이관에서 기존 `draft_sections.id`를 그대로 쓰므로 값이 바뀌지 않는다). 테이블 행이 아니라 jsonb 안 원소라 **"문항이 없으면 원본 삭제됨" 판정을 트리거가 할 수 없다** → **저장 RPC가 판정하고 트리거는 모양만 본다**. 같은 지원 프로젝트가 아니면 거부, 인용은 저장 시점 문장 |
| `jd_sentence` | `source_locator {sid, start, end}`는 그 문장 범위 안의 부분 구간 허용(오프셋 JS UTF-16). **JD 근거의 유일한 출처 — 인사이트 근거에서만.** `source_id` = `job_descriptions.id`, `source_label` = 그 문장 앞 40자 (UX AI-5). **근거 행 하나 = 문장 하나**: 한 항목이 여러 문장을 근거로 들면 문장마다 행이 따로다(칩 여러 개). 인사이트 요건 행의 "공고 원문" 링크는 근거 행이 아니라 결과 jsonb의 `requirement_matches[].sids` 전체를 한 번에 강조한다 |
| 소유자별 허용 출처 |소유자 정리). **insert 트리거와 저장 RPC 허용 목록이 같은 5종을 쓴다**(둘이 어긋나면 트리거만 거부하는 모순이 생긴다). `job_competency` 문항은 **`source_type = 'project' AND source_field = 'learnings'`** 근거를 RPC가 거부(V-8 DB 방어, `project_detail.learnings`에서 변경) |
| 쓰기 주체 | **결과 저장 RPC 안에서만**(소유·세대 검사). `app_ai_writer`의 직접 INSERT 권한 없음(5장, A24). 서류 근거는 **사용자 세션 저장 RPC**(`save_application_document`) 안의 definer 헬퍼가 쓴다 — 위 "서류 근거" 표 |
### 2.9 AI 작업·사용량 미터

> 남는 것은 사용자 화면의 **사용량 미터**(F-AI-07)를 위한 호출 단위 토큰 기록과 가격표다. 품질·안전 목적 제한(D-34 유지분)은 2.9.4.

#### 2.9.1 ai_jobs

| 컬럼 | |
|------|---------|
| `job_type` | CHECK에 **`key_verification`** 추가(F-AI-01·02 확인 호출도 같은 실행·기록 경로). 전체: `jd_extraction`, `insight`, `career_description`, `draft_source_ranking`, `cover_letter`, `writing_chat_turn`, `key_verification`, (Should) `writing_assist`, `chat_reply`. **CHECK 값은 그대로 두고 `career_description`·`cover_letter`의 뜻이 바뀐다**: "초안 1건 생성" → **"서류 작성 대화의 턴 1회"**. 합쳐서 `writing_chat_turn`으로 보내지 **않는다**사용량 `feature` 판정을 한 컬럼으로 끝내기 위해서다(합치면 판정이 `call_key` 문자열에 의존하고 C-13.1의 두 행이 섞인다). "대화 턴"을 세는 뷰·분석은 **`job_type in ('writing_chat_turn','career_description','cover_letter')`**로 봐야 한다. **`career_description`·`draft_source_ranking`은 CHECK에 남기고 새 행을 만들지 않는다**과거 행(옛 초안 생성 작업, 90일 보관)이 CHECK를 위반하지 않게 하는 `profile` 선례다. 서류 턴의 새 행은 `cover_letter`뿐이다. CHECK에서 빼는 것은 남은 행이 0이 된 뒤의 별도 판단. **조합 CHECK**(`target_type = 'writing_chat'`이면 `job_type in ('career_description','cover_letter')` ⇒ `application_project_id` not null — 아래 `target_type` 행·11.8 #3)도 **목록을 그대로 둔다**그 조합의 `career_description` 행은 0개라 무해하고, 값을 뺄 때 두 CHECK를 함께 고치면 된다. 빼도 되는 시점: `ai_jobs`는 마지막 `career_description`·`draft_source_ranking` 행이 90일 정리로 사라진 뒤, `ai_usage_records`(`feature`·`job_type`)는 13개월 뒤(그때도 별도 판단). "대화 턴" 집계 식은 과거 행 때문에 `career_description`을 계속 포함한다 면접 2값(질문 생성·채점) 삭제 → **9값**. 기존 행은 drop 마이그레이션이 지운다. `ai_usage_records.job_type` CHECK도 **같은 목록**이라 함께 바꾼다. **`jd_extraction`도 CHECK에 남기고 새 행을 만들지 않는다**(선례). 만드는 경로(라우트 2개·`begin_jd_extraction`·미리 보기)가 모두 지워지므로 DB 가드는 두지 않는다. 진행 중이던 행은 11.11이 **`status = 'canceled'`·`error_code = 'canceled'`**로 닫는다(기존 값 — 사용자 중단과 같음. `canceled`는 종료 상태라 재시도 경로에 들어가지 않는다). 새 작업을 만드는 값 = `insight`·`cover_letter`·`writing_chat_turn`·`key_verification`(+ Should 2) |
| `provider` | **신설**, not null, CHECK in (`openai`, `gemini`, `anthropic`). **실행 시작 시점의 활성 공급자**. 진행 중(`running`)에는 바뀌지 않는다(F-AI-03 (2): 공급자 변경은 다음 실행부터). 같은 행 다시 시도(`failed → queued`)는 다음 실행이므로 그 시점 활성 공급자로 갱신한다(2.9.1, **A1 변경**) |
| `model_tier` | **신설**, CHECK in (`light`, `default`, `heavy`) |
| `connection_tier` | **신설**, CHECK in (`free`, `paid`). 시작 시점 키의 등급. 무료면 순차 실행 경로(AI C-12) |
| `retry_count` | `attempt_count` 이름 변경. 공급자 원인(1·6)과 시스템 원인 자동 재시도 합계 |
| `next_run_at` | **신설**, timestamptz null. 재시도·순차 단계의 다음 실행 예약 시각(스케줄러 내부용). 함수 안에서 기다리지 않는다(AI C-12) |
| `retry_wait_total_ms` |작업 전체의 재시도 대기 누적(ms). 함수 실행이 여러 번에 나뉘어도 합산되며, 120초(AI C-12 작업당 상한) 이상이면 더 재시도하지 않고 마지막 원인으로 종료 |
| `progress` | `{stage, done, total, waiting_retry_until}` — `waiting_retry_until`(신설 키)은 재시도 대기 중 화면 "한도 대기 중 n초"용 |
| `error_code` | CHECK 값 교체(AI C-11.1 + 아래 1개): 공급자 원인 `rate_limited`, `daily_quota_exhausted`, `billing_required`, `key_invalid`, `model_not_available`, `provider_unavailable`, `input_too_long`, `safety_blocked` / 키 상태 `key_missing` / 시스템 `schema_invalid`, `timeout`, `stalled`, `canceled`, `insufficient_data`, `not_a_jd`(**과거 행만**CHECK와 `error_category` 식에 남긴다. 빼면 generated 식 재작성 + 과거 행 위반. 새로 내는 곳 없음, AI C-11). **삭제**: `model_unavailable`(→ `model_not_available`), `refused`(→ `safety_blocked`) |
| `error_category` | generated stored, **값 재정의**(AI C-11.1): `provider_limit`(rate_limited, daily_quota_exhausted) / `user_account`(billing_required, key_invalid, key_missing, model_not_available) / `transient`(provider_unavailable) / `input`(input_too_long, safety_blocked, insufficient_data, not_a_jd) / `system`(schema_invalid, timeout, stalled, canceled). 운영 실패율(PRD 6.6)은 `provider_limit`·`user_account`를 뺀다 |
| `failure_cause` | **신설, generated stored**화면 F-AI-08 7원인: `rate_limited` / `daily_quota_exhausted` / `billing_required` / `key_invalid` / `model_not_available` / `provider_unavailable` / `input_rejected`(input_too_long, safety_blocked). 그 외 코드는 null(시스템 원인 → ST-AI-FAILED 문구는 `error_category`) |
| `quota_resets_at` | **신설**, timestamptz null. `daily_quota_exhausted`일 때 공급자 일일 한도 초기화 시각(UTC 저장, 화면은 KST 변환, AI C-11.2 규칙) |
| `retry_after` | **신설**, timestamptz null. 최종 실패가 `rate_limited`·`provider_unavailable`일 때 사용자에게 안내할 "이 시각 이후 다시 시도" |
| `input_hash` | 재사용 해시에 **`provider`·`model` 포함**(C-6). 인덱스 `(user_id, application_project_id, job_type, provider, input_hash) where status = 'succeeded'` |
| 키 | **작업 행에 키(원문·암호문)를 두지 않는다.** 실행 단계마다 2.11.2 경로로 받아 복호화(NFR-KEY-03) |
| `output` | 과 같음(`draft_source_ranking` 전용 — — 과거 행만). **AI-11이 경력기술서와 함께 빠져 새 `draft_source_ranking` 행이 생기지 않고 `document.source_ranking`도 폐기다**(2.5.0b) — 컬럼·과거 행은 그대로 |
| `step_outputs` | (구현 반영), jsonb not null default `'{}'`. 단계 이름 → 완료된 단계 결과(AI C-6 "완료 단계 보존, 실패 단계부터 재실행"). `_meta`에 무료 등급 부분 결과(`partials`)·수동 재시도 대기 기준(`waitBase`, `retries`)을 둔다. `app_ai_writer`만 읽고 쓴다(사용자 select 권한 없음 — 검증 전 출력이 있을 수 있음). 보관은 작업과 같은 90일 |
| `run_generation` | (구현 반영), integer 내부 컬럼. 실행 세대. 수동 재시도·멈춤 처리 뒤 되살아난 이전 실행기가 결과를 덮어쓰지 못하게 한다. `retry_count`(재시도 횟수 누계, 화면·명세용)와 별개. 화면 노출 없음 |
| `target_type` | (구현 반영) 값: `writing_chat`(`writing_chat_turn`, `career_description`·`cover_letter`도 이 값 — `target_id` = 대화 id), `application_project`(`insight`, `draft_source_ranking`), `job_description`(`jd_extraction` — 과거 행만), 과거 행만 — `ai_jobs_jd_extraction_check`는 그대로 둔다(옛 행 위반 방지), 새 행 없음 (`jd_extraction`의 미리 보기 — `target_id`·`application_project_id`는 연결 전 null, 연결 뒤 채움, 2.6.2), ·,. `key_verification`의 대상은 키 행 . `application_project_id` CHECK 완화: 현행 "`target_type = 'writing_chat'`이면 `application_project_id is null`"은 서류 턴을 막는다(서류 턴은 사용량·보드 귀속을 위해 지원 프로젝트에 묶인다). 새 규칙 — `target_type = 'writing_chat'`이고 `job_type = 'writing_chat_turn'`이면 null, `job_type in ('career_description','cover_letter')`이면 not null|

- **동시 실행 1개 (D-34 유지)**: `unique (user_id, job_type, target_type, target_id) where status in ('queued','running')`. `insight`처럼 대상이 지원 프로젝트인 작업은 `target_type = 'application_project'`.
- **상태 전이**: 트리거가 검사한다. `succeeded`·`canceled`는 종료(되돌릴 수 없음). `failed → queued`만 허용(수동 재시도 = 같은 행, `error_code`·`finished_at`을 비우고 `run_generation` 증가. `provider`·`model`·`model_tier`·`connection_tier`는 활성 값으로 갱신하고, 기록된 값과 다르면 `step_outputs`를 비우고 그 작업이 저장한 결과 행도 모두 다시 열며, 같으면 `step_outputs`를 유지하고 실패한 결과 행만 다시 연다 — 아래 A1 변경·R-63). 그 밖은 `invalid_ai_job_transition`.
- 진행 중(`running`) 작업만 시작한 공급자로 끝까지 간다(공급자 변경은 다음 실행부터 — 다시 시도는 다음 실행이다).

  | 경우 | 해당 동작 | 작업 행 | 공급자·등급 |
  |------|-----------|---------|-------------|
  | (1) **같은 행 다시 시도** | 공용 라우트 `POST /api/ai-jobs/{id}/retry`(7장). 비동기 작업 `insight`의 `failed` 행(입력 원인 실패 제외 — 아래 R-69) | 같은 행 `failed → queued`(위 상태 전이). **`provider`·`model`·`model_tier`·`connection_tier`를 활성 값으로 갱신**.| **현재 활성 공급자·등급**. 결과 행의 `provider`·`model`·`model_tier`·`connection_tier`도 이 실행 값으로 기록(2.7). 거부 코드는 2.11.7 경로 ② |
  | (2) **새 작업 시작** | **인사이트 "다시 생성"**(F-P2-07, 새 `insight` 작업 행 + 새 `insights` 버전 행 `version_no + 1`, 성공하면 `is_latest`가 새 버전으로 옮겨 이전 인사이트를 대체하고 이전 버전 행은 남음 — A.8 버전 규칙, 리뷰 R-65), 요청 범위 작업(**서류는 자소서 턴(`cover_letter`)만 — `career_description`·`draft_source_ranking`은 과거 행**)의 다시 생성(같은 생성 라우트를 다시 부름), AI 작성 대화 "다시 보내기"(새 턴 작업) — 새 작업 경로 두 개 삭제 | 새 행(이전 실패 행은 그대로 남음) | **현재 활성 공급자·등급**. 결과 메타는 새 작업 값으로 기록(2.7).|

  - 두 경우 모두 공급자는 같다(활성). 차이는 작업 행을 새로 만드느냐, 같은 행을 다시 여느냐(`run_generation` 증가)뿐이다.
  - **같은 행 다시 시도 대상이 아닌 작업 (409 `ai_job_not_retryable`, 리뷰 R-69, 구현 42f7611과 같음)**: 경우 (1)의 공용 라우트는 아래 작업을 받지 않는다.
    - **요청 범위 작업 유형**: `jd_extraction`(과거 행만), `draft_source_ranking`, `career_description`, `cover_letter`, `key_verification`, `writing_chat_turn`(그리고 생산자가 아직 없는 Should 값 `writing_assist`·`chat_reply`). 각 생성 라우트를 다시 부른다(경우 (2)). 서류 턴의 "다시 생성 = 생성 라우트 재호출"은 **대화 턴 다시 보내기**(`POST …/turns?retry=1`)로 대체된다 — `cover_letter`도 이제 턴 작업이다(`career_description`·`draft_source_ranking`은 과거 행만).
    - **입력 원인 실패**(`error_category = 'input'`): `input_too_long`, `safety_blocked`, `insufficient_data`, `not_a_jd`(과거 행만). 같은 입력으로 같은 행을 다시 돌리면 같은 원인으로 실패하므로, 입력을 고친 뒤 **새 실행**(인사이트 "다시 생성" — 경우 (2))으로 간다. 고칠 입력이 공고 원문이면 2.6.1 RPC로 고친다.
    - **`failed`가 아닌 종료 행**(`succeeded`·`canceled`)과 `error_code`가 없는 행, 결과 대상(인사이트의 지원 프로젝트)이 없어진 행.
    - `queued`/`running` 행은 거부하지 않고 그 작업을 따라간다(202 `inProgress: true`).
  - **경로 ② 전체 판정 순서**(구현 `retryJob`·`retry_ai_job` 기준, 2.11.7): 작업 없음 404 `not_found` → 작업이 진행 중이면 그 작업을 따라감(202 `inProgress`) → **`ai_job_not_retryable`(연결 게이트보다 먼저)** → `key_missing` → `key_invalid` → `ai_consent_required` → `ai_connection_changed` → 같은 대상의 다른 작업이 진행 중이면(진행 중 unique 위반) 그 작업을 따라감(202 `inProgress`). 경쟁으로 RPC가 행을 옮기지 못했으면(`requeued: false`) 그 사이 진행 중이 된 경우 따라가고, 아니면 `ai_job_not_retryable`.
  - **결과 행 다시 열기 — RPC 동작**: 공급자·등급 비교와 결과 행 다시 열기는 **`retry_ai_job` 안에서** 작업 행 갱신(`failed → queued`)과 **같은 트랜잭션**으로 한다(잠금 순서 `application_projects` → `ai_jobs`).
    - **다르면**(활성 공급자 또는 등급이 작업 행 값과 다름, `restarted = true`): 그 작업(`ai_job_id`)이 쓴 결과 행을 새 `run_generation`으로 바로 다시 연다. 다시 연 행에는 새 공급자 메타를 기록한다(다시 실패해도 새 공급자가 보임).
      - `insight`: 그 작업의 `failed` `insights` 행 → `generating`.
      - **이미 끝난 결과 묶음은 그대로 둔다** : 인사이트 `ready`. `complete_*`는 성공했는데 작업 행 완료만 실패한 경우에만 생긴다.
      - 해당 행의 `evidence_links`는 새 결과를 저장하는 `complete_*` 안에서 교체한다.
    - **같으면**: `step_outputs` 유지(단계 출력·`_meta.partials`), `_meta`만 새 실행 값. 이전 세대에서 실패한 행만 `begin_*`/`save_*`/`complete_*`가 실행 중에 다시 연다(세대 검사, 기존 방식). 성공 행은 그대로.
    - `complete_*`는 세대 검사로 **이번 세대로 다시 열린 행만** 덮어쓴다. 이전 세대 실행기의 늦은 완료는 `stale_run`으로 버린다. 결과 행의 공급자 메타는 이번 실행 값으로 기록한다(2.7).
  - 경우 (1)에서 호출당 재시도 횟수·120초 대기 예산은 새로 시작하고, `retry_count`·`retry_wait_total_ms` 컬럼은 작업 전체 누계로 계속 는다.
  - `input_hash`는 `provider`·`model`을 포함하므로(위) 공급자가 바뀐 다시 시도는 이전 해시로 재사용되지 않는다. 구현(42f7611): `retry_ai_job`이 공급자나 모델이 바뀌면 `input_hash`를 null로 비우고, 실행기가 새 값을 쓸 수 있다(`app_ai_writer`의 `input_hash` update).
  - 화면: "처음 실행한 {공급자}로 다시 해요"·"실패한 작업의 다시 시도는 원래 공급자로" 안내는 없앤다. 다시 시도 버튼 옆 배지는 활성 공급자를 보이고, 작업에 기록된 공급자와 다르면 "{활성 공급자}로 처음부터 다시 해요"를 붙인다(UX C-20·S-40 담당).
  - **구현됨 (backend R2, 42f7611, 2026-11-06)**: 활성 공급자·등급으로 작업 행 메타 갱신, 다르면 `step_outputs` 비움과 결과 행 다시 열기(위 RPC 동작), 경로 ② 판정 순서와 `ai_connection_changed`(2.11.7), 공급자 변경을 `failed → queued` 밖에서 막는 가드 트리거.
- 실행 단계마다 RPC **`check_ai_run_allowed(ai_job_id)`**(`app_ai_writer`, security definer)로 키·동의를 다시 확인한다. 동의 필요면 `key_missing`, 키 무효면 `key_invalid`로 끝난다(공급자 호출·사용 기록 0). 경로별 코드는 2.11.7.
- 보관 90일. 정리 때 결과 행의 `ai_job_id`는 FK `set null`로 비워진다(그 행의 `updated_at`도 바뀐다).

#### 2.9.2 ai_usage_records

- 설명: **공급자 호출 1회(재시도 각 시도 포함) = 1행.** 공급자가 보고한 토큰과 기록 시점 가격표로 계산한 예상 비용. 콘텐츠(프롬프트·응답)는 없다. 차감·예약 개념 없음.

| 컬럼 | 타입 | 제약 | 설명 |
|------|------|------|------|
| `occurred_at` | timestamptz | not null | 호출 완료 시각 |
| `period_month` | date | not null | 달력 월 KST 1일 (`date_trunc('month', occurred_at at time zone 'Asia/Seoul')`) |
| `feature` | text | not null, CHECK in (`jd_extraction`, `insight`, `career_description`, `cover_letter`, `writing_chat`, `key_verification`, `writing_assist`, `chat_reply`) | 미터 표시 기능. 기존 면접 행은 drop 마이그레이션이 지운다 — 이번 달 미터 합계가 그만큼 줄어든다. 자소서 글자 수 보정은 `cover_letter`에 포함(`career_description`은 과거 행만 — 경력기술서·AI-11 폐기). 산출물 작성 대화(AI-13)도 **`writing_chat`**(미터 "AI 작성 대화", STAR·산출물 합산 — AI DA-16·PRD PP-5). 새 값 없음, CHECK 변경 없음. 작업은 같은 `ai_jobs.job_type = 'writing_chat_turn'`·`target_type = 'writing_chat'`, `progress.stage`에 `compose`·`validate` 추가(jsonb 앱 상수, DB CHECK 없음). **저장은 그대로다**서류 작성 대화의 정리·응답·초안·글자 수 보정 호출 **모두** `career_description`·`cover_letter`로 기록되고 `writing_chat`으로 새지 않는다(AI 회신 8). **새로 성립하는 조합**: `feature = 'career_description'`/`'cover_letter'`이면서 `job_type`도 같은 값이고 **`target_type = 'writing_chat'`·`application_project_id` not null**(지금 본문은 `writing_chat`만 그 `target_type`을 쓴다고 적혀 있었다). 원천은 AI C-13.1 조합 표. **`career_description`은 과거 행 보존용으로 CHECK에 남기고 새 기록을 만들지 않는다**서류 대화의 모든 호출은 `cover_letter`다. 표시 5행의 "자기소개서 작성 AI 채팅"은 새 기록 기준 `cover_letter`만이고 과거 `career_description` 행은 같은 행에 그대로 합산된다(CHECK·응답 변경 없음). **`jd_extraction`도 과거 행만**CHECK에 남기고(13개월 보관) 새 기록 없음. `get_ai_usage_summary`는 과거 행을 `providers[].features[]`에 **그대로** 돌려준다(RPC·응답 변경 없음 — UX가 기록이 있을 때만 "JD 요건 추출(종료)" 행을 그린다, UX DM-8). 미리 보기로 생긴 `application_project_id` null 행도 그대로 |
| `job_type` | text | not null | `ai_jobs.job_type`과 같은 값 |
| `ai_job_id` | uuid | null (soft) | 작업은 90일 뒤 정리되지만 기록은 남는다 |
| `call_key` | text | null | 작업 안 단계(예: `insight.match.2`(새 행은 단계 1 한 호출이라 `insight.match.1`뿐), `writing_chat.turn.7.extract`, 산출물 초안 `writing_chat.turn.7.compose`). 서류 턴은 / **`cover_letter.turn.{n}.{extract\|reply\|compose\|adjust_length}`** / — 경력기술서·AI-11 키는 새로 생기지 않는다 |
| `application_project_id` | uuid | null, 복합 FK → `application_projects on delete set null (application_project_id)` | 지원 프로젝트를 지워도 기록은 남는다 |
| `provider` | text | not null, CHECK in (`openai`, `gemini`, `anthropic`) | |
| `model` | text | not null | 실제 호출 모델 ID |
| `model_tier` | text | not null, CHECK in (`light`, `default`, `heavy`) | |
| `connection_tier` | text | not null, CHECK in (`free`, `paid`) | 호출 시점 등급 |
| `input_tokens` | integer | not null default 0 | 캐시되지 않은 입력 |
| `cached_input_tokens` | integer | not null default 0 | 캐시 읽기 |
| `cache_write_tokens` | integer | not null default 0 | 캐시 쓰기(Claude) |
| `output_tokens` | integer | not null default 0 | 사고 토큰 포함 |
| `reasoning_tokens` | integer | null | 그중 사고 토큰(공급자가 따로 보고할 때, 표시용) |
| `usage_source` | text | not null, CHECK in (`provider_reported`, `unavailable`) | 실패 응답에 토큰 정보가 없으면 `unavailable` + 토큰 0 |
| `outcome` | text | not null, CHECK in (`succeeded`, `failed`) | 실패도 토큰이 보고되면 집계(F-AI-07 (7)) |
| `error_code` | text | null | `outcome = 'failed'`일 때 `ai_jobs.error_code`와 같은 값 |
| `price_table_version` | text | not null | 계산에 쓴 가격표 |
| **`input_cost_usd`** | numeric(12,6) || 입력 쪽 비용(비캐시 입력 + 캐시 읽기 + 캐시 쓰기). 화면 "입력 비용" 열 |
| **`output_cost_usd`** | numeric(12,6) || 출력 쪽 비용(사고 토큰 포함). 화면 "출력 비용" 열 |
| `estimated_cost_usd` | numeric(12,6) | not null | AI C-13 식. 기록 시점 값, 가격표가 바뀌어도 다시 계산하지 않음. 무료 등급도 유료 환산 값. **`input_cost_usd + output_cost_usd`와 같아야 한다**기존 컬럼은 합계로 남긴다(과거 행·분석 호환) |

- 공통 컬럼 중 `updated_at` 없음(불변).
- 동일 입력 재사용으로 호출하지 않은 경우는 기록하지 않는다.
- RLS: select 본인. insert는 `app_ai_writer`(작업 실행 경로)만. **`app_ai_writer`도 본인 행 select**. update·delete 없음(보관 정리·탈퇴만).
- 인덱스: `(user_id, period_month, feature)`, `(user_id, period_month, provider)`. 교차 집계가 주 조회가 되므로 **`(user_id, period_month, provider, feature)`를 더하고** 앞의 두 개는 둔다(월 합계·공급자 합계가 여전히 이 인덱스로 돈다).
- **입력·출력 비용 분리**: 새 화면의 표는 **입력 비용 / 출력 비용**을 열로 나눠 보이는데(UX 요청 4), 현행은 합계 `estimated_cost_usd` 하나뿐이라 **조회 시점에 나눌 수 없다**(기록 시점 가격표로 계산한 값이고, 장문 구간·캐시 단가가 섞여 토큰 수로 역산할 수 없다). 그래서 **기록 시점에 두 값을 따로 저장한다**.
  - 기록 경로(공급자 호출 후 insert)가 AI C-13 식을 입력 쪽·출력 쪽으로 나눠 계산해 세 값을 함께 넣는다.
  - **기존 행 백필** : `price_table_version`·`model`·토큰 수가 모두 남아 있으므로 그 가격표 행으로 **다시 계산해 채운다**(`price_table_version = 'unpriced'`면 둘 다 0). 계산 결과 합계가 저장된 `estimated_cost_usd`와 어긋나면 **`estimated_cost_usd`는 고치지 않고** 입력·출력만 넣는다(과거 기록의 합계는 당시 값이 맞다). 백필하지 않는 쪽(둘 다 0)도 가능하지만 지난달 표가 비어 보인다.
  - 화면 "토큰 수 보조 표기"는 기존 토큰 컬럼 그대로다.
- **보관: 13개월** (월 선택 조회와 1년 추세 여유). 키를 지워도 남는다(콘텐츠 없음). 탈퇴 시 삭제.
- 가격표에 없는 모델의 호출은 `price_table_version = 'unpriced'`, `estimated_cost_usd = 0`으로 기록.
- 지원 프로젝트 삭제와 겹쳐 FK 위반이 나면 `application_project_id = null`로 다시 넣는다(4.1 "기록 유지"와 같은 결과).

#### 2.9.3 ai_price_tables

| 컬럼 | 타입 | 설명 |
|------|------|------|
| `id` | uuid | PK, `user_id` 없음 |
| `version` | text | 가격표 버전(예: **`v2026-10-28`**, 리뷰 라운드 2). `unique (version, provider, model)` |
| `effective_from` | date | 적용 시작일. 기록 시 `effective_from <= 오늘`인 최신 버전 사용 |
| `provider` | text | `openai` / `gemini` / `anthropic` |
| `model` | text | 모델 ID |
| `input_usd_per_mtok` | numeric(10,4) | 100만 토큰당 입력 단가 |
| `cached_input_usd_per_mtok` | numeric(10,4) null | 캐시 읽기 단가 |
| `cache_write_usd_per_mtok` | numeric(10,4) null | 캐시 쓰기 단가(Claude) |
| `output_usd_per_mtok` | numeric(10,4) | 출력 단가(사고 토큰 포함) |
| `long_context_threshold_tokens` | integer null | 장문 구간 시작 토큰 수(있는 모델만) |
| `long_context_input_usd_per_mtok` / `long_context_output_usd_per_mtok` | numeric(10,4) null | 장문 구간 단가 |
| `long_context_cached_input_usd_per_mtok` | numeric(10,4) null | (구현 반영): 장문 구간 캐시 읽기 단가(OpenAI 등) |
| `long_context_cache_write_usd_per_mtok` | numeric(10,4) null | (구현 반영): 장문 구간 캐시 쓰기 단가(Claude Haiku 등) |
| `source_checked_at` | date | 공급자 가격 페이지 확인일(화면 "기준일") |

- **버전 문자열 규칙은 AI C-13의 `v{YYYY-MM-DD}`를 그대로 쓴다**. 시드의 첫 버전은 AI C-13과 같은 **`v2026-10-28`**이고 예정 버전은 `v2026-12-01`·`v2027-01-01`이다. 같은 날 가격표를 두 번 고쳐야 하면 접미사를 붙이지 않고 새 날짜 버전을 쓴다.
- 비용 계산: 입력이 `long_context_threshold_tokens`를 넘으면 `long_context_*` 단가를 쓰고, 장문 캐시 단가가 null이면 일반 캐시 단가를 쓴다(AI C-13 식 반영 대상).

- RLS: select 인증 사용자 전체. 쓰기 운영자만. 행은 고치지 않고 새 버전을 추가한다(과거 기록의 기준 보존).

#### 2.9.4 품질·안전 제한 (D-34 유지분의 데이터 표현)

| 제한 | 데이터 표현 |
|------|-------------|
| **산출물 대화 초안 생성 횟수**·**서류 대화 초안 제안 횟수** | 대화당 6회 (AI 7.4, PRD 품질 목적 제한) — `structured_draft.draft_count`, `apply_structured_draft_patch`가 6에서 `writing_chat_draft_limit_reached`(409)로 거부, 서버가 초안 턴 시작 전에도 검사. **서류도 대화당 6회**(슬롯별이 아니다 — 2.5.0b, AI 회신 12·UX AI-5). 확정안(RAG 전까지 전체 팩)에서 이 상한이 실질 비용 천장이다(초안 턴이 서류 대화 비용의 **약 81%**(그중 약 60~70%가 출력), **AI 명세 7.3a 재계산값**) |
| **서류 슬롯 수** | 문항 **≤ 5**`save_application_document`가 검사(4.5 "서류" 행). DB CHECK로도 둘 수 있으나 jsonb 안이라 저장 RPC 검사를 정본으로 한다 |
| AI 작성 대화 메시지 상한 40(사용자 + AI 합계, **시작 인사 제외**A5) | **`writing_chats.message_count` `CHECK (message_count <= 40)`**(D-34 확정, PRD 요청 7) + RPC `append_writing_chat_message` 사전 검사(`message_count ≤ 38`일 때만 사용자 메시지 접수, 2.5). 상한에 닿으면 `status = 'closed'`(열람·반영만), 이어 하려면 같은 프로젝트의 새 대화 |
| 입력 길이 상한 | 각 컬럼 길이 CHECK(공고 원문 50,000자, 문항 메모 300자, 답변 5,000자, 메시지 4,000자) |
| 같은 대상 같은 AI 작업 동시 1개 | `ai_jobs` partial unique(2.9.1) |
| 동일 입력 재사용 | `input_hash`(공급자·모델 포함) 인덱스 |
| 서버 남용 방지 요청 제한 | DB 밖(앱·엣지 미들웨어). 사용자에게 "한도"로 노출하지 않음 |

#### 2.9.5 월 집계 RPC `get_ai_usage_summary(period_month date default 이번 달 KST, include_previous boolean default false)` — **응답 교체 **

- security invoker(본인 RLS). 시그니처는 그대로, **응답 모양이 바뀐다**: 현행 `by_feature`(교차 없는 기능별) + `by_provider`(교차 없는 공급자별)를 **공급자 × 기능 교차 집계 `providers[]`로 대체**한다. 화면이 공급자 탭 하나를 고르면 그 공급자의 기능별 표를 보이기 때문이다(UX S-42).

```json
{
  "period_month": "2026-11-01",
  "as_of": "2026-11-05T09:00:00Z",
  "totals": { "input_tokens": 0, "cached_input_tokens": 0, "cache_write_tokens": 0, "output_tokens": 0,
              "input_cost_usd": 0, "output_cost_usd": 0, "estimated_cost_usd": 0, "calls": 0, "failed_calls": 0 },
  "providers": [
    {
      "provider": "gemini",
      "connection_tiers": ["free"],
      "totals": { "input_tokens": 0, "cached_input_tokens": 0, "cache_write_tokens": 0, "output_tokens": 0,
                  "input_cost_usd": 0, "output_cost_usd": 0, "estimated_cost_usd": 0, "calls": 0, "failed_calls": 0 },
      "by_feature": [
        { "feature": "insight", "input_tokens": 0, "cached_input_tokens": 0, "cache_write_tokens": 0, "output_tokens": 0,
          "input_cost_usd": 0, "output_cost_usd": 0, "estimated_cost_usd": 0, "calls": 0, "failed_calls": 0 }
      ],
      "price_table_versions": [ { "version": "v2026-10-28", "source_checked_at": "2026-10-28" } ]
    }
  ],
  "price_table_versions": [ { "version": "v2026-10-28", "source_checked_at": "2026-10-28" } ]
}
```

| 항목 | 규칙 |
|------|------|
| `providers[]` | **그 달에 기록이 있는 공급자만**(기록 없는 공급자는 행 없음 — 화면은 탭을 보이고 빈 상태를 쓴다, UX). 정렬은 `ai_providers.display_order` |
| `providers[].by_feature` | **저장되는 `feature` 값 그대로**(그 공급자·그 달에 기록이 있는 값만). 화면 **5행**묶음을 **RPC가 하지 않는다**(아래) |
| `providers[].connection_tiers` | 그 달 기록에 나타난 등급 목록(`["free"]`, `["paid"]`, 또는 둘 다 — 달 중간에 등급을 바꾸면 둘이 된다). 무료 등급 안내(F-AI-07 (5))의 **현재 상태**는 활성 키의 `connection_tier`를 보고 판단한다(`ai_provider_keys_public`, 같은 화면이 이미 읽는다) — 지난 기록의 등급과 현재 등급은 다를 수 있다 |
| `providers[].price_table_versions` | 그 공급자 기록에 쓰인 가격표 버전·기준일. 최상위 `price_table_versions`는 그 달 전체 목록(기존 그대로, 화면 하단 안내) |
| 비용 열 | `input_cost_usd`·`output_cost_usd`를 **저장 컬럼에서 그대로 더한다**(2.9.2 신설). `estimated_cost_usd`는 합계로 함께 돌려준다 |
| `include_previous` | **그대로 유지**: `true`면 `"previous_month": {period_month, estimated_cost_usd, input_tokens, output_tokens}`. 화면이 쓰지 않으면 넘기지 않는다 |
| 삭제 | 최상위 `by_feature`·`by_provider` **삭제**. 합계 토큰 카드가 없어졌어도 `totals`는 남긴다 — 기간 한 줄·실패 호출 수·`include_previous` 비교의 원천이고 화면이 쓰지 않으면 무시하면 된다 |

- **5행 묶음은 표시 단계에서만 한다**: `career_description` + `cover_letter` → "자기소개서 작성 AI 채팅" 한 행 합산은 **화면이** 한다(새 기록은 `cover_letter`만 생기고 `career_description`은 과거 행만 합산된다 — 묶음·응답 변경 없음). RPC·SQL에 묶음을 넣지 않는다 — 묶음 정의의 유일한 원천은 **AI 명세 C-13.1 표**이고, **그 사이클이 이번이고 묶음은 바꾸지 않는다**(저장 `feature` 8값·표시 7행 합산 그대로 — RPC·응답 변경 없음. 대신 `feature`↔`target_type`·`application_project_id` 조합이 새로 생긴다, 2.9.2). RPC가 묶으면 그때 DB 함수를 고쳐야 하고, 저장 8값과 표시 7행이 한 함수 안에서 섞인다.
  - 따라서 **저장 MVP 값은 6개다**— 묶음 규칙(화면에서만 접는다)은 그대로.
  - 화면은 C-13.1 매핑 상수 하나로 `by_feature` 행을 5행으로 접고, 매핑에 없는 값(Should 범위 `writing_assist`·`chat_reply`)은 **표에 보이지 않는다**`totals`에는 들어 있으므로 합이 어긋날 수 있다 (지금은 그 기능이 없어 기록이 생기지 않는다).
- **읽는 곳**: S-24 AI 연결 탭의 사용량 영역(S-42), 데이터 계층 `getAiUsageSummary`. 백엔드 후속 11.7 — RPC 교체 + 타입 재생성 + 화면 매핑 상수.

### 2.10 Should·운영
- AI 작성 대화와 **별도 테이블**. `chat_messages`(assistant)에도 AI 출력 공통 메타.
- 다듬기는 소속 프로젝트의 STAR만.

### 2.11 AI 연결

#### 2.11.1 ai_provider_keys

- 설명: 사용자별 공급자 API 키. **사용자당 공급자별 1개**(최대 3개, F-AI-01 (1)).

| 컬럼 | 타입 | 제약 | 설명 |
|------|------|------|------|
| `provider` | text | not null, CHECK in (`openai`, `gemini`, `anthropic`), `unique (user_id, provider)` | |
| `connection_tier` | text | not null, CHECK in (`free`, `paid`) | 사용자가 고른 등급(F-AI-04 (2), Gemini 기본 `free`). 바꾸려면 재동의 |
| `key_ciphertext` | bytea | not null | **봉투 암호화된 키**(AES-256-GCM). `anon`·`authenticated`·`app_ai_writer`·`app_key_reader`·`service_role`은 컬럼 select 권한 없음. 이 역할들도 **KEK 없이는 암호문만** 본다. 출시 KEK는 DB 밖 Vercel 환경 변수(`env-v1`)라 DB 역할·DB 사본만으로는 복원할 수 없다. 운영자(Vercel 프로젝트 권한 보유자)까지 막는 보호는 출시 후 KMS 전환 때 생긴다 |
| `key_nonce` | bytea | not null | GCM nonce |
| `wrapped_dek` | bytea | not null | 키마다 무작위 데이터 키(DEK)를 마스터 키(KEK)로 감싼 값. 출시 KEK = 환경 변수 `AI_KEY_KEK_BASE64`, 출시 후 외부 KMS 키로 다시 감싼다 |
| `kek_id` | text | not null | 사용한 KEK 식별자·버전(교체 대비). 출시 값 `env-v1`(환경 변수 KEK). KMS 전환 때 새 값(예: `aws-kms-v1`)으로 행마다 `wrapped_dek`만 다시 감싸며 바꾼다 |
| `encryption_version` | smallint | not null default 1 | 암호화 형식 버전 |
| `key_last4` | text | not null, 4자 | 화면 표시용 마지막 4자리 |
| `status` | text | not null, CHECK in (`valid`, `invalid`, `needs_check`) | 유효 / 무효(401·403) / 확인 필요(검증 중 일시 오류·한도) |
| `last_verified_at` | timestamptz | null | 마지막 검증 성공 시각 |
| `last_failure_cause` | text | null, CHECK in (2.9.1 `failure_cause` 7값) | 마지막 실패 원인(설정 화면 표시) |
| `last_failure_at` | timestamptz | null | |

- `unique (user_id, provider)` + `unique (id, user_id)`.
- **화면 조회 컬럼**(컬럼 권한 grant): `id`, `provider`, `connection_tier`, `key_last4`, `status`, `last_verified_at`, `last_failure_cause`, `last_failure_at`, `created_at`, `updated_at`. 암호 컬럼 4개(`key_ciphertext`, `key_nonce`, `wrapped_dek`, `kek_id`)는 `authenticated`·`anon`·`app_ai_writer`에 **grant 없음**.
- (구현 반영): 이 목록에 `user_id`가 없어 `authenticated`는 `select *`를 할 수 없다. 화면·서버는 뷰 `ai_provider_keys_public`(security invoker, 위 메타 컬럼만, 본인 행)을 쓴다. `delete_provider_key`는 `provider`로만 거르고 본인 범위는 RLS에 맡긴다. 운영자(`service_role`)는 `user_id`를 포함한 메타 컬럼 select만 가진다.
- pgTAP이 앱·API 역할의 암호 컬럼 권한 0과, 우회 가능한 플랫폼 역할 목록을 고정한다(새 구성원이 생기면 실패).

#### 2.11.2 암호화 방식 권고와 복호화 경로

**권고: 애플리케이션 수준 봉투 암호화 + 외부 KMS.** (Supabase Vault 대신)

> 출시는 **환경 변수 KEK**(`AI_KEY_KEK_BASE64`, `kek_id = 'env-v1'`, 구현 `src/server/keys/kms.ts` `EnvKms`)로 한다. 아래 표의 "외부 KMS" 열은 **출시 후 전환 목표**다. 출시 시점에 충족하는 것: DB 사본만으로 복원 불가(KEK가 DB 밖), DB 역할 원문 불가. 충족하지 않는 것: 운영자 원문 접근 금지(운영자 1인이 환경 변수를 관리, 접근 = Vercel 프로젝트 권한), KMS 복호화 감사 로그. 전환 대상 후보 AWS KMS 서울 + Vercel OIDC.

| 기준 | Supabase Vault | **앱 봉투 암호화 + 외부 KMS (권고)** |
|------|----------------|--------------------------------------|
| DB 사본만으로 복원 불가 (NFR-KEY-02) | 루트 키가 DB 밖이라 충족 | KEK가 KMS에만 있어 충족 |
| 운영자 원문 접근 금지 (NFR-KEY-07) | 복호화가 DB 안(`vault.decrypted_secrets`)에서 일어나 권한 있는 DB 역할·SQL 콘솔로 원문 조회 가능 | 복호화가 앱 서버 메모리에서만. DB 역할을 다 가져도 암호문뿐. KMS 호출 권한은 서버 실행 계정에만 |
| 감사 | DB 로그 | KMS 복호화 호출이 모두 감사 로그에 남음(호출당 `user_id`·`ai_job_id` 문맥) |
| 키 교체 | Vault 재암호화 | `kek_id` 버전으로 DEK만 다시 감쌈(키 원문 재암호화 불필요) |

- 구현 방향: 키 등록 시 서버가 DEK를 만들고 원문을 AES-256-GCM으로 암호화(AAD = `user_id || provider || key 행 id`, 행 바꿔치기 방지), DEK를 KMS로 감싼다. 원문·DEK는 즉시 메모리에서 지운다. KMS는 클라우드 KMS(예: AWS KMS / GCP KMS). 출시는 Vercel 암호화 환경 변수의 마스터 키(`env-v1`)로 하고, 외부 KMS 전환은 출시 후 과제다(위 상자).
- **복호화 경로 (작업 실행 시점, NFR-KEY-03)**:
  1. 작업 실행기(Route Handler·`after()` 단계)는 `app_ai_writer`와 **별개 DB 역할 `app_key_reader`** 로 연결해 security definer 함수 **`get_provider_key_secret(ai_job_id)`** 만 호출할 수 있다. `app_key_reader`는 이 함수 실행 권한 외에 아무 테이블 권한도 없다.
  2. 함수는 `ai_jobs` 행이 `status = 'running'`이고 `heartbeat_at`이 최근(예: 2분 이내)이며, 그 작업의 `user_id`·`provider`와 일치하는 키 행이 있을 때만 `{key_id, key_ciphertext, key_nonce, wrapped_dek, kek_id, encryption_version}`를 돌려준다. 다른 사용자·다른 공급자·끝난 작업은 거부(NFR-KEY-08 격리).
     - (구현 반영) 거부와 키 없음의 구분: 작업 조건(본인·running·heartbeat 2분 이내) 불충족 → 오류 `P0001 key_not_available`. 작업은 정상인데 그 공급자 키 행이 없으면 0행 → 앱이 `key_missing`.
  3. 서버가 KEK(출시 = 환경 변수 `env-v1`, 전환 후 KMS — OD-L1)로 DEK를 풀고 원문을 복호화해 그 단계의 공급자 호출에만 쓰고 버린다. 큐·작업 행·로그에 키를 싣지 않는다.
  4. 키 행이 없으면(실행 중 삭제) 작업은 `error_code = 'key_missing'`으로 끝나고 입력은 보존(D-36).
  - 탈퇴로 작업 행이 지워지면 heartbeat가 lost가 되고 복호화도 거부된다.
- 등록·교체·다시 확인도 같은 경로: 서버 액션이 `ai_jobs`(`job_type = 'key_verification'`)를 만들고 실행한다. 등록·교체는 사용자가 막 보낸 원문으로 검증한 뒤 **2.11.3 `save_provider_key`의 `valid` / `limited` 규칙**에 따라 저장한다: 2단계까지 성공이면 `valid`, 인증은 통과했지만 2단계가 `rate_limited`·`daily_quota_exhausted`·`provider_unavailable`이면 `limited`로 저장(`status = 'needs_check'`), `key_invalid`·`billing_required`·`model_not_available`이면 저장하지 않는다(F-AI-01 (2)).

#### 2.11.3 키 관련 RPC

> 실행 주체 변경 (A19): `save_provider_key`·`record_provider_key_check`는 서버 전용 역할에서 실행한다. 서버(Server Action)가 사용자 세션을 확인한 뒤 서버 전용 역할로 연결해 `p_user_id`를 넘긴다. `authenticated`·`anon`에는 execute 권한이 없어 브라우저가 사용자 JWT로 직접 부를 수 없다(검증 없는 암호문 저장·상태 임의 변경 차단). 서버 전용 역할은 `service_role` 연결을 쓴다 (전용 역할 분리는 구현 선택). `delete_provider_key`·`set_active_ai_provider`는 사용자 세션 그대로(암호문·검증 결과를 받지 않음).

| RPC | 실행 주체 | 동작 |
|-----|-----------|------|
| `save_provider_key(p_user_id, p_key_id, provider, connection_tier, key_ciphertext, key_nonce, wrapped_dek, kek_id, p_encryption_version default 1, key_last4, disclosure_version, verification_result, p_failure_cause)` (`verification_result` ∈ `valid` / `limited`) | 서버 전용 역할, security definer + `p_user_id` 소유 검사 | 검증 후 호출. 인자 (구현 반영): `p_key_id`는 서버가 만든 키 행 id(AAD에 들어가므로 저장 전에 정함, 교체 시 기존 id 유지), `p_failure_cause`는 `limited`일 때 `rate_limited` / `daily_quota_exhausted` / `provider_unavailable` 중 하나 필수·`valid`면 null, `p_encryption_version` 기본 1. 해당 공급자·등급의 유효한 `ai_data_use_consents`가 2.11.5 재동의 규칙을 통과하지 못하면 거부(F-AI-04 (4)). `valid` 저장은 새 키이므로 `last_failure_*`를 비운다. "첫 키" = 활성 공급자가 null일 때 저장되는 키. insert 또는 교체(같은 행 덮어쓰기). 저장 규칙: 검증 1단계(인증) 통과 + 2단계 성공 → `status = 'valid'`, `last_verified_at = now()`. 1단계 통과 + 2단계가 `rate_limited`·`daily_quota_exhausted`·`provider_unavailable` → `status = 'needs_check'`로 저장, `last_failure_cause`·`last_failure_at` 기록, `last_verified_at = null`(키 자체는 쓸 수 있으므로 활성화 허용, AI 실행 시 같은 원인이면 F-AI-08 안내). `key_invalid`·`billing_required`·`model_not_available`는 저장하지 않는다(F-AI-01 (2)). 첫 키면 `profiles.active_ai_provider` 설정(F-AI-01 (5)) |
| `record_provider_key_check(p_user_id, provider, result_status, failure_cause)` | 서버 전용 역할, security definer + `p_user_id` 소유 검사 | "다시 확인" 결과로 `status`, `last_verified_at` / `last_failure_*`만 갱신. `result_status` ∈ (`valid`, `failed`), `failed`면 `failure_cause`는 `input_rejected`를 뺀 6값 중 하나. 성공은 `status`·`last_verified_at`만 바꾸고 실패 기록(`last_failure_*`)은 이력으로 남긴다. **규칙**: 성공 → `valid`, `last_verified_at = now()` / `key_invalid` → `invalid` / `rate_limited`·`daily_quota_exhausted`·`provider_unavailable`·`billing_required`·`model_not_available` → `needs_check` + `last_failure_cause`(이미 저장된 키는 지우지 않음). `needs_check` 키는 다음 성공 실행 또는 다시 확인 성공 시 `valid`로 돌아간다 |
| **`mark_provider_key_invalid(ai_job_id, failure_cause)`** | `app_ai_writer`, security definer | AI 요청: 작업이 `key_invalid`로 실패하면 그 작업의 `user_id`·`provider` 키 행을 `status = 'invalid'`, `last_failure_cause = 'key_invalid'`, `last_failure_at`으로만 바꾼다. **암호 컬럼을 읽지 않는다**(NFR-KEY-09). `billing_required`·`daily_quota_exhausted` 등은 `last_failure_*`만 갱신하고 `status`는 유지. 작업이 키 원인 6값(`rate_limited`, `daily_quota_exhausted`, `billing_required`, `key_invalid`, `model_not_available`, `provider_unavailable`) 중 하나로 **최종 실패**할 때만 부른다(자동 재시도 중간에는 부르지 않음) |
| **`record_provider_key_success(p_ai_job_id)`**| `app_ai_writer`, security definer | 성공 실행으로 `needs_check → valid` 되돌림. 작업이 본인 것이고 `running`/`succeeded`이며 키가 `needs_check`일 때만 `status = 'valid'`, `last_verified_at = now()`. 암호 컬럼을 읽지 않는다 |
| `delete_provider_key(provider)` | 서버 액션(사용자 세션), security invoker | 행 **즉시 hard delete**(NFR-KEY-06). 활성 공급자였으면 FK로 `profiles.active_ai_provider = null`(자동 전환 없음, F-AI-02 (3)). 그 공급자의 현재 동의 행에 `withdrawn_at` 기록. 진행 중 작업은 다음 단계에서 `key_missing` 실패 |
| `set_active_ai_provider(provider)` | 서버 액션(사용자 세션) | 등록된 키가 있는 공급자만(FK가 보장) |
| **`check_ai_run_allowed(p_ai_job_id)`**| `app_ai_writer`, security definer | 실행 단계마다 그 작업의 공급자 키 존재·`invalid` 아님·키 현재 등급의 동의가 2.11.5 규칙을 통과하는지 확인. 확인 오류면 닫힌 실패(`stalled`). 동의 필요 → `key_missing`, 키 무효 → `key_invalid`(작업 `error_code`, 2.11.7 경로 ③) |

- **등급 변경**: 별도 RPC 없이 "다시 확인" 경로로 처리한다 — 새 등급 동의 확인 → 저장된 키를 실행 시점 경로로 복호화해 검증 → `valid`/`limited`면 같은 행 id로 다시 암호화해 `save_provider_key`(이전 등급 동의 철회는 RPC가 함). 검증 실패면 등급은 그대로 두고 `record_provider_key_check`로 상태만 갱신. 사용자는 키를 다시 붙여넣지 않는다.
- 키 검증 작업(`key_verification`)의 사용 기록은 2단계 생성 호출만 1행(실패 포함). 작업 상태: 등록·교체·등급 변경에서 저장했으면 `succeeded`, 아니면 `failed` + 원인. "다시 확인"은 `valid`만 `succeeded`.

#### 2.11.4 profiles.active_ai_provider

| 컬럼 | 타입 | 제약 | 설명 |
|------|------|------|------|
| `active_ai_provider` | text | null, CHECK in (`openai`, `gemini`, `anthropic`), 복합 FK `(id, active_ai_provider) → ai_provider_keys(user_id, provider) on delete set null (active_ai_provider)` | 사용자당 1개. 키가 없으면 null = AI 잠금(F-AI-06). FK라 키가 없는 공급자는 고를 수 없다 |

- 별도 `ai_settings` 테이블은 두지 않는다(값 하나뿐, `profiles` 1:1과 같은 수명).

#### 2.11.5 ai_data_use_consents

| 컬럼 | 타입 | 제약 | 설명 |
|------|------|------|------|
| `provider` | text | not null, CHECK in 3값 | |
| `connection_tier` | text | not null, CHECK in (`free`, `paid`) | |
| `disclosure_version` | text | not null | `ai_disclosures.version` |
| `free_tier_acknowledged` | boolean | not null default false, `CHECK (connection_tier <> 'free' OR free_tier_acknowledged)` | 무료 등급 별도 체크(학습·사람 검토 가능성 고지, F-AI-04 (3)) |
| `agreed_at` | timestamptz | not null default now | |
| `withdrawn_at` | timestamptz | null | 키 삭제·등급 변경·사용자 철회 시 |

- 동의 1회 = 1행(`consents`와 같은 원칙), 재동의는 새 행.
- **재동의 판정(서버) — 통일 (A20)**: 키 등록·등급 변경과 AI 실행이 **같은 규칙**을 쓴다.
  1. `(provider, connection_tier)`의 최신 `withdrawn_at is null` 동의 행이 없으면 동의 필요.
  2. 있으면, 그 행의 `disclosure_version`보다 뒤에 시행된(`effective_at <= now()`) `ai_disclosures` 버전 중 **`requires_reconsent = true`인 버전이 하나라도 있을 때만** 재동의 필요. `requires_reconsent = false`인 새 버전은 등록도 실행도 막지 않는다.
  - 검사 위치: 등록 = `save_provider_key`(DB), 실행 = 시작 Route Handler + 단계마다 `check_ai_run_allowed`(DB). 기존 구현(등록 때 "현재 버전과 정확히 일치")은 후속 슬라이스에서 고친다.
  - 동의 철회 시 그 공급자·등급의 queued/running 작업에 취소를 요청한다(queued는 시작 전, running은 다음 heartbeat에서 중단).
- RLS: select/insert 본인. update는 `withdrawn_at`만(사용자 세션). delete 없음(탈퇴 연쇄).
- 보유: `consents`와 같다 — 탈퇴 시 삭제, 파기 증빙은 `account_deletion_logs`(비식별)만(D-DM-02 (b)).

#### 2.11.6 ai_disclosures / ai_providers

| 테이블 | 컬럼 | 용도 |
|--------|------|------|
| `ai_disclosures` | `provider`, `connection_tier`, `version`, `effective_at`, `requires_reconsent`, `requires_free_tier_ack`, `document_path`(고지 전문), `terms_checked_at` | F-AI-04 고지 문구 버전 관리(D-10 공급자·등급별 약관 확인 결과) |
| `ai_providers` | `provider`(PK), `display_order`, `is_available`(D-38 출시 게이트: 평가 통과 전 false = "준비 중"), `is_recommended`(Gemini), `dashboard_url`, `billing_url`, `key_guide_version`, `key_guide_checked_at` | 연결 화면 목록·가이드 버전(F-AI-05 (3))·F-AI-08 대시보드 링크 |

- RLS: select 전체(인증 사용자, `ai_disclosures`는 비로그인 처리방침 열람용으로 anon도). 쓰기 운영자.
- 초기값 : `ai_disclosures` 6행(3 공급자 × 2 등급) `version = 'v2026-10-29'`, `effective_at` = 배포 즉시 유효(2026-10-28 00:00 KST), `document_path = '/policies/ai/{provider}/{tier}/{version}'`. 실제 문구는 법무 확인(D-39) 후 확정.
- **새 고지 버전 `v2026-11-05`**: 공급자 약관을 다시 확인해 새 버전을 낸다.
  - **행**: 새 마이그레이션이 `ai_disclosures`에 6행(3 공급자 × 2 등급)을 **insert**한다(기존 `v2026-10-29` 행은 지우지도 고치지도 않는다 — 동의 행의 `disclosure_version`이 가리킨다). 값: `version = 'v2026-11-05'`, `effective_at` = 배포 즉시 유효(2026-11-05 00:00 KST), `requires_reconsent`: **Anthropic(Claude) 2행(무료·유료) = `true`**, Gemini 2행·OpenAI 2행 = `false`(아래 규칙). `requires_free_tier_ack` = **`provider = 'gemini' and connection_tier = 'free'`만 `true`**무료 등급 데이터를 학습·제품 개선에 실제로 쓰는 공급자 행만(AI 명세 C-7.1: Gemini 무료만 "쓰인다", OpenAI·Anthropic 무료 행은 "쓰지 않는다"). 이전 버전(`v2026-10-29`) 행의 값은 그대로 둔다(새 동의부터 적용), `document_path = '/policies/ai/{provider}/{tier}/v2026-11-05'`, `terms_checked_at = '2026-11-05'`.
  - **`requires_reconsent` 규칙**: 새 버전이 **실질 처리 변화**(데이터 사용 범위·학습 사용 여부·국외 이전 대상·보관 기간을 늘리는 쪽)를 담을 때만 `true`. Gemini·OpenAI 4행은 보관 기간을 "공급자 정책에 따라요"에서 공급자·등급별 구체 값으로 적고, "작성 중인(저장하지 않은) 내용 포함" 구절(D-DM-12 (a))을 더하는 **표현 구체화**이므로 `false` — 이미 동의한 사용자는 2.11.5 통일 규칙대로 재동의 없이 계속 쓴다. Anthropic 2행은 이전 고지의 처리 지역 "국외(미국)"가 "추론 `global`(여러 국가), 저장 미국"으로 바뀌어 이전 국가가 늘어나는 **실질 변화**이므로 `true` — Claude에 동의한 사용자는 2.11.5 규칙대로 다음 AI 실행·활성 전환 때 `consent_required`(C-21·S-40)로 `v2026-11-05`에 다시 동의한다. 국외 이전 고지(`docs/legal/cross-border-transfer.md`)도 같은 배포에서 고친다. 새 동의(키 등록·등급 변경)는 `v2026-11-05`로 기록한다. 공급자 약관을 다시 봤을 때 실질 변화가 확인되면 그 공급자·등급 행만 `true`로 낸다(AI 명세 고지 사실 표의 판정을 따른다).
  - **본문은 DB에 두지 않는다**: 고지 본문(보관 기간·학습 사용·국외 이전 문장)은 **코드 모듈**(mock 폴더 밖 실제 모듈, 지금 `src/lib/mock/ai-providers.ts` `DISCLOSURE_FACTS`를 옮김 — 파일 이름은 구현이 정함)에 `(provider, connection_tier, version)` 키로 둔다. DB 행은 버전·시행일·재동의 여부·`document_path`·약관 확인일만 가진다. 이유: 문구 원천은 AI 명세 고지 사실 표(공급자 약관 출처 URL·확인일)와 UX C-21이고, 버전이 바뀔 때마다 마이그레이션과 코드 상수가 함께 나가면 된다(본문을 DB 컬럼으로 옮기는 안(c)은 고르지 않음). 모듈은 **옛 버전 본문도 남긴다**(동의한 버전의 문구를 다시 보여 줄 수 있게). 코드가 모르는 버전이 DB에 시행 중이면 화면은 고지를 못 그리므로, 마이그레이션과 모듈은 같은 배포에 넣는다.
  - 출시 전 재확인 표시: 공급자 약관 확인 결과(출처 URL·확인일)는 AI 명세에 있고, 출시 직전 다시 확인해 바뀌었으면 새 버전을 낸다(`terms_checked_at` 갱신).

---

#### 2.11.7 AI 연결 게이트 거부 코드 — 경로별 한 곳 정리

> 같은 상황(키 없음·동의 필요·키 무효)이라도 응답이 나가는 경로에 따라 코드가 다르다. 다른 절(2.9.1, 2.11.3, 7장)은 이 표를 가리킨다. UX C-20은 이 코드명을 따른다.

| 경로 | 응답 형태 | 키 없음 | **동의 필요**(2.11.5 규칙) | 키 무효 |
|------|-----------|---------|-----------------------------|---------|
| ① 새 작업 시작(작업 행 만들기 전, 생성·시작 Route Handler) | HTTP 409, 작업 행 없음 | `ai_not_connected`(활성 공급자 없음) | `ai_consent_required` — 화면은 보통 C-21로 먼저 동의를 받으므로(S-40·FL-20) 서버에서 걸리는 경우는 드물다 | `key_invalid` |
| ② **같은 행 다시 시도** `POST /api/ai-jobs/{id}/retry`(2.9.1 경우 (1)) | HTTP 409, 작업 행 바꾸지 않음(`failed` 유지) | `key_missing`(**활성 공급자**의 키가 없음 — 화면 "AI 연결 필요") | **`ai_consent_required`****활성 공급자·활성 키 현재 등급**의 동의를 본다(A20 규칙) | `key_invalid`(활성 키 무효 — 키 교체) |
| ③ 실행 중 단계 확인 `check_ai_run_allowed`(비동기 실행기) | 작업 `failed`, `ai_jobs.error_code` | `key_missing` | **`key_missing`**(`error_code` CHECK에 동의 값이 없음. `failure_cause` null → 화면 "AI 연결하기" 잠금) | `key_invalid` |
| ④ AI 작성 대화 턴(SSE) | `error` 이벤트 1개, 사용자 메시지 저장 안 함 | `key_missing` | **`key_missing`** | `key_invalid` |
|| / 자소서: 동기 응답 또는 SSE `error` 이벤트 | `key_missing` | **`key_missing`** | `key_invalid` |

- **규칙**: 동의 필요를 **별도 코드 `ai_consent_required`로 내는 곳은 HTTP 409로 바로 거부하는 경로(①·②·⑥)뿐**이다. ②도 ①처럼 **활성 공급자·등급** 기준이다(A1 변경, 2026-11-05 후속) — 화면은 `ai_consent_required`를 받으면 **활성 공급자·등급**으로 C-21을 연다(작업에 기록된 옛 `provider`·`connection_tier`가 아님. UX C-20 행 추가 대상).
- **경로 ② 판정 순서**(2026-11-06, 2026-11-06 재검토 R-69로 전체 순서 보강 — 구현 42f7611과 같음): 작업 없음 404 `not_found` → 진행 중(`queued`/`running`)이면 그 작업을 따라감(202 `inProgress`) → **`ai_job_not_retryable`**(요청 범위 작업 유형, 입력 원인 실패 `input_too_long`/`safety_blocked`/`insufficient_data`/`not_a_jd`, `failed`가 아닌 행 — 2.9.1. **연결 게이트보다 먼저** 본다) → `key_missing` → `key_invalid` → `ai_consent_required` → `ai_connection_changed` → 같은 대상의 다른 작업이 진행 중이면 그 작업을 따라감(202). 앞에서 걸리면 뒤는 보지 않는다. 게이트 4개는 실행기가 먼저 보고 `retry_ai_job`이 행 잠금 아래에서 다시 본다.
- 서버는 한 번 다시 읽어 재호출하고, 그래도 어긋날 때만 이 코드를 낸다. 작업 행은 `failed` 그대로이고, 사용자가 다시 시도하면 풀린다. 화면 문구는 UX C-20 "다시 시도 거부" 행.
- `ai_consent_required`·`ai_not_connected`·`ai_job_not_retryable`·`ai_connection_changed`는 API 응답 코드이며 `ai_jobs.error_code` 값이 아니다(CHECK 목록 변경 없음).
- ①의 코드(`ai_not_connected`, 동의 필요 `ai_consent_required`, `key_invalid`)는 spec-gaps S3a 을 따른 것이고, 구현(42f7611 `startJob`)도 이 표와 같다.
- **화면이 동의 필요를 미리 아는 방법 (2026-11-06 재검토 R-67, 사용자 (a), 백엔드 후속)**: 경로 ③·④·⑤는 동의 필요를 `key_missing`으로 합치므로 응답만으로는 화면이 C-21(동의)로 보낼 수 없다. 그래서 `get_data_readiness().ai_connection.consent_required`(6장)를 둔다 — 활성 공급자·활성 키 등급에 대해 2.11.5 규칙으로 (재)동의가 필요하면 true. 화면은 실행 전에 이 값이 true면 **활성 공급자·등급으로 C-21을 먼저 연다**(UX C-18/C-20·S-40 담당). 서버 코드는 바꾸지 않는다(경로 ③·④·⑤는 그대로 `key_missing`, 동의를 받기 전에 실행되거나 사이에 고지가 바뀐 경우의 대비).

## 3. 설계 쟁점

### 3.1 결과 소유 키 — v2와 같음 (`application_project_id`, D-19 (a) 전제)

### 3.3 AI 작성 대화의 "반영" 경로

| 동작 | AI 호출 | 실행 주체 | 쓰는 테이블 |
|------|---------|-----------|-------------|
| 대화 시작 (패널 "+ 새 대화", 게이트 진입) | 없음 | 사용자 세션 → definer RPC `start_writing_chat(p_project_id, p_return_target, p_form_snapshot)` / **`start_deliverable_writing_chat(p_project_deliverable_id, p_form_snapshot)`**/ **`start_document_writing_chat(p_application_project_id, p_document_kind, p_form_snapshot)`**| `writing_chats` insert + 고정 시작 인사 메시지. 커리어 대상 행은 있어야 한다. **서류는 정본 행이 없어도 대화를 열 수 있다**(첫 저장 때 생긴다) |
| **새 페이지에서 첫 AI 메시지** | 턴부터 있음 | 화면 순서: AI 사용 가능 확인 → **페이지 저장 RPC로 행 생성** → 대화 시작 RPC → 턴 (7장) | `projects` 또는 `project_deliverables` insert → `writing_chats` → 메시지 |
| 대화 턴 (사용자 발화 → 응답 + 정리 패치 / 산출물 초안) | 있음 | 사용자 메시지 insert = definer RPC / 응답·패치 = `app_ai_writer` | `writing_chat_messages`, `writing_chats.structured_draft`·`title`·`status` 등, `ai_jobs`, `ai_usage_records` — **커리어 테이블 없음**. 입력에 `form_snapshot`(저장 안 함) |
| **반영** ([반영] / [모두 반영] / [본문 교체]·[뒤에 덧붙이기]) | 없음 | **화면만**폼에 채움. 서버 호출 없음 | 없음. 카드 상태 "폼에 채움"은 화면 로컬 상태 |
| **저장하기**| 없음 | 사용자 세션 RPC **`save_project_page`** / **`save_project_deliverable`** / **`save_application_document`**(2.5.1) | `projects` 또는 `project_deliverables` **또는 `application_documents`(+ 그 슬롯의 `evidence_links` 교체)** + 같은 트랜잭션에서 `writing_chats.structured_draft`(`applied_at` 등)·`last_applied_at`·`last_activity_at`, `projects.source_writing_chat_id` |
| 대화만 삭제 (패널 … 메뉴) | 없음 | 사용자 세션 delete(RLS) 또는 `delete_career_item('writing_chat', …)` | `writing_chats` → 메시지 연쇄. 프로젝트 `source_writing_chat_id` set null(`updated_at` 그대로). 저장된 STAR·산출물 본문은 남는다. **서류 대화를 지워도 저장된 서류 본문·문항·섹션 근거는 그대로 남는다**서류 쪽에는 `source_writing_chat_id` 같은 역참조 컬럼을 **두지 않는다**(슬롯마다 마지막 반영 대화가 블록의 `applied_writing_chat_id`에 있다) |

- **카드 상태 3단계 (AI-12·AI-13, UX-4)**: ① 제안(DB `applied_at` null) ② "폼에 채움 — 저장하면 반영돼요"(**화면 로컬만**, DB에 없음) ③ "반영됨"(저장 성공 뒤 DB `applied_at`). ②에서 저장하지 않고 떠나면 다시 열 때 ①이다. 저장되지 않은 것을 "반영됨"으로 보이는 경로가 없다.
- 채우기 규칙은 화면 판정: 대상 = `value` 있음 + `applied_at` null + `review in ('ok','accepted')`. STAR는 폼 값이 비면 넣고, 있으면 `op = set`(합친 제안)은 항목 교체(되돌리기 없음 — 저장 전이면 "저장하지 않고 나가기"), `op = append`(과거 초안)만 "현재 값 + 줄바꿈 1개 + 제안". 채운 결과(교체 값 또는 합친 값)가 2,000자 초과면 채우지 않음(UX S-10 반영 규칙이 정본. 넘는 값은 입력 복원으로만 들어오고 저장은 2,000자 초과일 때 막힌다, DB CHECK 그대로). 기간은 폼 칸이 빌 때만(`is_current`면 종료월 건너뜀). 분류는 행 [반영]이면 폼 값이 있어도 추천 값으로 교체, 확인 줄 [반영 (n)]·[모두 반영]이면 빈 분류만. 산출물은 교체 / `basis = new` 블록만 덧붙이기, 결과 20,000자 초과면 막음. 산출물의 수락하지 않은 `needs_review` 블록은 교체·덧붙이기 결과에서 뺀다(블록 `review in ('ok','accepted')`만 채움, 빠진 블록을 따라 자식이 없어진 제목 블록도 뺌). 채울 내용 블록이 하나도 없으면 채우기를 막는다. 서버는 이 판정을 다시 하지 않는다 — 저장되는 값은 사용자가 폼에서 확정한 값이고, DB CHECK가 형식·길이를 지킨다.
- 근거: 반영과 확정이 모두 사용자 동작이고, 저장 RPC는 사용자 세션에서 돈다. AI 작업 코드 경로에는 커리어 쓰기 권한이 끝까지 없다(NFR-AI-05).
- 저장과 분리된 기록 경로가 있으면 저장하지 않은 제안이 "반영됨"이 될 수 있어서다(UX DM-3 선택지 중 "폐기하고 저장 RPC 안으로 합침"). 반영됨 기록 로직(`private.wc_proposal_mark_applied`, 구현됨)은 내부 헬퍼 `private.wc_mark_proposal_applied`로 이름·인자를 고쳐 재사용한다.

### 3.4 AI 작성 대화 보관

- 보관 기간을 따로 정할 이유가 없어 새 결정은 없다.
- 새 보유 기간이 생기지 않으므로 처리방침 문구 변경도 없다(NFR-PRV-05·06). **대화를 지워도 서류 본문·문항은 남는다**.
-: 프로젝트에 묶인 대화는 계속 보관하고 대화만 따로 삭제할 수 있다(D-27 (a)).

| 경우 | 처리 |
|------|------|
| 사용자가 "대화만 삭제" | `writing_chats` 행 삭제 → 메시지 연쇄 삭제, 프로젝트 `source_writing_chat_id`는 null. 반영된 STAR는 그대로 |
| 프로젝트 삭제 | `writing_chats.project_id` FK cascade로 그 프로젝트의 대화 전부 삭제(F-COM-04). 독립 프로젝트면 산출물과 그 산출물 대화가 함께 지워진다 |
| **산출물 삭제** | `writing_chats.project_deliverable_id` FK cascade로 그 산출물의 대화 전부 삭제(F-COM-04, PRD F-P1-18 (5)) |
| **지원 프로젝트 삭제** | `writing_chats.application_project_id` FK cascade로 그 지원 프로젝트의 **서류 대화 전부 삭제**(진행 중 턴은 취소 요청). 서류 정본(`application_documents`)도 함께 지워진다(2.7.2) |
| **서류 삭제** | `application_documents` 행을 지우면 그 서류의 대화가 FK cascade로 함께 지워진다(2.7.3) |
| 경력·교육 삭제 | 소속 프로젝트가 함께 지워지므로(2.3, 4.2) 그 대화도 연쇄 삭제 |
| 상한 도달(`closed`) | 보관. 열람·반영만 |
| 탈퇴 | DM-1 연쇄 + `delete_account` 명시 삭제 |
| 로그 | 대화 원문은 로그·`ai_jobs`에 남기지 않는다(NFR-PRV-09) |
| 국외 이전 | 대화 내용은 LLM 처리 대상(NFR-PRV-03 고지) |

- D-27 (b)(반영 후 30일 자동 삭제)로 바뀌면 `last_applied_at + 30일` 배치 삭제만 추가하면 된다.
### 3.5 이름 충돌 확정

| 대상 | UX | AI | 확정 | 근거 |
|------|-------|-------|------|------|
| 교육 구분 | `education_type` | `education_kind` | `education_type` | `employment_type`과 같은 패턴 |
| 교육 상태 | `enrollment_status` | `education_status` | `enrollment_status` | `status`(draft/complete)와 혼동 방지 |
| 정리 결과 | `structured_draft` | `draft_result` | `structured_draft` | PRD 용어집 "정리 결과 / Structured Draft" |
| 대화 대상 프로젝트 | `project_id` | `target_project_id` | `project_id` | FK 명명 규칙(`{table}_id`). cascade 대상임이 이름에서 보인다 |
| 대화 소속 | `target_experience_id` / `target_education_id` | `affiliation_type` / `affiliation_id` | `experience_id` / `education_id` | 다형 참조 대신 실제 FK(set null), `projects`와 같은 모양 |
| 대화 모드 | `new_project` / `enrich_project` | `new_project` / `augment_project` | `augment_project` | AI 동작 정의(빈 필드만 채움)를 따름 |
| 대화 상태 | active / saved / abandoned | active / saved / handed_off / closed | active / saved / **handed_off** / **abandoned** | 폼 전환은 별도 상태가 필요(AI), "그만둠"은 면접 세션과 같은 말(UX) |
| 대화 활동 시각 | `last_message_at` | `last_activity_at` | `last_activity_at` | 다른 테이블과 같은 이름 |
| 메시지 순서 | `sequence` | `seq` | `sequence` | `interview_questions.sequence`와 같음 |
| 근거 선택 상세 내용 | — | `detail_ids` | `project_detail_ids` | 테이블명과 일치 |
| 소속 일괄 처리 파라미터 | `experience_mode`(일반화 질문) | — | `affiliation_mode` | 경력·교육 공통 |

## 4. 삭제·보유 정책

### 4.1 개별 삭제

| 삭제 대상 | 함께 삭제 (cascade) | 유지 / set null | 근거 처리 |
|-----------|---------------------|-----------------|-----------|
| 경력 | **소속 프로젝트 전부**(→ 그 프로젝트의 AI 작성 대화 → 메시지). 경력 단위 성과 없음 | — | 트리거 |
| **교육** | 소속 프로젝트 전부(→ 대화 → 메시지) | — | 트리거 |
| 소속 프로젝트 | STAR(같은 행), **그 프로젝트의 `writing_chats` → 메시지** | — | 트리거 |
| 독립 프로젝트 | `project_deliverables`(→ 그 산출물의 AI 작성 대화 → 메시지), `project_skills`(고아 태그 스킬 정리) | — | 트리거(프로젝트 + 산출물) |
| **산출물**| 그 산출물의 `writing_chats` → 메시지(FK cascade, 진행 중 턴은 취소 요청) | 부모 프로젝트 `status` 영향 없음(완료 조건 아님) | 트리거 |
| 스킬 | `project_skills` || 트리거 |
| **AI 작성 대화** | 메시지 | 프로젝트 `source_writing_chat_id` null(`updated_at` 그대로), 저장된 STAR·산출물 본문 유지. **서류 대화를 지워도 저장된 서류 본문·문항·섹션 근거는 유지**(서류 쪽 역참조 컬럼 없음) | 없음(근거 원본 아님 — 서류 근거의 원본은 커리어 항목이다) |
| **서류** | 그 서류의 `writing_chats` → 메시지(FK cascade), 그 서류의 `evidence_links`(소유자 연쇄) | 지원 프로젝트·커리어 원본 영향 없음 | owner와 함께 |
| 지원 프로젝트 | 목록 + **`application_stage_events`** + **`application_documents`와 서류 `writing_chats` → `writing_chat_messages`**(FK cascade, 진행 중 서류 턴은 취소 요청 — 기존 `writing_chats_cancel_jobs` 트리거). | `ai_usage_records`(`application_project_id`만 null). **남는 것은 이것뿐이다**폐기(2.7.2) | owner와 함께 |
| **내 정보** | 개별 삭제 대상이 **아니다**값을 비우는 것은 저장(`save_profile_basics`)으로 한다. 쌍 목록은 저장마다 전체 덮어쓰기(2.1.2). 탈퇴 시 `profiles`·`profile_job_interests` 삭제(4.5 순서에 포함) | — | 없음(근거 원본 아님. 과거 `profile` 근거 행은 2.8 — **지우지 않는다**) |
| **API 키**| — (행 hard delete, 복구 불가) | `profiles.active_ai_provider` null(FK), 그 공급자 현재 동의에 `withdrawn_at`. **기존 AI 결과·사용 기록은 유지**(D-36). 진행 중 작업은 `key_missing`으로 종료, 입력 보존 | — |

### 4.2 커리어 항목 삭제의 지원 프로젝트 영향 (F-COM-04, D-UX-08 (a) 기본)

- **모드 값**: `result_mode` ∈ (`keep_results` 기본, `delete_results`) — 변경 없음. **`affiliation_mode`는 인자를 남기되 허용 값은 `delete_projects` 하나이고 기본값도 `delete_projects`**(**, **D-UX-22 (a)). `keep_projects`는 `affiliation_mode_not_supported`(400)로 거부한다. 이유: 소속 프로젝트를 독립으로 남기면 STAR를 가진 독립 프로젝트가 되어 DM-20 CHECK에 걸린다(2.3). 삭제 확인 창은 `cascade.projects`·`cascade.writing_chats`로 함께 지워지는 프로젝트 수·대화를 보인다.
- **`get_deletion_impact(entity_type, entity_id, affiliation_mode)`**
  - `entity_type`: `experience`, `education`, `project`, **`project_deliverable`**, `skill`, `writing_chat`. **`application_document` 추가**(**11.8에서 만들지 않는다**정본 비우기를 부르는 화면이 없다, 2.7.3. 아래는 되살릴 때의 모양) → 반환 `{cascade: {writing_chats: n}, slots: n}`(그 서류의 대화 수 + 내용 있는 문항 수 — . 화면 문구는 "이 서류의 본문·문항·근거와 AI 대화 {n}개가 함께 삭제돼요"). `writing_chat` 종류의 반환 `{message_count, last_applied_at}`은 서류 대화에도 그대로이고 화면 문구만 "저장한 서류 본문은 남아요"가 된다. **삭제**: `project_detail`, `achievement`. `application_project` 추가 — 반환 `{cascade: {insights, documents, document_chats, stage_events}}`(2.7.2, `kept` 삭제). 서류 키(`documents`, 11.8 #6)는 **0 또는 1**이다(자소서가 작성됐는지). C-05는 이 수를 읽지 않는다(영향 줄 "자소서 문항·답변"만) — 키는 남긴다. 커리어 종류의 `affected_results.detached_interview_sessions`는 **삭제**.
  - 반환: `cascade`(하위 종류별 개수: **`projects`, `project_deliverables`, `project_skills`, `writing_chats`**), `affected_results.by_application_project[]`(`{application_project_id, name, insights, documents, document_sections}` — 키 이름은 아래 표, 세션 수 키는 **삭제**), `writing_chat`이면 **`{ message_count, last_applied_at }`**만(결과 영향 없음. `linked_saved_rows` 대체 — 반영한 적이 있으면 화면이 "반영된 STAR는 남아요"를 보인다).
  - **`cascade` 집계**: 삭제 대상 자신은 세지 않는다(하위만). 고아 태그 스킬 자동 삭제분도 세지 않는다(키 목록에 skills 없음). 경력·교육은 `projects`·`writing_chats`(소속 프로젝트의 대화), 독립 프로젝트는 `project_deliverables`·`project_skills`·**`writing_chats`**, 소속 프로젝트는 `writing_chats`, **산출물은 `writing_chats`(그 산출물의 대화 수)**. `writing_chat`(대화만 삭제) 반환은 그대로 `{ message_count, last_applied_at }` — 산출물 대화도 같다(화면은 반영한 적이 있으면 "저장한 본문은 남아요").
  - 집계 대상: 삭제될 행 전체(연쇄분 포함)를 가리키는 `evidence_links`(`source_type` in experience/education/project/**project_deliverable**/skill).
  - **결과 영향 집계**한 값이라도 0보다 큰 지원 프로젝트만, 이름순:

    | 키 | 세는 것 |
    |----|---------|
    | `insights` | 삭제 대상을 근거로 단 인사이트 버전 수(같은 인사이트의 근거 여러 개는 1) |
    | **`documents`**|지원 프로젝트당 0~1이라 "영향 받은 자기소개서 수"와 같다). **집계 기준을 `evidence_links` 하나로 모은다**`draft_section_sources`가 없어졌고, "섹션 머리글이 삭제 대상 경력·교육"은 **세지 않는다**: 머리글은 저장 시점 라벨(`heading_label`)이라 원본이 지워져도 남고, jsonb 안 soft id를 스캔하는 비용·정확도가 맞지 않는다 |
    | **`document_sections`**| 삭제 대상을 근거로 단 블록이 있는 **문항 수**(슬롯 수. 키 이름 `document_sections`는 코드 변경을 줄이려고 그대로 둔다). 기준은 같은 `evidence_links`(`owner_type = 'application_document'`, `item_key` 슬롯 접두로 묶음) |
- `project_deliverable`은 근거 원본이므로 `result_mode`를 따르고, `writing_chat`은 `result_mode`를 무시한다. **`delete_results` 범위**:
  - 인사이트: 해당 버전 삭제. latest가 지워지면 남은 `ready` 중 `version_no`가 가장 큰 행을 latest로 올린다(없으면 latest 없음).
  - **자소서 문항**: 그 문항의 **본문·블록·근거만 비우고** 문구·`char_limit`·`count_basis`·메모는 유지한다(지금과 같은 뜻).
  - **서류 대화는 지우지 않는다**정본만 손대고, 제안은 그 대화에 남는다(사용자가 다음 턴에 다시 제안받으면 된다).
  - 영향받는 진행 중 작업에는 취소를 요청하고, 초기화된 대상에 늦게 도착한 완료는 `stale_run`으로 버린다(실행은 `canceled`).
- 프로젝트의 STAR 섹션을 비워 `draft`가 되면 그 프로젝트를 근거로 한 결과의 근거 칩은 "변경됨"이 된다(`content_updated_at` 갱신). 행을 지우지 않으므로 "원본 삭제됨"은 아니다.

### 4.3 탈퇴 전 삭제 범위 집계
- **별도 함수 `get_account_deletion_summary()`**: 커리어 / 자기소개서(화면 표기 — 지원 프로젝트 수, 인사이트, **서류 수 = `filled_slot_count > 0`인 `application_documents` 행 수**(옛 "초안". **지원 프로젝트당 0~1이라 "자소서가 작성된 자기소개서 수"와 같다**반환 키 변경 없음, 화면 문구는 UX), 전형 이력 — 세션 수 키 삭제) / **AI 연결** 개수. `get_deletion_impact`와 반환 모양·목적(결과 영향 vs 전체 개수)이 달라 분리.

### 4.4 보유 기간

| 데이터 | 보유 |
|--------|------|
| 커리어(교육·프로젝트 STAR·산출물 포함), 지원 프로젝트·결과·전형 이력, 근거, 동의 이력 | 탈퇴 또는 개별 삭제까지 |
| **내 정보**(`profiles` 내 정보 컬럼 + `profile_job_interests`) | 탈퇴까지(사용자가 값을 비우면 그 즉시 없어진다 — 이력을 남기지 않는다) |
| AI 작성 대화 | 프로젝트 삭제(경력·교육 삭제로 인한 연쇄 포함)·**산출물 삭제**·**지원 프로젝트 삭제·서류 삭제**·대화 삭제·탈퇴까지 (D-27 (a)). **자동 삭제 없음**|
| **서류 본문·문항**| 서류 삭제·지원 프로젝트 삭제·탈퇴까지. **대화를 지워도 남는다.** 자동 삭제 없음 |
| `ai_jobs` | 90일 / `ai_usage_records` **13개월** (D-DM-09) / `account_deletion_logs` 3년 비식별 / 백업 ≤ 30일 |
| **API 키**| 키 삭제 또는 탈퇴 즉시 hard delete. 백업 안의 암호문은 백업 보관(≤ 30일) 뒤 소멸하며, KEK 없이는 복원 불가(NFR-KEY-02·06. KEK는 DB 밖 — 출시 = 환경 변수 `env-v1`, 출시 후 KMS, OD-L1) |
| **AI 데이터 사용 동의**| `consents`와 같음(탈퇴 시 삭제, 비식별 파기 증빙만) |
| **접속 기록**| **최대 1년**. 호스팅·인증 인프라(Vercel·Supabase)의 접속 로그(접속 일시·IP·브라우저 정보) — 각 인프라의 보관 기간을 따르고(1년보다 짧음) 따로 모아 두지 않는다. 서비스 테이블에는 `profiles.last_active_at`만 둔다 |
| **장기 미접속 계정**| 마지막 접속(`coalesce(last_active_at, created_at)`) 1년 − 30일에 안내, 안내 30일 뒤 + 마지막 접속 1년이면 탈퇴와 같은 범위로 파기(`account_deletion_logs.reason = 'inactivity'`). 상세 4.6 |

### 4.6 장기 미접속 계정 파기

D-11에 더한 규칙이다(PRD NFR-PRV-06, 처리방침 3번). 화면은 없고 안내 메일만 있다.

| 단계 | 조건 · 처리 | RPC (실행 주체) |
|------|-------------|-----------------|
| 접속 기록 | 로그인한 요청마다 proxy가 호출(브라우저·사용자별 6시간에 한 번, RPC도 1시간 안 재기록은 건너뜀). `last_active_at := now()`, 대기 중 안내 취소(`inactivity_notice_sent_at := null`). 실패해도 페이지는 막지 않음 | `touch_last_active()` (authenticated, 본인 행) |
| 안내 대상 | 마지막 접속 + (1년 − 30일) 지남, 안내 전. Auth 이메일이 없는 계정은 건너뜀 | `list_inactivity_notice_targets(p_now, p_limit)` (service_role) |
| 안내 기록 | 운영자 Gmail(SMTP)로 보내고 **메일 서버가 받은 뒤에만** 기록. 행 잠금 아래 조건 재확인(그사이 접속하면 기록 안 함). 실패하면 다음 날 다시 | `mark_inactivity_notice_sent(p_user_id, p_sent_at)` (service_role) |
| 파기 대상 | 안내 후 30일 지남 + 마지막 접속 1년 지남 | `list_inactive_accounts_due(p_now, p_limit)` (service_role) |
| 파기 | 행 잠금 아래 재확인 뒤 `delete_account`와 같은 범위 삭제, `account_deletion_logs.reason = 'inactivity'` → 서버가 Auth 사용자 삭제 | `purge_inactive_account(p_user_id, p_subject_hash, p_now)` (service_role), 본문 `private.delete_account_data(uid, hash, reason)`를 `delete_account`와 공유 |
| Auth 정리 | 공개 데이터는 지웠지만 Auth 삭제가 실패한 사용자(`deletion_incomplete`, 사용자 탈퇴 미완료 포함)의 Auth 사용자 삭제 | `list_incomplete_account_deletions(p_limit)` (service_role) |

- 실행: 매일 보관 크론(`/api/cron/retention`)이 기존 보관 삭제 뒤에 돈다. 실행당 안내 30 · 파기 30 · Auth 정리 20, 연속 3회 발송 실패면 중단. 로그는 개수만.
- **보낸편지함 사본**: Gmail SMTP로 보낸 안내 메일은 운영자 보낸편지함에 사본이 남는다(이메일 주소·파기 예정일). **파기·탈퇴한 계정의 안내 메일만 운영자가 매월 한 번 직접 지운다**. 다시 접속해 유지된 계정의 안내 메일은 계정 정보와 같은 개인정보라 계정이 남아 있는 동안 따로 지우지 않는다(탈퇴·파기 뒤 같은 주기로 삭제). 자동 삭제는 없다.
- 안내 없는 파기는 없다: Gmail 설정(`GMAIL_SMTP_USER`·`GMAIL_SMTP_APP_PASSWORD`)이 없으면 안내가 나가지 않으므로 파기도 일어나지 않는다.
## 5. RLS·권한 방향

| 테이블 | select | insert | update | delete |
|--------|--------|--------|--------|--------|
| experiences / **educations** / projects / **project_deliverables**/ skills / project_skills | 본인 | 사용자 세션 | 사용자 세션 | 사용자 세션 (`delete_career_item` 권장) |

- `project_deliverables`·`project_skills`의 "독립 프로젝트만", `projects`의 소속 ↔ 독립 전환 금지는 RLS가 아니라 트리거·CHECK가 강제한다(2.3). `projects`의 STAR 컬럼 쓰기는 사용자 세션뿐이다 — S-10 페이지 저장 `save_project_page`(invoker). 산출물 쓰기는 S-44 `save_project_deliverable`(invoker).

| **writing_chats** | 본인 | definer RPC(`start_writing_chat`, `start_deliverable_writing_chat`**, `start_document_writing_chat`**) | `structured_draft`는 **RPC `apply_structured_draft_patch`**(AI 턴 = `app_ai_writer`, 사용자 수정·수락 = 사용자 세션)와 페이지 저장 RPC의 내부 헬퍼 `private.wc_mark_proposal_applied`**(`applied_at`·`applied_mode`·`applied_rev`)만. `project_id`·`project_deliverable_id`**· `application_project_id`·`document_kind`**는 insert 뒤 바뀌지 않는다(가드 트리거). 사용자 세션 직접 update는 `return_target`만**(`status` 직접 update 회수 — `closed` 전이는 definer RPC, 재개 전이 없음. `message_count`·`last_activity_at`·`last_extracted_sequence`·`title`·`last_applied_at`은 definer RPC만 | 본인 |
| **writing_chat_messages** | 본인 | definer RPC만user = `append_writing_chat_message`(사용자 세션), assistant = `begin_assistant_message`(`app_ai_writer`) | definer RPC만(`finish_assistant_message`, `app_ai_writer`) | 연쇄만 |
| application_projects | 본인 | RPC | 본인(`name`, `deadline`, `memo`). **`stage`·`stage_outcome`·`stage_changed_at`은 RPC만**. AI 쪽 쓰기 없음 | 본인 |
| **application_stage_events** | 본인 | RPC만 | 없음 | 연쇄만 |
| job_descriptions / (테이블 drop) | 본인 | RPC(`create_application_project` — 게이트 없음, `source_url`도 이 RPC만 쓴다) | **사용자 쪽은 `update_jd_raw_text`만**(직접 update grant 없음, 2.6.1). AI 쪽 쓰기 없음 — ·drop | 연쇄만 |
| 결과 테이블 (insights,, **면접 결과 테이블 폐기**) | 본인 | 소유·세대 검사 definer RPC만(`begin_*` / `complete_*` / `fail_*` / `save_*`) | 같음. 사용자 편집은 사용자 세션의 해당 컬럼·RPC | 본인(지원 프로젝트 단위) |
| **application_documents**| 본인 | **`save_application_document`**(security **invoker**, 사용자 RLS — 2.5.1). 직접 insert grant 없음 | 같음(그 안에서 `evidence_links`는 내부 definer 헬퍼 `private.doc_replace_slot_evidence`) | 본인(지원 프로젝트 연쇄 포함) |
| **evidence_links** | 본인 | 결과 저장 RPC 안에서만. `app_ai_writer` 직접 INSERT 없음(A24) | 삭제 트리거만(원본 삭제 표시) | 연쇄·결과 삭제만 |
| **ai_provider_keys**/ 뷰 **`ai_provider_keys_public`** (security invoker, 메타 컬럼만) | 본인, **메타 컬럼만**(암호 컬럼 grant 없음, `user_id`도 없음). 화면·서버는 뷰 `ai_provider_keys_public` 사용 | RPC `save_provider_key` | RPC(`save_provider_key` 교체·`record_provider_key_check` = **서버 전용 역할**, `mark_provider_key_invalid`·`record_provider_key_success` = `app_ai_writer`) | RPC `delete_provider_key`(사용자 세션) |
| **ai_data_use_consents**| 본인 | 사용자 세션 | `withdrawn_at`만 | 연쇄만 |
| **profile_job_interests**| 본인 | RPC `save_profile_basics`(invoker) — 직접 insert grant도 두지만 쓰지 않는다 | 없음(전체 덮어쓰기) | 본인(RPC 안의 delete) |
| **profile_options**| 인증 사용자 전체 | 운영자 | 운영자 | 운영자 |
| **ai_usage_records**| 본인. `app_ai_writer`도 본인 행 | `app_ai_writer` | 없음 | 보관 정리·탈퇴만 |
| `ai_price_tables` / `ai_disclosures` / `ai_providers` | 인증 사용자(`ai_disclosures`는 anon 포함) | 운영자 | 운영자 | 운영자 |
| 그 밖 || | | |

- **`app_ai_writer` 권한**
  - 읽기: 커리어 6개 테이블 select, `application_projects`(컬럼 단위, `memo` 제외), `job_descriptions`(**컬럼 단위 grant(`20261113003400`) — drop되는 8개 컬럼의 grant는 컬럼과 함께 사라지고 남는 것은 `id`, `user_id`, `application_project_id`, `raw_text`, `raw_text_hash`, `sentences`, `company_name`·`company_name_source`, `position_title`·`position_title_source`, `raw_text_edited_at`, `created_at`, `updated_at`(`source_url`은 계속 제외). AI-04·AI-12는 원문을 읽지 않고 `insights`(기존 select grant)를 읽는다 — grant 변경 없음**)·(테이블과 함께 grant 삭제), 결과 테이블. **쓰기 권한은 주지 않는다**(AI 회신 10), `evidence_links`, `ai_jobs`, `ai_usage_records`(본인 행).
  - 직접 쓰기: **`ai_jobs`**(상태·진행·`step_outputs` 등, 전이 트리거 적용), **`ai_usage_records` insert**. 그 밖 테이블에는 직접 insert/update 권한이 없다.
  - **RPC로만 쓰기**: 대화(`apply_structured_draft_patch`, `begin_assistant_message`, `finish_assistant_message` 등), (drop), 결과(`begin_*`·`complete_*`·`fail_*`), 근거(결과 RPC 안), 키 상태(`mark_provider_key_invalid`, `record_provider_key_success`), 실행 게이트(`check_ai_run_allowed`). 모든 쓰기 RPC는 security definer + 소유 검사 + 실행 세대(`run_generation`) 검사.
  - **`evidence_links` 직접 INSERT 권한 제거 (A24)**: 쓰는 코드가 없고, 직접 INSERT는 세대 검사를 거치지 않는다. 모든 근거는 소유·세대 검사 RPC로만 저장한다. 기존 컬럼 grant는 후속 마이그레이션에서 회수.
  - **`profiles`의 내 정보 컬럼과 `profile_job_interests`·`profile_options`에 select 권한을 주지 않는다****`app_ai_writer`의 `profiles` select grant는 `id`·`career_data_updated_at`·`updated_at`뿐**이다. `active_ai_provider`는 사용자 세션과 definer 게이트 RPC가 읽으므로 AI 역할 grant에 없다(2.1.5). 기존 `desired_job_title`·`interested_industries`·`total_years_of_experience` 컬럼 grant는 컬럼과 함께 사라진다.
  - **`ai_provider_keys` 테이블 권한 없음**(암호문은 `app_key_reader`의 `get_provider_key_secret`으로만, 2.11.2).
- **서버 전용 역할**: `save_provider_key`·`record_provider_key_check` 실행 권한. 서버가 세션 확인 뒤 `p_user_id`를 넘긴다. `authenticated`·`anon` execute 없음.
- **`app_key_reader`**: `get_provider_key_secret(ai_job_id)` 실행 권한만. 테이블 권한 없음. 작업 실행 서버만 이 역할로 연결한다.
- 운영자 SQL 역할·`pg_read_all_data` 구성원도 KEK 없이는 `ai_provider_keys` 암호문만 본다(KEK가 DB 밖 — 출시는 환경 변수 KEK라 접근 = Vercel 프로젝트 권한, KMS 전환 뒤 KMS 권한이 서버 실행 계정에만 있음, NFR-KEY-07, 2.11.1 문구). `application_stage_events`·`application_projects.stage*` 쓰기 없음(보드는 AI와 무관).
- RPC 실행 주체: `save_project_page`·`save_project_deliverable`**, `save_application_document`**, `delete_career_item`, `reorder_project_deliverables`는 security invoker(사용자 RLS). 서류 근거 쓰기 헬퍼 `private.doc_replace_slot_evidence`는 security definer + 소유 검사, 외부 execute 없음. `start_document_writing_chat`은 security definer + 소유 검사. 반영됨 기록 헬퍼 `private.wc_mark_proposal_applied`는 security definer + 소유 검사(대화 행 `user_id = auth.uid()`), 외부 execute 없음. `start_deliverable_writing_chat`은 security definer + 소유 검사. `append_writing_chat_message`는 security definer + 소유 검사**(invoker면 사용자에게 메시지 직접 insert·`message_count` update를 열어야 해서 상한을 우회할 수 있음). `move_application_stage`, `set_application_outcome`은 security definer + 소유 검사(이벤트 insert를 사용자에게 직접 열지 않기 위해). `update_jd_raw_text`도 security definer + 소유 검사**(`job_descriptions` update를 사용자에게 열지 않기 위해, `authenticated`만 execute, 2.6.1).
- `service_role`: 보관 정리·탈퇴 RPC, 서버 전용 키 RPC. 대화 테이블은 select·delete만.

---

## 6. 데이터 최소 기준 판정 — `get_data_readiness()`

> **변경 없음.** `get_data_readiness()`와 D-01 게이트는 커리어 데이터만 센다 — 요건 수(`jd_requirements`)를 보는 곳은 문서·구현(`20261113002200`) 어디에도 없다. JD 쪽 선행 조건은 "원문 문장 1개 이상"(생성 RPC·`update_jd_raw_text`·`begin_insight`, 2.6)이 대신하고 readiness 응답 키는 늘리지 않는다.

```json
{
  "counts": {
    "complete_experiences": 1, "complete_educations": 1,
    "complete_projects": 0, "projects_without_complete_star": 1,
    "standalone_projects_without_description": 0,
    "draft_experiences": 0, "draft_educations": 0, "draft_projects": 1
  },
  "draft_item_ids": { "experiences": [], "educations": [], "projects": ["uuid"] },
  "features": {
    "insight":       { "ready": false, "missing": ["complete_project"], "hints": ["project_star"], "next_action": "writing_chat", "suggested_project_id": "uuid" },
    "draft":         { "ready": false, "missing": ["complete_project"], "hints": ["project_star"], "next_action": "writing_chat", "suggested_project_id": "uuid" }
  }
}
```

다른 예:

```json
{ "ready": false, "missing": ["complete_project"], "hints": [], "next_action": "create_project" }
{ "ready": false, "missing": ["complete_project"], "hints": ["project_fields"], "next_action": "form", "suggested_project_id": "uuid" }
```

- 요약 (AI 요청 10, UX D-12):
  - `counts`: `complete_project_details`·`draft_project_details` **삭제**. `projects_without_complete_detail` → **`projects_without_complete_star`**(상황·행동이 비어 `draft`인 소속 프로젝트, 부모 경력·교육이 `complete`인 것만). **`standalone_projects_without_description`** 신설(프로젝트 내용이 비어 `draft`인 독립 프로젝트).
  - `draft_item_ids.project_details` **삭제**.
  - `suggested_mode` **삭제**(대화 모드가 하나). `next_action` 값에 **`create_project`** 추가.
  - `hints`: `complete_project_detail` → **`project_star`**(이름 변경), **`project_fields` 의미 변경**(아래), **`profile` 삭제**(아래).
- `next_action` / `suggested_project_id`는 `ready = false`일 때만 온다. `next_action` ∈ `writing_chat` / `create_project` / `form`. `ready = true`면 둘 다 생략.
- 기존 `job_interview` 대화는 `return_target`만 null.

  | readiness `features` 키 | `return_target.feature` |
  |--------------------------|--------------------------|
  | `insight` | `insight` |
  | `draft` | `cover_letter` (시작한 화면 기준 — S-46. 새 값은 `cover_letter`만, `career_description`은 과거 `return_target` 읽기 호환) |
- D-01 (PRD 9.1 D-01): `complete_experiences ≥ 1` 그리고 `complete_projects ≥ 1`. complete 프로젝트 = 소속 프로젝트(이름 + 상황 + 행동, 부모 경력·교육이 `complete`) 또는 독립 프로젝트(이름 + 프로젝트 내용). 독립 프로젝트도 센다(AI 권고·PRD D-01). 교육만 있고 경력이 없으면 미충족(`missing: ["complete_experience"]`, 변경 없음).
- `missing` 값: `complete_experience`, `complete_project`. `hints` 값: **`project_star`**(STAR 미완으로 `draft`인 소속 프로젝트가 있음 — 화면 문구용), **`project_fields`**(아래). **삭제**.
- **기능 키는 `insight`·`draft` 둘이다.** 옛 면접 두 키와 그 한쪽에만 있던 `data_sufficiency` 값이 응답에서 **없어진다**(null이 되는 것이 아니라 키가 없다). `ai_connection`·`counts`·`draft_item_ids`·`hints`·`next_action`·`suggested_project_id`는 그대로다. 등급 정의는 아래 `data_sufficiency` 줄.

### 6-A. `profile_filled` 삭제

**결정: `counts.profile_filled`와 `hints`의 `profile` 값을 응답에서 없앤다.** 내 정보는 **어떤 게이트 판정에도 쓰지 않는다**(PRD F-P1-01 (4) — 전부 선택 입력이고 완료 조건이 아니다). 판정에 쓰지 않는 플래그를 응답에 남기면 다음 사이클에 다시 게이트로 끌려 들어간다.

| 항목 | 내용 |
|------|------|
| 삭제 이유(직접) | 현행 정의가 `desired_job_title` / `total_years_of_experience` / `interested_industries`에 걸려 있고 **세 컬럼이 모두 사라진다**(2.1.1). 새 내 정보 값으로 의미를 바꿔 쓸 수도 있지만, 그러면 쓰는 곳 없는 플래그를 유지 비용만 내고 들고 있게 된다 |
| 합의 | PRD 요청 4 권고 = 삭제 / AI 회신 2 = "AI 쪽에서 보는 곳 없음, 삭제 권고에 동의" / UX 요청 2 = "없애거나 게이트에서 떼라" → **삭제** |
| **응답 모양 변경** | `counts`에서 `profile_filled` 키가 **없어진다**(값이 `false`가 되는 것이 아니다). `features.*.hints` 배열에 `"profile"`이 **들어가지 않는다**"ready여도 `hints: ["profile"]`을 붙인다"는 규칙(아래 세부 규칙)도 함께 삭제한다 |
| 읽는 곳 — UX | 데이터 부족 게이트·배너(C-09·C-10) 문구가 `profile` 힌트를 쓰지 않는지 확인(UX 기준 쓰지 않음). 이 사이클이 S-17을 다시 쓰면서도 **`features.draft`는 프로필을 보지 않는다**(`complete_experience`·`complete_project`만) — 설정 사이클(SD-*)의 자리를 되살리지 않았다 |
| 읽는 곳 — 백엔드 | ① RPC `get_data_readiness` 교체(두 값 제거), ② `database.types.ts` 재생성, ③ 서버·화면에서 `profile_filled`·`hints.includes('profile')` 참조 제거, ④ pgTAP에서 해당 단정 삭제. **키가 사라지므로 타입 재생성 전 화면이 깨질 수 있다**같은 배포로 묶는다 |
| `data_sufficiency` |**삭제**, JD만으로 실행되던 예외도 폐기 — readiness 응답 값이 아니다(아래) |
- 화면은 S-43 "프로젝트 내용" 섹션 편집을 연다(독립 프로젝트에는 AI 패널이 없음, D-AI-15 (a)).
  1. `missing`에 `complete_experience` → `form`, `suggested_project_id` 없음.
  2. `projects_without_complete_star > 0` → **AI 사용 가능이면 `writing_chat`, 아니면 `form`**, 둘 다 `suggested_project_id` = 그 소속 프로젝트(최근 수정순 1건), `hints`에 `project_star`. 화면: `writing_chat`이면 S-10 + 패널 새 대화, `form`이면 S-10 STAR 입력(페이지 저장 — R-).
  3. `standalone_projects_without_description > 0` → `form` + `suggested_project_id` + `hints`에 `project_fields`.
  4. 그 밖(채울 프로젝트가 없음) → **AI 사용 가능이면 `create_project`**, **아니면 `form`**(제안 없음, 화면이 프로젝트 추가로 안내). `create_project`의 화면 경로는 "소속 고르기 → 빈 S-10(행 없음) + 패널"이다(이름 다이얼로그 없음, 경로는 UX). 행은 첫 저장 또는 첫 AI 메시지 직전 자동 저장 때 생기고, 게이트에서 왔으면 `start_writing_chat`의 `p_return_target`으로 복귀 대상이 들어간다(UX DM-9). 값·판정은 변경 없음.
- **세부 규칙**
  - `missing`·`hints`는 항상 둔다(ready면 `missing: []`). **삭제**. 두 기능(insight / draft)은 같은 객체.
  - 카운트·`suggested_project_id`는 포함 규칙(소속 경력·교육이 draft면 제외)을 적용해 센다.
- `data_sufficiency` (AI C-1 정의) — **readiness 응답 값이 아니다.** AI-02 인사이트 출력의 `data_sufficiency.level`(`insights.result` jsonb, 서버 계산, 결과 화면 보완 안내 배너)에만 남는다. DB CHECK는 없다(유일한 CHECK였던 세션 테이블의 것은 테이블과 함께 사라진다).
- `draft_item_ids`는 경력·교육·프로젝트 ID만.
- 같은 판정을 AI Route Handler가 다시 확인. AI-12·**AI-13**·AI-08은 판정 대상 아님. 산출물은 완료 조건이 아니라 readiness 값에 변경 없음.
- **서류 게이트**: `features.draft`는 **그대로 둔다**(판정값·`missing`·`hints`·`next_action`·`suggested_project_id` 변경 없음, Q-DM-9 → UX 요청 10·AI 요청 17·PRD 요청 10이 모두 같은 요청). 바뀌는 것은 **읽는 뜻**이다 — "기능 진입 차단"이 아니라 **"초안 제안 차단"**이다. 서류 작성 화면(S-46)은 D-01 미달에도 **열리고**, 문항 설정·문항 편집·본문 편집·저장·복사는 키 없이도 되고, 대화와 질문 턴도 된다. 막히는 것은 **초안 제안 턴**뿐이다(화면이 `features.draft.ready = false`로 그 버튼·칩을 잠근다). 게이트 지점이 "서류 생성 버튼" → "작성 화면의 전체 초안 제안"으로 옮긴 것이고, AI-12·AI-13과 달리 판정 대상에서 빼지 않는다 — 서류 대화는 **커리어를 근거로 쓰는** 대화라 근거가 없으면 제안이 전부 자리 표시가 된다.
- AI 연결 상태: 반환 최상위에 `"ai_connection": {"active_provider": "gemini" | null, "key_status": "valid" | "invalid" | "needs_check" | null, "connection_tier": "free" | "paid" | null}`를 더한다. 활성 공급자가 없거나 `key_status = 'invalid'`이면 AI 사용 불가로 보고 `writing_chat`·`create_project` 대신 `form`을 준다(키 없으면 섹션 직접 입력 안내, PRD 3.3, 판정 순서 2·4). AI 기능 자체의 잠금(F-AI-06)은 화면이 `ai_connection`으로 판단한다.
- **`ai_connection.consent_required`** boolean | null (2026-11-06 재검토 R-67, 사용자 (a), 백엔드 후속): 활성 공급자의 `(provider, 활성 키 connection_tier)`에 2.11.5 재동의 규칙으로 동의가 필요하면 `true`(동의 행 없음, 또는 동의 뒤에 시행된 `requires_reconsent = true` 고지 있음). 판정은 `check_ai_run_allowed`·`retry_ai_job`과 같은 함수를 쓴다(구현 `private.ai_consent_allows_run`). 활성 공급자가 없으면 `null`. `key_status`와 따로 계산한다.
  - 예: `"ai_connection": {"active_provider": "gemini", "key_status": "valid", "connection_tier": "free", "consent_required": true}`
  - 경로 ③·④·⑤의 `key_missing`이 동의 필요 때문인지 화면이 구분하는 근거도 이 값이다(2.11.7).
  - `next_action` 판정 순서(위)는 바꾸지 않는다 — 동의는 C-21 한 번으로 풀리므로 폼으로 돌리지 않는다.
- **데이터 부족 → AI 작성 대화 → 복귀**:
  1. 기능(인사이트·자소서)에서 `ready = false`이면 화면은 단순 차단 대신 **"AI와 대화하며 채우기"**로 이끈다. 서류는 **화면이 열린 상태에서 초안 제안만** 막히므로(위 "서류 게이트") 게이트 지점이 "생성 버튼" → "작성 화면의 전체 초안 제안"으로 옮긴다. 복귀 대상 주소는 새 작성 화면(S-46 `/applications/{id}/cover-letter`)이고 **데이터 규칙은 바뀌지 않는다**(`return_target.feature` 값 2개 유지 — `return_target`을 들고 있는 것은 게이트에서 연 **커리어** 대화뿐이다). `next_action: "writing_chat"` + `suggested_project_id`(STAR가 덜 찬 소속 프로젝트 → S-10 + 패널 새 대화) 또는 `next_action: "create_project"`(채울 프로젝트가 없음 → C-23 소속 선택 → 빈 S-10, 첫 저장하기 또는 첫 AI 메시지 때 `projects` 행 생성 후 그 패널에서 대화 —이의 "이름만 넣어 먼저 만들기"를 대체, R-). `missing`에 `complete_experience`가 있으면 경력은 폼 입력이 필요하므로 `next_action: "form"`(F-P1-16 경력 대화 작성은 Could).
  2. 패널에서 게이트 진입 새 대화를 시작할 때 `writing_chats.return_target`에 `{application_project_id, feature, params}`를 저장한다. **DB에 두는 이유**: 대화는 여러 번에 나눠 이어 할 수 있어(F-P1-06) 브라우저 세션만으로는 복귀 대상이 사라진다. 일반 폼 경유 복귀(C-10)는 기존처럼 브라우저 저장.
  3. "저장하기"(`save_project_page`) 성공 후화면이 `get_data_readiness()`를 다시 불러 `ready = true`면 `return_target`으로 돌아가고 컬럼을 비운다. 아직 미달이면 C-10 배너에 남은 항목을 보여 준다.
  4. AI 결과는 여전히 complete 데이터가 있어야 생성된다(게이트 기준 D-01). 정리 결과(`structured_draft`)와 폼에 채운 저장 전 값은 기준에 세지 않는다. 저장으로 충족되면 패널에 "{기능}으로 돌아가기"(UX A-6, 자동 실행 없음).

---

## 6.1 기능 ↔ 테이블·RPC 매트릭스

> R = 읽기, W = 쓰기. 저장 데이터가 없는 기능은 "없음(보기)". 커리어 테이블 쓰기는 모두 사용자 세션, AI 결과 쓰기는 `app_ai_writer`(5장).

| 기능 ID | 테이블 (R / W) | RPC·함수 |
|---------|----------------|----------|
| F-P1-01 내 정보 | R/W `profiles`(2.1.1), `profile_job_interests`(2.1.2); R `profile_options` | **`save_profile_basics`**|
| F-P1-02 경력 | R/W `experiences` | `delete_career_item` |
| F-P1-03 프로젝트 | R/W `projects`(이름·기간·분류 3종 `project_type`·`experience_type`·`competencies`·STAR). **소속 프로젝트는 S-10 페이지 저장으로 만들기·고치기**, 독립 프로젝트는 이름만으로 `draft` 생성 | **`save_project_page`**, `delete_career_item` |
| F-P1-05 스킬 | R/W `skills`, `project_skills`(독립 프로젝트만) | — |
| F-P1-06 자동 저장·이어하기 | W 커리어 테이블 `status = 'draft'`(섹션 편집 중 입력 보존은 화면, UX. S-10·S-44는 페이지 단위 저장 + 이탈 확인·입력 보존(화면), 다른 곳에서 바뀜 = `stale_write`), R `writing_chats`(프로젝트별 대화 기록 — 재개 전이 없음, `active`면 이어 씀) | — (트리거: 상태 재계산, `career_data_updated_at`) |
| F-P1-09 커리어 목록 + 상세 | R `experiences`, `educations`, `projects`(독립 = 목록 항목, 소속 = 카드), `project_deliverables`(제목), `project_skills`→`skills` | 없음(앱에서 시작 연도 계산, 2.4) |
| F-P1-13 AI 작성 대화 | W `writing_chats`(+`return_target`, `title`, `status`), `writing_chat_messages`, `ai_jobs`(`writing_chat_turn`), `ai_usage_records`; **저장하기 때** W `projects`(STAR·기간·분류·`source_writing_chat_id`) + `writing_chats`(`applied_at`, `last_applied_at`) | `start_writing_chat`, `append_writing_chat_message`, `apply_structured_draft_patch`, **`save_project_page`**|
| F-P1-14 교육 | R/W `educations` | `delete_career_item`(`affiliation_mode = delete_projects`) |
| F-P1-15 STAR | R/W `projects.situation`·`task`·`action`·`result`·`learnings`(소속 프로젝트) | — |
| **F-P1-17 독립 프로젝트**| R/W `projects`(`role`, `description`, `link_url`, 기간), `project_skills` | `delete_career_item` |
| **F-P1-18 산출물**| R/W `project_deliverables`(페이지 저장). **산출물 AI 작성 대화(F-P1-18 (6)~(8))**: W `writing_chats`(`project_deliverable_id`), `writing_chat_messages`, `ai_jobs`, `ai_usage_records`(`writing_chat`); 저장하기 때 W `writing_chats.structured_draft.deliverable.body.applied_*` | **`save_project_deliverable`**, **`start_deliverable_writing_chat`**, `append_writing_chat_message`, `apply_structured_draft_patch`, `delete_career_item`(`project_deliverable`), `reorder_project_deliverables` |
| **F-P1-19 분류 3종**| R/W `projects.project_type`·`experience_type`·`competencies` | — |
| F-AP-01 지원 프로젝트 만들기 || `create_application_project`(게이트 없음, 2.6.2) |
| F-AP-02 목록 | R `application_projects`(`id`, `name`, `created_at`, `deadline` — 정렬 `created_at desc`), `job_descriptions`(`position_title`).| — |
| F-AP-03 작성 화면 머리·탭 (S-46) | R 위 + `profiles.career_data_updated_at`, `ai_jobs`(진행 중 서류 턴 포함) | — |
| F-AP-05 삭제 | W `application_projects` delete(하위 전체 + `application_stage_events` 연쇄) | — |
| F-AP-06 데이터 부족 안내 → AI 작성 대화 → 복귀 | R 커리어 테이블(집계); W `projects`, `writing_chats.return_target` | `get_data_readiness`(`next_action` ∈ writing_chat/create_project/form, `suggested_project_id`) |
| F-ST-01 보드 | R `application_projects`(`stage`, `stage_outcome`, `stage_changed_at`, `deadline`), `job_descriptions`, `insights`, **`application_documents`**| — |
| F-ST-02 단계 이동 | W `application_projects`, `application_stage_events` | `move_application_stage` |
| F-ST-03 전형 결과 | W `application_projects.stage_outcome`, `application_stage_events` | `move_application_stage`(outcome 인자), `set_application_outcome` |
| F-ST-05 전형 이력 기록 | W `application_stage_events` | `move_application_stage`, `set_application_outcome`, `create_application_project` |
| F-P2-01 JD 등록 | W `job_descriptions` | `create_application_project`. 언제든 원문 수정(인사이트 실행 중만 막음): `update_jd_raw_text`(2.6.1) |
| F-P2-04 인사이트 | R 커리어(팩: 소속 STAR, 독립 내용·산출물), **`job_descriptions.sentences`·`raw_text_hash`·`position_title`**; W `insights`, `evidence_links`(`project`·`project_deliverable` 포함), `ai_jobs`, `ai_usage_records` | `get_data_readiness` |
| F-P2-05 근거 확인 | R `evidence_links` + 원본 테이블 | — |
| F-P2-09 보완점 → 커리어 | R `insights`; 이동 후 W 커리어 테이블(C-23 프로젝트 추가 포함) 또는 `writing_chats` | — |
| **F-P2-10 공고 URL 가져오기** | **DB 읽기·쓰기 없음**서버가 공고를 가져온다(AI 아님, `ai_jobs`·`ai_usage_records` 없음). 저장은 F-AP-01의 **`job_descriptions.source_url`**(생성 RPC `p_source_url`) | **`POST /api/job-descriptions/fetch`**(11.10 (3)) |
| F-DOC-02 자소서 문항·초안 | W **`application_documents`**(**기본 3문항은 문항 설정 상태 화면이 그려 첫 저장으로 보낸다 — 서버 시드·기본값 없음**.| **`save_application_document`**, **`start_document_writing_chat`**, `append_writing_chat_message`, `apply_structured_draft_patch` |
| F-DOC-03 근거·자리 표시 | R **`application_documents.body[].blocks[]`**(`placeholders`·`flags`·`user_modified`), `evidence_links`(`owner_type = 'application_document'`), 제안은 `writing_chats.structured_draft` | — |
| F-DOC-04 편집·복사 | W **`application_documents.body`**(블록·본문), `updated_at`(옛 `edited_at`), `first_copied_at` | **`save_application_document`** |
| F-DOC-08 사용한 경력·프로젝트 | R/W **`evidence_links`**(슬롯 단위 근거, `item_key` `{slot}.`) +. 폐기 | **`save_application_document`** |
| F-DOC-09 문항 메모 | R/W **`application_documents.body.questions[].user_note`**(정본 — 대화·키가 없어도 남는다) | **`save_application_document`** |
| F-COM-01 가입·로그인 | W `auth.users`, `profiles`(가입 트리거). (2026-11-04, D-09 변경) Auth 공급자는 **Google만**이메일(매직 링크) 공급자는 끈다. 테이블·컬럼 변경 없음 | — |
| F-COM-02 동의 | R `policy_versions`; W `consents` | — |
| F-COM-03 AI 학습 미사용 고지 | R `policy_versions` | 없음(보기) |
| F-COM-04 개별 삭제 | 커리어 테이블(+`project_deliverables`), `evidence_links`,, 결과 테이블, **`application_documents`**, `writing_chats` | `get_deletion_impact`, `delete_career_item` |
| F-COM-05 탈퇴 |약관 동의 게이트 없이 로그인만 확인. **탈퇴 미완료 판정**은 표 아래 | `get_account_deletion_summary`, `delete_account`, **`get_account_deletion_state`**|
| F-COM-10 왼쪽 메뉴 | 없음(보기) | — |
| **F-AI-01 키 등록**| R `ai_providers`, `ai_disclosures`; W `ai_provider_keys`, `ai_jobs`(`key_verification`), `ai_usage_records`(`key_verification`), `profiles.active_ai_provider`(첫 키) | `save_provider_key`, `get_provider_key_secret` |
| **F-AI-02 교체·다시 확인·삭제** | W `ai_provider_keys`, `ai_jobs`, `ai_usage_records`, `ai_data_use_consents.withdrawn_at` | `save_provider_key`, `record_provider_key_check`, `record_provider_key_success`, `delete_provider_key` |
| **F-AI-03 활성 공급자** | R/W `profiles.active_ai_provider`; 결과 행 `provider`·`model` 기록 | `set_active_ai_provider` |
| **F-AI-04 데이터 사용 고지·동의** | R `ai_disclosures`; W `ai_data_use_consents` | — |
| **F-AI-05 Gemini 무료 키 가이드** | R `ai_providers`(`is_recommended`, `key_guide_version`) | 없음(보기) |
| **F-AI-06 AI 잠금 상태** | R `profiles.active_ai_provider`, `ai_provider_keys`(메타) | `get_data_readiness`(`ai_connection`) |
| **F-AI-07 사용량 미터** | R `ai_usage_records`, `ai_price_tables` | `get_ai_usage_summary` |
| **F-AI-08 한도·오류 안내** | R `ai_jobs`(`failure_cause`, `quota_resets_at`, `retry_after`, `error_category`), `ai_providers`(대시보드 링크); W `ai_provider_keys.status`·`last_failure_*` | `mark_provider_key_invalid` |
| **F-AI-09 공급자·등급 배지** | R 결과 행 `provider`·`model`·`connection_tier`, `ai_provider_keys` | — |

- 확인: Must 기능 중 대응 테이블·RPC가 없는 것은 F-COM-03, F-COM-10뿐이며 둘 다 저장 데이터가 필요 없다.
- **탈퇴 미완료 상태의 서버 판정**
  - 상태: `delete_account` RPC가 public 데이터(`profiles`·동의 포함)를 지우고 `account_deletion_logs` 행을 넣은 뒤, 서버의 `auth.users` 삭제만 실패한 상태. 로그인 세션은 남는다(4.5 "auth 삭제 실패").
  - 판정 기준: **로그인한 auth 사용자에게 `profiles` 행이 없고, `account_deletion_logs`에 그 사용자의 `subject_hash` 행이 있으면 탈퇴 미완료**. `delete_account`는 한 트랜잭션이라 "public 일부만 지워짐"은 없고, 로그 행은 그 트랜잭션 마지막에 들어가므로 로그 행 = public 삭제 완료다.
  - 신규 가입자와의 구분: 신규 가입자는 가입 트리거로 `profiles`가 있고 동의 행만 없다 → 동의 게이트(S-03)로 간다. "동의 없음"만으로는 판정하지 않는다. `profiles`도 로그도 없으면 가입 트리거 누락(비정상)으로 보고 오류 로그 + 일반 오류 화면.
  - 재가입과의 구분: `subject_hash`는 auth user id로 만들므로 탈퇴가 끝난 뒤 같은 이메일로 다시 가입하면 새 id → 다른 hash라 걸리지 않는다(재가입 추적에 쓰지 않는 원칙 유지, 4.5).
  - RPC: **`get_account_deletion_state(p_user_id)`** → `active`(`profiles` 있음) / `deletion_incomplete`(`profiles` 없음 + 로그 있음) / `profile_missing`(둘 다 없음). 실행 주체는 **서버 전용 역할**(security definer, A19와 같은 방식으로 서버가 세션의 user id를 넘김) — 사용자는 `account_deletion_logs`를 select할 수 없고 HMAC 서버 비밀값을 브라우저에 두지 않는다. hash 계산은 `delete_account`와 같은 함수·같은 비밀값을 쓴다.
  - 호출 시점: 로그인 직후·대시보드 레이아웃의 세션 확인에서 **`profiles` 행이 없을 때만** 부른다(정상 사용자는 매 요청 HMAC 계산 없음). `deletion_incomplete`면 동의 게이트보다 먼저 S-25 "탈퇴 마무리"(UX FL-07·S-25, A7)로 보낸다. 거기서 `delete_account`를 다시 부르면 멱등으로 통과하고 auth 삭제만 다시 한다(4.5).

## 6.2 총 경력 개월 수 `computed_total_months`

프로필의 총 경력 연차가 없어졌으므로(2.1.1) 연차 요건 판정에 쓰는 숫자는 이 값 하나다(PRD F-P2-04, AI AI-02). **저장 컬럼이 아니다**컨텍스트 팩을 조립하는 시점에 계산한다.

| 질문 | 결정 |
|------|------|
| ① 계산 위치 | **전용 함수**(AI 권고 채택). 팩 조립 쿼리 안에 월 합집합 SQL을 인라인으로 두지 않는다 — 같은 숫자가 `get_data_readiness`나 화면에서 필요해지는 순간 정의가 갈라진다. 함수 하나를 팩 조립이 호출한다 |
| ② `complete` 필터 | **같은 함수 안에서** `status = 'complete'`를 적용한다(팩 조립의 필터와 **값은 같고 적용 지점은 다르다**). 팩이 넘기는 경력 id 목록을 받지 않는다 — 인자가 길어지고 팩과 함수가 서로의 필터를 믿어야 한다. 대신 **팩 조립과 이 함수가 같은 `complete` 정의를 쓴다**는 것을 pgTAP로 고정한다(경력 1건을 `draft`로 내리면 팩에서도 합계에서도 빠진다) |
| ③ 기간 미입력 건수 | **같은 호출이 함께 돌려준다**(아래 반환값 `open_ended_experience_count`). 팩의 "기간 미입력 경력 N건(합계에 넣지 않음)" 한 줄이 이 값이다 |

**시그니처**

```
private.compute_total_experience_months(
  p_user_id uuid,
  p_as_of   date          -- 기본값 없음 (필수 인자, 리뷰 라운드 2 R-SD-23)
) returns record  -- (total_months integer, open_ended_experience_count integer, as_of_month date)
```

- `private` 스키마, **stable**, **security definer**(호출자는 AI 실행 역할 `app_ai_writer`와 사용자 세션 둘 다 — `p_user_id`를 받되 definer 안에서 `auth.uid()`와 다르고 호출자가 `app_ai_writer`도 아니면 거부).
- `p_as_of`는 **조립 기준일**(KST 오늘). 테스트와 재현을 위해 인자로 받는다(함수 안에서 `now()`를 읽지 않는다).
- **기본값을 두지 않고 필수 인자로 한다**: `default (now() at time zone 'Asia/Seoul')::date`는 **호출 시점에 평가**되므로 인자를 생략한 호출은 함수가 안에서 `now()`를 읽은 것과 결과가 같아진다 — "같은 입력에 같은 결과"(동일 입력 재사용·pgTAP)가 조용히 깨진다. **모든 호출자가 `p_as_of`를 명시해 넘긴다**: 컨텍스트 팩 조립은 그 실행의 기준일(KST 오늘), pgTAP은 고정 날짜. 수동 조회도 `(now() at time zone 'Asia/Seoul')::date`를 직접 적는다.

**계산 규칙** (AI C-1과 한 글자도 다르지 않게 둔다)

| 규칙 | 내용 |
|------|------|
| 대상 | `experiences` 중 `user_id` 본인 · `status = 'complete'` **행만**. 교육·소속 프로젝트·독립 프로젝트 기간은 **더하지 않는다** |
| 셈 단위 | **월**. 한 경력 = `start_month` … `end_month` **양 끝 포함**(2024.03~2024.03 = 1개월) |
| 재직 중 | `is_current = true`면 **`p_as_of`의 달까지** 센다 |
| 종료월 미입력 | `is_current = false`이고 `end_month is null`이면 **그 경력을 합계에서 뺀다**(기간을 추측하지 않는다) + `open_ended_experience_count`에 1 |
| 겹치는 기간 | **월 단위 합집합**어느 `complete` 경력에든 속하는 **달의 개수**. 겸직·이직 월 중복으로 연차가 늘지 않는다. 경력 사이 공백은 더하지 않는다 |
| 구현 모양 | 경력별 `generate_series(start_month, 종료월, interval '1 month')` → `distinct` 달 수 세기(월이 많지 않아 비용이 낮고 읽기 쉽다). `daterange` 합집합(`range_agg`)도 같은 결과지만 "양 끝 포함" 경계를 매번 +1개월로 옮겨야 해 읽기 어렵다 |

**해시·검증**

- 해시에는 `start_month`·`end_month`·`is_current` 원본 값만 들어간다.
- `input_hash`도 같다(팩 텍스트를 해시하지 않고 원본 값 기준 — 기존 규칙 그대로). **대가**: 달이 바뀌어 재직 중 경력의 합계가 1개월 늘어도 같은 `input_hash`로 이전 결과를 재사용한다 — 연차 판정이 한 달 차이로 뒤집히는 경우는 드물고, 뒤집혀야 하면 사용자가 "다시 생성"을 누른다.
- V-5(수치 가드)의 "서버가 계산 가능한 값" 목록에 이 값(년·개월·총 개월)을 넣는다 — AI 명세 몫, 데이터 쪽 작업 없음.

---

## 7. API 경계

| 작업 | 방식 | 읽기/쓰기 | 화면 |
|------|------|-----------|------|
| **커리어 목록** | Server Component. 앱에서 시작 연도로 묶음(2.4) | R: `experiences`(id, company_name, start_month, status), `educations`(id, institution_name, **program_name**, start_month, status — `name` = 교육 표시 이름), `projects` **독립만**(`experience_id is null and education_id is null`: id, name, start_month, status) → 화면 타입 `{entity_type, id, name, start_month}` | S-08 왼쪽 |
| **경력·교육 상세** | Server Component | R: 경력 또는 교육 1행 전체 + 소속 프로젝트 카드 `projects`(id, name, project_type, start_month, end_month, is_current) `where experience_id = ?`(또는 `education_id`) 정렬 `start_month desc nulls last, created_at desc` | S-08 오른쪽(S-09·S-34 패널) |
| **독립 프로젝트 상세** | Server Component | R: `projects` 1행(name, start_month, end_month, is_current, role, description, link_url, status) + `project_skills`→`skills.name` + `project_deliverables`(id, title, sort_order, updated_at; 본문 제외) | S-43 |
| **산출물 상세** | Server Component | R: `project_deliverables` 1행(id, project_id, title, body, updated_at) + 부모 `projects.name`(이동 경로) + `writing_chats`(id, title, status, message_count, last_activity_at, last_applied_at) `where project_deliverable_id = ?` `order by last_activity_at desc` + 연 대화의 메시지·`structured_draft`. 새 산출물은 행 없음(`/career/projects/{project_id}/deliverables/new`, UX S-44 — R-) | S-44 |
| **산출물 저장하기** | Server Action → RPC `save_project_deliverable(p_project_deliverable_id, p_project_id, p_title, p_body, p_expected_updated_at, p_applied_proposals, p_client_id)` (사용자 세션, 동기, AI·키 불필요. 새 산출물 첫 저장은 화면이 만든 `p_client_id`로 멱등 — 2.5.1) | W: `project_deliverables`, `writing_chats`(반영됨 기록). 응답 `{project_deliverable_id, project_id, sort_order, updated_at, applied, skipped}`. 오류 `stale_write`·`deliverable_title_required`·`field_too_long`·`deliverable_limit_reached` | S-44 상단 바 "저장하기" |
| 산출물 삭제 | 그대로 `get_deletion_impact` / `delete_career_item('project_deliverable', …)` — `cascade.writing_chats` 포함 | W: `project_deliverables`, `writing_chats`(연쇄) | S-44 ⋯ 메뉴, C-05 |
| **프로젝트 상세** | Server Component | R: `projects` 1행(이름·기간·`is_current`·분류 3종·STAR 5필드·status) + 부모 경력/교육 이름(이동 경로) + `writing_chats`(id, title, status, message_count, last_activity_at, last_applied_at) `where project_id = ?` `order by last_activity_at desc` + 연 대화의 `writing_chat_messages`·`structured_draft` | S-10 |
| **섹션 저장** | Server Action(사용자 세션, 섹션 단위 update. 상태·`content_updated_at`은 트리거) | W: experiences / educations / projects(**독립 프로젝트 섹션만**: 정보·내용) / project_skills. S-10은 섹션 저장을 쓰지 않는다 | S-08 패널(S-09·S-34·S-43, C-24) |
| **프로젝트 페이지 저장하기** | Server Action → RPC `save_project_page(p_project_id, p_values, p_expected_updated_at, p_applied_proposals, p_client_id)` (사용자 세션, 동기, AI·키 불필요). 행이 없으면 만들기(소속 + 머리 + STAR 전체) → 화면이 URL을 새 id로 바꿈. 만들기는 화면이 새 페이지를 열 때 만든 `p_client_id`로 멱등(응답 유실 뒤 다시 저장해도 행 1개, 새 id = `p_client_id`) | W: `projects`, `writing_chats`(반영됨 기록). 응답 `{project_id, status, updated_at, applied, skipped}`. 오류 `stale_write`·`project_name_required`·`project_affiliation_required`·`field_too_long`·`invalid_period`·`invalid_classification`·`project_scope_change_not_allowed`. 복귀 대상이 있으면 이어서 `get_data_readiness` | S-10 상단 바 "저장하기" |
| **프로젝트 추가** | Server Action(사용자 세션 insert: `name` + 프로젝트 정보(`start_month`·`end_month`·`is_current`·`role`·`link_url`, 프로젝트 내용 `description`, 사용 기술 `project_skills`), 소속 없음) → 만들어진 id로 선택. 이름만 받는 선행 insert는 없다 — S-43 새 독립 프로젝트를 처음 저장할 때 한 번 부른다.| W: projects(`status = 'draft'`), project_skills | C-22 "프로젝트"·C-23 "소속 없음" → S-43 새 독립 프로젝트 |
| **AI 작성 대화 시작**| Server Action → definer RPC `start_writing_chat(p_project_id, p_return_target, p_form_snapshot)` / **`start_deliverable_writing_chat(p_project_deliverable_id, p_form_snapshot)`**: 대상 확인 → `writing_chats` insert + 고정 시작 인사(STAR 상태별 4종 / 산출물 3종, 스냅숏 우선, AI 없음). 활성 키 확인만. 반환 `uuid`(대화 id), 인사는 메시지 `sequence = 1`로 읽음 | W: writing_chats, writing_chat_messages | S-10·S-44 패널 "+ 새 대화", C-09 |
| **새 페이지의 첫 AI 메시지** | 화면(Server Action 순차 호출, 한 트랜잭션 아님): ① 이름(S-10)·제목(S-44)이 비면 **보내지 않음**(화면이 칸에 포커스, 임시 이름 없음) ② AI 사용 가능 확인(`get_data_readiness().ai_connection` — 키 없음·무효·동의 필요면 여기서 멈추고 행도 만들지 않음) ③ **페이지 저장 RPC로 폼 전체 첫 저장**(행 생성, 실패 = 아무것도 안 생김. `p_client_id` 포함 — ③ 응답 유실 뒤 다시 보내도 행 1개, 2.5.1) ④ 대화 시작 RPC(실패 = 행은 남음, URL 교체됨) ⑤ 대화 턴(이번 턴부터 `form_snapshot`) | W: projects 또는 project_deliverables → writing_chats → writing_chat_messages | S-10·S-44 패널 |
| 제안 카드 수정·검토 수락/거절 | Server Action → RPC `apply_structured_draft_patch` (사용자 세션) | W: writing_chats.structured_draft | S-10 패널 (C-15) |
| **대화 턴**| Route Handler `POST /api/writing-chats/{id}/turns` (SSE: `turn_started` → `reply_delta` → `reply_done` → `draft_patch` → `draft_flags` → `turn_done`(`ready_to_return`, 산출물 대화는 + `draft_count`. R-: 빠른 버튼 3개는 화면이 AI-12·AI-13 칩 표로 계산하므로 내려 주지 않음) / `error`). ① definer RPC `append_writing_chat_message`(상한·`closed` 검사, 첫 메시지면 `title`) ② `app_ai_writer`로 extract·reply(입력은 요청의 `form_snapshot` 우선, 없으면 DB 값 — 리더 정렬 2, R-) ③ V-9 검증 후 `apply_structured_draft_patch` ④ 호출마다 `ai_usage_records` insert ⑤ 상한이면 `closed` | W: writing_chat_messages, writing_chats, ai_jobs(`writing_chat_turn`), ai_usage_records | S-10·S-44 패널 |
| **자기소개서 목록** | Server Component | R: `application_projects`(id, name, created_at, deadline) + `job_descriptions`(position_title) `order by created_at desc`(인덱스 `(user_id, created_at desc)`). 행 = `name`("{기업 명} 자기소개서") / 포지션 / `created_at`(yyyy.mm.dd, KST) + 마감 D-day(`deadline`이 있을 때만).| S-13 |
| **공고 URL 가져오기** | **Route Handler `POST /api/job-descriptions/fetch`**(동기, 서버가 가져온다 — CORS) . AI·키 불필요. **유지. 응답 `{rawText}`만(`companyName`·`positionTitle` 제거).** 차단·상한은 11.10 | **DB 읽기·쓰기 없음.** `ai_jobs`·`ai_usage_records` 없음 | 추가 모달 1단계 [다음] |
| **자기소개서 만들기** | Server Action → RPC `create_application_project(…, p_deadline, p_source_url)` — 2단계 [자기소개서 작성]에서 1회(2.6.2). AI·키 불필요, 게이트 없음. **RPC 성공 뒤 같은 액션이 조건이 맞으면 인사이트를 자동 시작하고 `insightJobId`·`insightSkipReason`을 돌려준다(2.6.2)** || 추가 모달 2단계 → 문항 설정 화면 |
| **서류 작성 화면 조회** | Server Component | R: `application_documents` **1행**(`where application_project_id = ? and document_kind = ?` — **없으면 문항 설정 상태, 있으면 작성 상태**, 첫 저장 때 생긴다 — 2.5.1 "정본 행이 생기는 때") + 그 서류의 `writing_chats`(id, title, status, message_count, last_activity_at, last_applied_at) `where application_project_id = ? and document_kind = ?` `order by last_activity_at desc` + 연 대화의 `writing_chat_messages`·`structured_draft` + `evidence_links`(`owner_type = 'application_document'`, `owner_id` = 그 행) + 지원 프로젝트·JD 머리(이동 경로) + (삭제 — JD는 `raw_text`·`sentences`·`rawTextEditable`) | · S-46 `/applications/{id}/cover-letter`(UX 회신 10 — 주소에 서류 id를 넣지 않는다) |
| **서류 저장하기** | Server Action → RPC `save_application_document(p_application_project_id, p_document_kind, p_body, p_meta, p_expected_updated_at, p_applied_proposals, p_client_id, **p_application_values**)` (사용자 세션, 동기, **AI·키 불필요**. 머리 이름·마감일도 같은 호출) | W: `application_documents`(+ `filled_slot_count`), `evidence_links`(그 슬롯 교체), `writing_chats`(반영됨 기록). 응답 `{application_document_id, document_kind, filled_slot_count, slot_count, name, name_source, deadline, updated_at, applied, skipped}`. 오류 `stale_write`·`invalid_slot`·`invalid_fields`·`field_too_long`·**`too_many_questions`**·`application_project_not_found`·`invalid_evidence_source` | S-46 상단 바 "저장하기" |
| **서류 대화 시작** | Server Action → definer RPC `start_document_writing_chat(p_application_project_id, p_document_kind, p_form_snapshot)`: 지원 프로젝트 확인 → `writing_chats` insert(`project_id` null, `return_target` null) + 고정 시작 인사 **3종**(본문 없음 / 일부 / 전부 — 삭제). 활성 키 확인만. 반환 `uuid` | W: writing_chats, writing_chat_messages | S-46 패널 "+ 새 대화" |
| **서류 대화 턴** | **같은 Route Handler `POST /api/writing-chats/{id}/turns`**(안 A의 이점 — 다시 보내기 계약·중단 처리·상한 계산을 그대로 쓴다). 요청 본문에 서류 분기 추가: **`requestedSlot`**(슬롯 지정 — 자소서 `q_{n}`), `requestedAction` ∈ `compose_draft`(초안 턴), **`style`** ∈ `shorter`/`fit_length`(글자 수 보정 — `requestedAction`이 아니라 `style`로 받는다, AI 회신 13), `formSnapshot`은 2.5.1 서류 모양. SSE 이벤트는 **AI-13 쪽으로 통일**(질문 턴 `turn_started`→`reply_delta`→`reply_done`→`draft_patch`→`draft_flags`→`turn_done` / 초안 턴 `turn_started`→`draft_patch`→(자소서는 문항마다) `sources_selected`→`draft_started`→`draft_block`→(보정 시) `adjusting_length`→`draft_done`→`reply_done`→`turn_done`). 작업은 `job_type` `cover_letter` + `target_type` `writing_chat` + `application_project_id` not null(2.9.1) | W: writing_chat_messages, writing_chats.structured_draft, ai_jobs, ai_usage_records(`feature` = `cover_letter`, `call_key` 2.9.2) — **`application_documents`는 쓰지 않는다** | S-46 패널 |
| **서류 삭제 영향 / 삭제****부르는 화면 없음, 영향 종류는 만들지 않는다 ** | 영향: `get_deletion_impact('application_document', id)` → `{cascade: {writing_chats: n}, slots: n}`. 삭제: Server Action — `application_documents` delete(RLS, 대화·메시지·근거는 연쇄) | W: `application_documents`, `writing_chats`(연쇄), `evidence_links`(연쇄) | C-05(S-46 ⋯ 메뉴 — 는 UX) |
| 대화만 삭제 | Server Action → `delete_career_item('writing_chat', id)` 또는 직접 delete | W: writing_chats | S-10·S-44·**S-46** 패널 … 메뉴 |
| 데이터 최소 기준 | RPC `get_data_readiness` | | C-09, C-10 |
| 커리어 삭제 영향 / 삭제 | RPC `get_deletion_impact` / `delete_career_item` (`affiliation_mode`, `result_mode`) | | C-05 |
| **보드 조회** | Server Component | R: application_projects(stage, stage_outcome, stage_changed_at, deadline), job_descriptions, insights(유무), **`application_documents`(서류 수 = `filled_slot_count > 0`인 행 수, — 카드 "자소서 작성 중/작성됨" 판정 — `filled_slot_count`·`slot_count`를 읽는다, 2.7.3)**| S-39 |
| **단계 이동** | Server Action → RPC `move_application_stage` (낙관적 반영, 실패 시 원위치) | W: application_projects, application_stage_events | S-39 (C-12.|
| **결과 기록** | Server Action → RPC `set_application_outcome` | 같음 | C-13 |
| 전형 이력 (Should) | Server Component | R: application_stage_events | S-38 |
| **지원 프로젝트 삭제 영향 / 삭제** | 영향: RPC `get_deletion_impact('application_project', id)`(2.7.2) → `{cascade: {insights, documents, document_chats, stage_events}}`(`kept` 삭제). 삭제: Server Action — 진행 중 작업 취소 요청 후 `application_projects` delete(지금 `services/application/write.ts`).| W: `application_projects`(연쇄), **`application_documents`·서류 `writing_chats`(연쇄)**, `evidence_links`(연쇄) | C-05(S-13 ⋯ 메뉴) |
| 탈퇴 범위 | RPC `get_account_deletion_summary` | | S-25 |
| **내 정보 조회** | Server Component (설정 다이얼로그가 열릴 때) | R: `profiles`(내 정보 컬럼 + `updated_at`), `profile_job_interests`(`sort_order` 순), `profile_options`(`is_active` 목록 — 셀렉트 라벨). 저장된 값이 `is_active = false`인 코드면 그 행도 함께 읽어 라벨을 보인다(2.1.1) | S-24 ① 계정 탭 |
| **내 정보 저장** | Server Action → RPC **`save_profile_basics(p_values jsonb, p_job_interests jsonb, p_expected_updated_at timestamptz)`** (사용자 세션, 동기, AI·키 불필요). **섹션 단위 저장**이름 + 셀렉트 + 쌍 목록 + 최종 학력을 **한 트랜잭션**에서. **`p_values`는 섹션 전체**(키가 없으면 그 칸을 null로 비운다), 기간은 `'YYYY-MM'`(2.1.1). 쌍 목록은 **전체 덮어쓰기**(delete → insert, 2.1.2). **기대 버전**: `p_expected_updated_at`이 `profiles.updated_at`과 다르면 **`stale_write`**(409) — S-10·S-44 페이지 저장과 **같은 모양**이다(다른 탭·다른 기기에서 먼저 저장한 경우) | W: `profiles`, `profile_job_interests`. 응답 `{updated_at}`. 오류 `stale_write` · `invalid_profile_option`(2.1.1 검증 트리거) · `field_too_long` · `invalid_period`(최종 학력 종료 < 시작) · `too_many_job_interests`(**3쌍 이상**상한 2쌍) · **`duplicate_job_interest`**(400 — 같은 `(job_family, job_role)` 쌍이 두 번, **직무를 비운 쌍끼리도 중복**으로 본다. 받은 목록을 insert 전에 검사하고 제약 위반(23505)도 같은 코드로 변환한다. , 리뷰 라운드 2) | S-24 ① 계정 탭 "저장" |
| **약관 탭** | Server Component + Server Action | R: `policy_versions` **4종**(`terms`·`privacy`·`cross_border_transfer`·**`ai_data_use`**2.1.3), `consents` **선택 동의 2종의 현재 상태만**(필수 동의 기록 표시는 두지 않는다 — 2.1.4). W: 토글 켜기 = `consents` insert / 끄기 = 그 행 `withdrawn_at` update(2.1.4) | S-24 ③ 약관 탭 |
| **AI 데이터 처리 문서** | Server Component (`/policies/ai_data_use`) | R: `policy_versions where policy_type = 'ai_data_use'`(머리글 버전·시행일) + `ai_disclosures` 6행(공급자·등급별 요약, 2.1.3). 다른 세 문서와 같은 모양 | S-30 |
| **AI 연결 화면**| Server Component | R: `ai_providers`, `ai_disclosures`, `ai_provider_keys`(메타), `ai_data_use_consents`, `profiles.active_ai_provider` | S-24 > AI 연결 |
| **키 등록·교체**| Server Action: 동의 insert → 원문으로 `key_verification` 작업(동기, 키 원문은 요청 메모리에만) → 성공 시 서버에서 키 행 id를 정하고 봉투 암호화 → **서버 전용 역할**로 RPC `save_provider_key(p_user_id, p_key_id, …)` | W: `ai_data_use_consents`, `ai_jobs`, `ai_usage_records`, `ai_provider_keys`, `profiles` | AI 연결 |
| **다시 확인 / 등급 변경**| Server Action → `key_verification` 작업(`get_provider_key_secret`) → **서버 전용 역할**로 `record_provider_key_check(p_user_id, …)`. 등급 변경은 검증 통과 시 같은 행 id로 재암호화해 `save_provider_key`(2.11.3) | W: `ai_jobs`, `ai_usage_records`, `ai_provider_keys`, `ai_data_use_consents` | AI 연결 |
| **키 삭제 / 활성 공급자 변경**| Server Action → `delete_provider_key` / `set_active_ai_provider` | W: `ai_provider_keys`, `profiles`, `ai_data_use_consents` | AI 연결 |
| **사용량 미터**| Server Component → RPC `get_ai_usage_summary(period_month)` — **응답이 공급자 × 기능 교차**(2.9.5). 화면 5행 묶음(`career_description` + `cover_letter`)은 **화면 매핑 상수**(AI C-13.1)로 접는다 | R: `ai_usage_records`(`input_cost_usd`·`output_cost_usd` 포함), `ai_price_tables`, `ai_provider_keys_public`(현재 등급) | S-24 ② AI 연결 탭 안 사용량 영역(S-42) |
| **AI 실행 공통**| 모든 AI Route Handler: 활성 공급자·키 상태·동의 확인 → `ai_jobs`(provider·tier 기록, 실행 중 고정) → 단계마다 `check_ai_run_allowed` + `get_provider_key_secret` → 공급자 호출 → `ai_usage_records` insert → 결과는 소유·세대 검사 RPC로 저장 → 성공이면 `record_provider_key_success`, 키 원인 최종 실패면 `mark_provider_key_invalid` → 실패 시 `error_code`·`quota_resets_at`·`retry_after` | | 전체 |
| **실패 작업 다시 시도**| **경우 (1) 같은 행**: `POST /api/ai-jobs/{id}/retry`, 같은 행 `failed → queued`, **다시 시도 시점의 활성 공급자·등급으로**(A1 변경) — 작업 행 `provider`·`model`·`model_tier`·`connection_tier` 갱신, 다르면 `step_outputs` 비우고 그 작업이 저장한 결과 행 모두 다시 열어 덮어씀, 같으면 `step_outputs` 유지·실패한 행만 다시 엶. 결과 행 다시 열기는 `retry_ai_job` 안에서. 거부 코드는 2.11.7 경로 ②(활성 공급자 기준) — 다시 시도 대상 아님 409 `ai_job_not_retryable`(요청 범위 작업 유형, 입력 원인 실패 `input_too_long`/`safety_blocked`/`insufficient_data`/`not_a_jd`, `failed`가 아닌 행 — 연결 게이트보다 먼저, R-69), 키 없음 409 `key_missing`, 무효 409 `key_invalid`, 동의 필요 409 `ai_consent_required`, 준비 중 연결이 바뀜 409 `ai_connection_changed`(서버가 한 번 다시 읽은 뒤에도 어긋날 때만, 행 `failed` 유지). 진행 중이면 202 `inProgress`로 그 작업을 따라감. 판정 순서는 2.11.7. **경우 (2) 새 작업**: 인사이트 "다시 생성"(F-P2-07, 인사이트 생성 라우트를 다시 불러 새 `insight` 작업·새 버전, R-65), 요청 범위 작업의 다시 생성은 각 생성 라우트를 다시 불러 새 작업 행을 만들고 현재 활성 공급자로 돈다(거부 코드는 인사이트 = 2.11.7 경로 ①, 요청 범위 작업 = 경로 ⑤, R-75). 두 경우 모두 활성 공급자, 구분은 2.9.1. 새 작업 경로 두 개 삭제 | W: ai_jobs | 전체 |
| **공고 원문 수정**| Server Action(사용자 세션): 정규화·문장 분할·해시 → RPC **`update_jd_raw_text`**(2.6.1). JD 조회가 `rawTextEditable`·`rawTextLockedReason`(`job_in_progress` \| null)을 준다 | W: `job_descriptions`, `application_projects.last_activity_at` | S-15 (S-16에서 이동) — S-33 진입 삭제 |
| 정기 배치 | `ai_usage_records` 13개월 정리, 재시도 예약 스케줄러(`next_run_at`) — 작업 재개 주 경로는 화면 상태 폴링, 크론은 안전망(4.5) | | — |
| 그 밖 || | |

---

## 9. 테이블 목록

- MVP 사용자 테이블 **21**: 22개에서 `jd_requirements`를 뺀다. 참조·운영 6·뷰 1 그대로.
- 참조·운영 **6**·뷰 1은 그대로.
- MVP 사용자 테이블 **28**: profiles, consents, experiences, **educations**, projects, **project_deliverables**, skills, project_skills, **writing_chats**, **writing_chat_messages**, application_projects, **application_stage_events**, job_descriptions, jd_requirements, insights, ·· + **application_documents**,, evidence_links, ai_jobs, **ai_usage_records**, **ai_provider_keys**, **ai_data_use_consents**
- Should 4: chat_threads, chat_messages, result_ratings, ai_suggestions
- 참조·운영 5: policy_versions, **ai_price_tables**, **ai_disclosures**, **ai_providers**, account_deletion_logs
- 뷰 1: **`ai_provider_keys_public`** (`ai_provider_keys`의 메타 컬럼만, security invoker — 본인 행만)
- 보류: resume_files

---

## 부록 A. 기타 테이블 정의

> 분(본문 2장)은 여기에 이미 반영했다. 공통 컬럼(`id`, `user_id`, `created_at`, `updated_at`)과 AI 출력 공통 메타는 생략.

### A.1 profiles
| 컬럼 | 타입 | 제약 / 설명 |
|------|------|-------------|
| `id` | uuid | PK, FK `auth.users(id) on delete cascade` (`user_id` 없음) |
| `display_name` | text | null, ≤ 50자, AI에 보내지 않음 (화면 "이름") |
| `job_search_status` | text ||
| `interested_company_type` | text ||
| `interested_industry` | text ||
| `highest_education_school_name` | text ||
| `highest_education_degree` | text ||
| `highest_education_status` | text ||
| `highest_education_start_month` | date ||
| `highest_education_end_month` | date ||
| `highest_education_major` | text ||
| `highest_education_gpa` | text ||
| `career_data_updated_at` | timestamptz | 커리어 테이블 변경 시 트리거 갱신 |
| `active_ai_provider` | text | null, CHECK in (`openai`, `gemini`, `anthropic`), 복합 FK `(id, active_ai_provider) → ai_provider_keys(user_id, provider) on delete set null (active_ai_provider)` |
| `last_active_at`, `inactivity_notice_sent_at` | timestamptz | 장기 미접속(D-11). `last_active_at` = 마지막 접속(`touch_last_active()`가 갱신, 기존 계정은 `greatest(coalesce(auth.users.last_sign_in_at, created_at), created_at)`으로 백필), `inactivity_notice_sent_at` = 파기 사전 안내를 보낸 시각(메일 서버가 받은 뒤 기록, 접속하면 null로 되돌림). 4.6 |
- RLS: select/update 본인, insert 가입 트리거, delete 없음. 내 정보 컬럼의 update는 사용자 세션 RPC `save_profile_basics`로 한다(직접 update grant는 남기지만 화면은 쓰지 않는다), 검증 트리거는 어느 경로든 돈다.
- `highest_education_*`는 **설정 전용 값**이고 `educations`와 어떤 연결도 없다(2.1.1). 내 정보 값은 **AI 프롬프트에 가지 않는다**(2.1.5).

### A.2 consents / policy_versions
| 테이블 | 컬럼 |
|--------|------|
| consents | `consent_type` CHECK in (`terms`, `privacy_required`, `cross_border_transfer`, `service_improvement`, `marketing`), `policy_version`, `agreed` boolean, `agreed_at`, `withdrawn_at`, `user_agent_hash`. 동의 1회 = 1행, 철회는 `withdrawn_at`, 재동의는 새 행. RLS select/insert 본인, update는 선택 동의의 `withdrawn_at`만. **`cross_border_transfer`는 필수가 아니다**: 가입 때 받지 않고, 기존 행과 S-30 고지를 위해 값만 남는다. AI 공급자 국외 이전 동의는 키 연결 때 공급자별로 받는다(C-21, `ai_data_use_consents`) |
| policy_versions | `policy_type`(terms/privacy/cross_border_transfer/**`ai_data_use`**, D-UX-31.1.3), `version`, `effective_at`, `requires_reconsent`, `document_path`. 비사용자, 전체 select. 현재 값 4.5 — `2026-11-04` 3종. `ai_data_use` 1행 추가(`document_path = '/policies/ai_data_use/{version}'` — `/policies/{type}/{version}` 규칙 유지, `requires_reconsent = false` , 버전·시행일은 법무 확인 뒤) |

- **재동의 판정 (A3 — 현행 유지)**
  - 선택 동의 토글의 행 변화는 **2.1.4**에 정리했다. 필수 동의 기록은 약관 탭에 **표시하지 않는다**. `consent_type`에 **새 값을 더하지 않는다**(`ai_data_use`는 고지 문서이고 동의는 `ai_data_use_consents`, 2.1.3).
  - **선택 동의**(`service_improvement`, `marketing`)는 정책 버전이 바뀌어도 다시 묻지 않는다. 이전 선택 동의는 버전과 무관하게 유효(철회 전까지). 동의 게이트(`get_consent_status().needs_consent`)에 영향 없음. 선택 동의는 `privacy` 버전을 따른다.
  - **필수 동의**(`terms`, `privacy_required`)는 동의한 버전보다 뒤이고 지금 시행 중인 버전 중 **하나라도 `requires_reconsent = true`면** 재동의 필요(중간 버전을 건너뛴 경우도 잡는다). AI 고지 재동의(2.11.5)와 같은 모양이다.
  - 근거는 PRD F-COM-02(AI 공급자 고지·동의는 키 연결 시점)와 D-39(공급자별 고지·동의, 2026-10-28 사용자 확정)이다. 동의 게이트에 영향이 없고(`required = false`, `needs_consent = false`), 새 버전이 시행돼도 재동의를 묻지 않는다. AI 실행 게이트는 이 행을 보지 않고 `ai_data_use_consents`만 본다(2.11.5, 2.11.7). D-39의 법무 확인은 아직 열려 있다.

### A.3 experiences
`status`, `company_name`(complete 필수), `start_month`(complete 필수, 1일 고정), `end_month`(≥ start), `is_current`(true면 end_month null), `job_rank`, `job_position`(둘 중 하나 complete 필수), `department`, `employment_type` CHECK in (`full_time`, `contract`, `freelance`, `intern`, `other`), `summary`(≤ 2,000자). `unique (id, user_id)`.

### A.4 skills / project_skills
| 테이블 | 컬럼 |
|--------|------|
| skills | `name`(≤ 50자), `normalized_name`(`unique (user_id, normalized_name)`), `is_manual` boolean, `proficiency` CHECK in (`basic`, `practical`, `expert`) Could. `status` 없음. 고아 태그 스킬(`is_manual = false`, 연결 0) 자동 삭제 |
| project_skills | PK `(project_id, skill_id)`, `user_id`, `created_at`. 양쪽 복합 FK cascade. 독립 프로젝트만(insert 트리거, 2.3) |

### A.5 application_projects
`name`(≤ 100자, null = 추출 대기), `name_source` CHECK in (`user`, `ai`, `default`), `deadline` date, `memo`(≤ 2,000자, Should), `stage`, `stage_outcome`, `stage_changed_at`(본문 2.6), `last_activity_at`, `duplicated_from_id`(FK set null, Could). `unique (id, user_id)`. insert는 RPC `create_application_project`.

### A.6 job_descriptions
 추출 컬럼 7개·`detected_language` drop, 원문 수정 RPC는 `update_jd_raw_text` — 현재 정의는 2.6·2.6.1.
`application_project_id`(unique, 복합 FK cascade, 변경 불가), `raw_text`(1~50,000자, **변경 불가. 유일한 예외는 입력 원인으로 요건 추출에 실패했거나 요건 0개로 성공한 JD를 `update_failed_jd_raw_text`로 고칠 때·2026-11-01, 2.6.1**), `raw_text_hash`·`sentences` jsonb `[{sid, text, start, end}]`(`raw_text`와 함께만 바뀜), **`raw_text_edited_at`** timestamptz null, `detected_language`, `company_name`, `company_name_source`(user/ai), `position_title`, `position_title_source`(user/ai), **`source_url`**, `extraction_status` CHECK in (`pending`(추출 전·키 없음 포함), `running`, `succeeded`, `failed`), `extraction` jsonb, `extraction_job_id`, `extraction_provider`, `extraction_model`, `tech_keywords` jsonb `[{keyword, source_sids}]`, `requirements_hash`. delete 정책 없음(지원 프로젝트 연쇄만).

### A.8 insights
`application_project_id`(복합 FK cascade), `version_no`(`unique (application_project_id, version_no)`), `is_latest`(ready 행만), `status` CHECK in (`generating`, `ready`, `failed`), `result` jsonb(evidence 제거, `item_key`), `match_stage_result` jsonb, **`raw_text_hash`**(이름 바꿈·값 = JD 해시 복사, `result` 2판 임시·`schema_version = 1`은 옛 인사이트 — 2.7.0), `completed_at` + AI 메타. 인덱스 `unique (application_project_id) where is_latest`, `(user_id, application_project_id, input_hash) where status = 'ready'`.
- **한계**: 실패한 옛 인사이트 행을 같은 행 다시 시도(`retry_ai_job`)로 성공시키면 `is_latest`가 그 행으로 옮겨 **낮은 `version_no`가 latest가 될 수 있다**(드묾, 다음 생성이 다시 latest가 됨). 결정 표는 A.11로 적었으나 인사이트 정의가 있는 이 절에 둔다.

### A.14 evidence_links
`application_project_id`(not null, 복합 FK cascade. 인덱스 `(owner_type, owner_id)`, `(user_id, source_type, source_id)`, `(application_project_id)`.

### A.15 ai_jobs
`job_type` CHECK in (`jd_extraction`, `insight`, `career_description`, `draft_source_ranking`, `cover_letter`, `writing_chat_turn`, `key_verification`, `writing_assist`, `chat_reply` — : 9값; `jd_extraction`은 과거 행만), `application_project_id`(null 허용, cascade), `target_type`, `target_id`, `provider`(openai/gemini/anthropic, 실행 시작 시 활성 값 — 실행 중 고정, 같은 행 다시 시도 때 갱신), `model_tier`(light/default/heavy), `connection_tier`(free/paid), `status` CHECK in (`queued`, `running`, `succeeded`, `failed`, `canceled`), `progress` jsonb `{stage, done, total, waiting_retry_until}`, `params` jsonb, `retry_count`, `next_run_at`, `retry_wait_total_ms`, `error_code` CHECK in (`rate_limited`, `daily_quota_exhausted`, `billing_required`, `key_invalid`, `key_missing`, `model_not_available`, `provider_unavailable`, `input_too_long`, `safety_blocked`, `schema_invalid`, `timeout`, `stalled`, `canceled`, `insufficient_data`, `not_a_jd`), `error_category` generated(provider_limit/user_account/transient/input/system), `failure_cause` generated(rate_limited/daily_quota_exhausted/billing_required/key_invalid/model_not_available/provider_unavailable/input_rejected), `quota_resets_at`, `retry_after`, `input_hash`(공급자·모델 포함), `prompt_version`, `model`, `usage`, `output` jsonb(`draft_source_ranking` 전용), `step_outputs` jsonb, `run_generation`, `heartbeat_at`, `cancel_requested_at`, `started_at`, `finished_at`. 키 없음. 동시 실행 1개 partial unique +. `target_type` 값·상태 전이는 2.9.1. 보관 90일.

### A.16 AI 연결·사용량
| 테이블 | 컬럼 |
|--------|------|
| ai_provider_keys | `provider`, `connection_tier`, `key_ciphertext`, `key_nonce`, `wrapped_dek`, `kek_id`, `encryption_version`, `key_last4`, `status`(valid/invalid/needs_check), `last_verified_at`, `last_failure_cause`, `last_failure_at`. `unique (user_id, provider)`. 암호 컬럼 grant 없음 (2.11) |
| ai_data_use_consents | `provider`, `connection_tier`, `disclosure_version`, `free_tier_acknowledged`, `agreed_at`, `withdrawn_at` |
| ai_usage_records | `occurred_at`, `period_month`, `feature`, `job_type`, `ai_job_id`, `call_key`, `application_project_id`(set null), `provider`, `model`, `model_tier`, `connection_tier`, `input_tokens`, `cached_input_tokens`, `cache_write_tokens`, `output_tokens`, `reasoning_tokens`, `usage_source`, `outcome`, `error_code`, `price_table_version`, `estimated_cost_usd`. 불변, 13개월 |
| ai_price_tables | `version`, `effective_from`, `provider`, `model`, `input_usd_per_mtok`, `cached_input_usd_per_mtok`, `cache_write_usd_per_mtok`, `output_usd_per_mtok`, `long_context_threshold_tokens`, `long_context_input_usd_per_mtok`, `long_context_output_usd_per_mtok`, `long_context_cached_input_usd_per_mtok`, `long_context_cache_write_usd_per_mtok`, `source_checked_at` (비사용자) |
| ai_disclosures / ai_providers | 2.11.6 (비사용자) |

### A.17 Should·운영
| 테이블 | 컬럼 |
|--------|------|
| chat_threads | `application_project_id`(cascade), `rolling_summary`, `summary_updated_at` |
| chat_messages | `thread_id`(cascade), `role` CHECK in (`user`, `assistant`), `content`, `status` CHECK in (`streaming`, `done`, `failed`) + AI 메타 |
| result_ratings | `target_type`, `target_id`, `rating`(up/down), `reason`(≤ 500자), `prompt_version`, `model`. unique per target |
| ai_suggestions | `target_type`, `target_id`, `target_field`, `decision`(accepted/edited/rejected), `prompt_version`, `model` |
| account_deletion_logs | `subject_hash`, `requested_at`, `db_deleted_at`, `storage_deleted_at`, `reason`(user_request/inactivity). 3년, 비식별 |
