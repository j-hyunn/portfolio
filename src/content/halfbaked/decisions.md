**Decision Log**

---

## 관련 문서
- [[PRD]] — 문제, 해결 방향, 성공 지표
- [[기능 명세]] — 요구사항 1개와 기능 2개
- [[열린 질문]] — 아직 정하지 않은 것과 추천

---

예시 아이디어 "쇼핑몰 고객센터에 AI 챗봇을 넣고 싶어"를 halfbaked의 지침대로 진행해 만든 샘플이다. 실제 서비스의 문서가 아니며, 사용자 답변도 예시로 넣었다.

## D-001 정책을 찾고 같은 답을 다시 쓰는 시간을 줄인다
- Status: active
- Reason: 상담사 두 명이 교환·환불 답변에 하루를 대부분 쓴다
- Rejected: 챗봇 도입 자체를 목표로 두기
- Affects: PRD, REQ-001

## D-002 AI의 답은 상담사가 먼저 확인한다
- Status: active
- Reason: 환불 조건을 틀리게 안내하면 고객은 틀린 줄 모르고 따른다
- Rejected: 고객에게 바로 답하기(틀린 안내를 되돌릴 방법이 필요), AI 없이 자주 쓰는 답변 붙여 넣기(문의마다 직접 고쳐야 함)
- Affects: PRD, REQ-001, FEAT-001, FEAT-002

## D-003 근거를 찾지 못하면 초안을 쓰지 않는다
- Status: active
- Reason: 그럴듯하게 지어낸 답은 빈칸보다 찾아내기 어렵다
- Rejected: 근거가 없어도 일반적인 답을 쓰고 주의 문구 붙이기
- Affects: REQ-001, FEAT-001

## D-004 배송 조회에는 AI를 쓰지 않는다
- Status: active
- Reason: 주문 정보를 그대로 보여 주면 되고, 그쪽이 더 정확하다
- Rejected: 모든 문의에 초안 쓰기
- Affects: PRD, FEAT-001

## D-005 성과는 답변 시간으로 보고, 품질을 함께 본다
- Status: active
- Reason: 초안을 많이 쓰는 것은 활동일 뿐이다. 시간만 줄고 틀린 답이 늘면 실패다
- Rejected: 초안 생성 수를 핵심 지표로 쓰기
- Affects: PRD

## D-006 첫 버전의 기본값을 확정한다
- Status: active
- Reason: 단계 끝에 모아 보여 준 가정을 사용자가 확인했다. 화면 문구, 틀린 초안의 이유 세 가지, 여러 질문이 섞인 문의의 처리, 피해를 말하는 문의는 초안 없이 상담사에게 먼저 보이는 것을 제안한 대로 쓴다
- Rejected: 없음
- Affects: FEAT-001, FEAT-002

## D-007 AI가 고르지 않은 조항도 함께 보여 준다
- Status: active
- Reason: AI가 조항을 잘못 고르면 초안과 근거가 서로 맞아 보여, 상담사가 틀린 것을 알아챌 수 없다
- Rejected: 고른 조항만 보여 주기
- Affects: PRD, FEAT-001, FEAT-002

## D-008 정보가 부족하면 되묻는 초안을 쓴다
- Status: active
- Reason: 상품이나 구매일을 짐작해 답하면 틀린 안내가 된다
- Rejected: 짐작해서 답하기, 초안 없이 넘기기
- Affects: FEAT-001

## D-009 고객이 피해를 말한 문의에만 초안을 쓰지 않는다
- Status: active
- Reason: 다친 고객에게는 사람이 먼저 답해야 한다. 화만 난 문의까지 빼면 초안이 필요한 문의가 많이 빠진다
- Rejected: 화가 난 문의도 모두 상담사에게 넘기기
- Affects: FEAT-001

## D-010 문의 유형은 고객이 고르고 상담사가 바꿀 수 있다
- Status: active
- Reason: 초안을 언제 쓸지 정하려면 유형이 필요하고, 고객이 잘못 고를 수 있다
- Rejected: AI가 유형을 나누기(틀릴 수 있는 곳이 하나 더 늘어남)
- Affects: FEAT-001

## D-011 초안은 상담사와 책임자가 보고, 먼저 보낸 답만 나간다
- Status: active
- Reason: 책임자가 품질을 점검하려면 초안을 볼 수 있어야 하고, 한 문의에 답이 두 번 가면 안 된다
- Rejected: 상담사만 초안을 보기
- Affects: FEAT-001, FEAT-002
